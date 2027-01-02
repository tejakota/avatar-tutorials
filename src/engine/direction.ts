import { interpolate } from "remotion";
import type { Beat } from "../avatars/Presenter";
import { avatarDef } from "./content";
import { inOut } from "./theme";
import type { CastMember, Ctx, Line } from "./types";

const sideValue = (ctx: Pick<Ctx, "project">, speaker: string) => (ctx.project.cast.find((c) => c.id === speaker)?.side === "right" ? 1 : -1);

/** −1 while the left presenter has the floor, +1 for the right; eased across each hand-over. */
export const focusAt = (ctx: Pick<Ctx, "project" | "lines">, frame: number, settle = true) => {
  if (ctx.project.cast.length < 2) return sideValue(ctx, ctx.project.cast[0].id) * (settle ? 0 : 1);
  const xs: number[] = [-1000];
  const ys: number[] = [0];
  let prev = 0;
  for (const l of ctx.lines) {
    const v = sideValue(ctx, l.speaker);
    if (v !== prev) {
      xs.push(l.from - 16, l.from + 8);
      ys.push(prev, v);
      prev = v;
    }
  }
  if (settle) {
    const end = ctx.lines[ctx.lines.length - 1].end;
    xs.push(end + 6, end + 34);
    ys.push(prev, 0);
  }
  return interpolate(frame, xs, ys, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: inOut });
};

/** The gesture a line opens with when its script does not name one. */
const defaultGesture = (sceneType: string, l: Line, n: number): string | null => {
  if (sceneType === "chapter") return n % 3 === 2 ? "point" : "present";
  if (sceneType === "list") return l.item ? (n % 2 ? "count" : "present") : null;
  if (sceneType === "points") return l.card ? "present" : "think";
  if (sceneType === "outro") return "present";
  if (sceneType === "title") return null;
  return n % 2 ? "present" : null;
};

/** A gesture name → the clip this avatar plays for it. "point" aims at the middle of the frame. */
const clipFor = (member: CastMember, name: string) => {
  const g = avatarDef(member.avatar).clips.gestures;
  if (name === "point") return member.side === "right" ? g.pointRight : g.pointLeft;
  return g[name] ?? name;
};

/** What one presenter's body does across the whole video. */
export const beatsFor = (ctx: Pick<Ctx, "video" | "lines">, member: CastMember): Beat[] => {
  const def = avatarDef(member.avatar);
  const beats: Beat[] = [{ clip: def.clips.idle, from: 0 }];
  let n = 0;
  for (const l of ctx.lines) {
    if (l.speaker === member.id) {
      n++;
      const wanted = l.gesture === "none" ? null : (l.gesture ?? (l.dur > 80 ? defaultGesture(ctx.video.scenes[l.scene].type, l, n) : null));
      const clip = wanted ? clipFor(member, wanted) : null;
      if (clip) {
        const hold = Math.min(70, Math.max(30, Math.round(l.dur * 0.42)));
        beats.push({ clip, from: l.from - 6, fade: 12 }, { clip: def.clips.talk, from: l.from - 6 + hold, fade: 14 });
      } else {
        beats.push({ clip: def.clips.talk, from: l.from - 4, fade: 12 });
      }
      beats.push({ clip: def.clips.idle, from: l.end + 4, fade: 16 });
    } else if (l.dur > 130 && def.clips.gestures.nod) {
      const at = l.from + Math.round(l.dur * 0.62);
      beats.push({ clip: def.clips.gestures.nod, from: at, fade: 10 }, { clip: def.clips.idle, from: at + 46, fade: 12 });
    }
  }
  const end = ctx.lines[ctx.lines.length - 1].end;
  const bye = member.side === "right" ? def.clips.gestures.cheer : def.clips.gestures.wave;
  if (bye && ctx.video.farewell) beats.push({ clip: bye, from: end + 14, fade: 12 });
  return beats.sort((a, b) => a.from - b.from);
};

/** Mouth opening 0..1 on this frame, from the voice file when the line has one. */
export const mouthFor = (ctx: Pick<Ctx, "lines">, speaker: string, frame: number): number | boolean => {
  const l = ctx.lines.find((x) => x.speaker === speaker && frame >= x.from && frame < x.end);
  if (!l) return false;
  if (!l.mouth) return true;
  const i = frame - l.from;
  const a = l.mouth[i] ?? 0;
  const b = l.mouth[i + 1] ?? a;
  return Math.min(1, 0.6 * a + 0.4 * b);
};

/** The mouth shapes of the sound being made on this frame, or null when the line has none worked out. */
export const mouthShapesFor = (ctx: Pick<Ctx, "lines">, speaker: string, frame: number): Record<string, number> | null => {
  const l = ctx.lines.find((x) => x.speaker === speaker && frame >= x.from && frame < x.end);
  const now = l?.sounds?.frames[frame - l.from];
  return l?.sounds && now ? Object.fromEntries(l.sounds.shapes.map((n, i) => [n, now[i]])) : null;
};
