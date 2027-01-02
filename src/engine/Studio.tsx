import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { AbsoluteFill, Audio, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { PerspectiveCamera } from "three";
import { type Beat, Presenter } from "../avatars/Presenter";
import { Board } from "./Board";
import { Captions } from "./Captions";
import { avatarDef } from "./content";
import { mouthFor, mouthShapesFor } from "./direction";
import { BODY, DISPLAY, inOut, mix, prog } from "./theme";
import type { CastMember, Ctx, Line, StudioSet } from "./types";
import { BH, BW, rise } from "./ui";

type Side = "left" | "right";
type Shot = { from: number; to: number; on: "wide" | Side };
const sideOf = (ctx: Ctx, id: string): Side => ctx.project.cast.find((c) => c.id === id)?.side ?? "left";

/**
 * The cuts. A line opens on the speaker; a long one starts wide, to show who is
 * being spoken to, and goes wide once more in the middle. `shot` on a line
 * ("wide" or "close") keeps it on one view.
 */
const shotsFor = (ctx: Ctx): Shot[] => {
  const marks: { at: number; on: Shot["on"] }[] = [{ at: 0, on: "wide" }];
  for (const l of ctx.lines) {
    const me = sideOf(ctx, l.speaker);
    const start = l.from - 5;
    if (l.shot === "wide") marks.push({ at: start, on: "wide" });
    else if (l.shot === "close" || l.dur < 150) marks.push({ at: start, on: me });
    else {
      marks.push({ at: start, on: "wide" }, { at: l.from + 62, on: me });
      if (l.dur > 330) marks.push({ at: l.from + Math.round(l.dur * 0.52), on: "wide" }, { at: l.from + Math.round(l.dur * 0.52) + 95, on: me });
    }
  }
  const same = marks.filter((m, i) => i === 0 || m.on !== marks[i - 1].on);
  return same.map((m, i) => ({ from: m.at, to: same[i + 1]?.at ?? ctx.video.total, on: m.on }));
};

/** The part of the room picture on screen: [left, top, width, height] in the set's own coordinates. */
const viewFor = (set: StudioSet, shot: Shot, frame: number, tall: boolean): [number, number, number, number] => {
  const [W, H] = set.size;
  const t = (frame - shot.from) / Math.max(1, shot.to - shot.from);
  const aspect = tall ? 9 / 16 : 16 / 9;
  let w = Math.min(W, H * aspect);
  let x = W / 2;
  let y = H / 2;
  if (shot.on !== "wide") {
    const [fx, fy] = set.seats[shot.on].face;
    w = (tall ? 620 : 1090) * (1 - 0.03 * t);
    x = fx + (tall ? 0 : shot.on === "left" ? 90 : -90);
    y = fy + (w / aspect) * (tall ? 0.12 : 0.16);
  } else w *= 1 - 0.02 * t;
  const h = w / aspect;
  return [Math.min(W - w, Math.max(0, x - w / 2)), Math.min(H - h, Math.max(0, y - h / 2)), w, h];
};

const Camera: React.FC<{ set: StudioSet; view: [number, number, number, number] }> = ({ set, view }) => {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const { horizon, focal, height, distance } = set.camera;
  const [W, H] = set.size;
  const half = Math.max(horizon, H - horizon);
  camera.fov = (2 * Math.atan(half / focal) * 180) / Math.PI;
  camera.aspect = W / (2 * half);
  camera.position.set(0, height, distance);
  camera.rotation.set(0, 0, 0);
  camera.setViewOffset(W, 2 * half, view[0], view[1] + half - horizon, view[2], view[3]);
  return null;
};

/** Body clips for a seated presenter: still, with a short gesture on the point of a longer line. */
const seatedBeats = (ctx: Ctx, member: CastMember): Beat[] => {
  const { idle, talk, gestures } = avatarDef(member.avatar).clips;
  const beats: Beat[] = [{ clip: idle, from: 0 }];
  const act = (clip: string, from: number, hold: number) => beats.push({ clip, from, fade: 20 }, { clip: idle, from: from + hold, fade: 24 });
  for (const l of ctx.lines) {
    if (l.speaker !== member.id) {
      if (l.dur > 130 && gestures.nod) act(gestures.nod, l.from + Math.round(l.dur * 0.62), 46);
      continue;
    }
    if (l.gesture === "none" || l.dur < 110) continue;
    const clip = l.gesture ? (gestures[l.gesture] ?? l.gesture) : talk;
    act(clip, l.from + Math.round(l.dur * 0.3), 75);
    if (l.dur > 330) act(talk, l.from + Math.round(l.dur * 0.72), 75);
  }
  return beats.sort((a, b) => a.from - b.from);
};

/** 0 = looking at the other presenter, 1 = looking at the viewer. Speakers open and close on each other. */
const toViewer = (ctx: Ctx, id: string, frame: number) => {
  const xs = [-100];
  const ys = [0];
  const go = (at: number, v: number) => {
    const from = Math.max(at, xs[xs.length - 1] + 1);
    xs.push(from, from + 16);
    ys.push(ys[ys.length - 1], v);
  };
  for (const l of ctx.lines as Line[]) {
    if (l.speaker === id && l.dur > 150) {
      go(l.from + Math.round(l.dur * 0.3), 1);
      go(l.from + Math.round(l.dur * 0.78), 0);
    }
  }
  return interpolate(frame, xs, ys, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: inOut });
};

const SeatedPresenter: React.FC<{ ctx: Ctx; set: StudioSet; member: CastMember; index: number }> = ({ ctx, set, member, index }) => {
  const frame = useCurrentFrame();
  const seat = set.seats[member.side];
  const sign = Math.sign(seat.turn) || 1;
  const v = toViewer(ctx, member.id, frame);
  const camera = Math.atan2(-seat.x, set.camera.distance - seat.z) - seat.turn;
  const partner = sign * 0.62;
  return (
    <Presenter
      avatar={avatarDef(member.avatar)}
      beats={seatedBeats(ctx, member)}
      talking={mouthFor(ctx, member.id, frame)}
      mouthShapes={mouthShapesFor(ctx, member.id, frame)}
      look={[mix(sign * 0.75, 0, v), 0.05]}
      seat={{ hip: seat.hip, headYaw: mix(partner, camera, v), headPitch: -0.04 }}
      position={[seat.x, 0, seat.z]}
      rotationY={seat.turn}
      colors={member.colors}
      height={avatarDef(member.avatar).height * (set.scale ?? 1)}
      phase={index * 1.7}
    />
  );
};

/** What the wall TV shows: the title in large type, or the scene's usual graphics. */
const Tv: React.FC<{ ctx: Ctx; box: [number, number, number, number]; text: boolean }> = ({ ctx, box, text }) => {
  const frame = useCurrentFrame();
  const [x0, y0, x1, y1] = box;
  const w = x1 - x0;
  const h = y1 - y0;
  const scene = ctx.video.scenes.find((s) => frame >= s.from && frame < s.to) ?? ctx.video.scenes[0];
  const on = prog(frame, 10, 24, inOut);
  const title = scene.type === "title";
  const scale = Math.min(w / (BW + 60), h / (BH + 20));
  return (
    <div
      style={{
        position: "absolute",
        left: x0,
        top: y0,
        width: w,
        height: h,
        overflow: "hidden",
        opacity: on,
        background: "radial-gradient(120% 130% at 50% 0%, #24406b 0%, #12203c 60%, #0b1326 100%)",
      }}
    >
      {!text ? null : title ? (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 26 }}>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 92, letterSpacing: -2, lineHeight: 1, color: "#ffffff", ...rise(frame, scene.lines[0].from - 8, 18) }}>{String(scene.heading ?? "")}</div>
          {scene.kicker ? (
            <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 36, letterSpacing: 5, color: "#0b1326", background: "#f2b950", borderRadius: 12, padding: "9px 26px", ...rise(frame, scene.lines[0].from + 14, 14) }}>
              {String(scene.kicker)}
            </div>
          ) : null}
        </div>
      ) : (
        <div style={{ position: "absolute", left: (w - BW * scale) / 2, top: (h - BH * scale) / 2, scale, transformOrigin: "0 0" }}>
          <Board ctx={ctx} />
        </div>
      )}
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(160deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0) 38%)" }} />
    </div>
  );
};

/** A video set in a photographed room: the presenters sit in its chairs, in front of its TV. */
export const Studio: React.FC<{ ctx: Ctx; set: StudioSet }> = ({ ctx, set }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const total = ctx.video.total;
  const shots = shotsFor(ctx);
  const shot = shots.find((s) => frame >= s.from && frame < s.to) ?? shots[shots.length - 1];
  const view = viewFor(set, shot, frame, ctx.tall);
  const close = shot.on !== "wide"; // the room goes out of focus, and the TV, half out of frame, shows no text
  const k = width / view[2];
  const plane: React.CSSProperties = { position: "absolute", left: 0, top: 0, width: set.size[0], height: set.size[1], transformOrigin: "0 0", transform: `scale(${k}) translate(${-view[0]}px, ${-view[1]}px)` };
  const music = ctx.project.music;
  const level = music ? interpolate(frame, [0, 40, total - 50, total - 4], [0, music.volume, music.volume, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <div style={{ ...plane, filter: close ? "blur(3.2px)" : undefined }}>
        <Img src={staticFile(set.room)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
        <Tv ctx={ctx} box={set.tv} text={!close} />
        {set.shadows.map(([x, y, w, h, a], i) => (
          <div key={i} style={{ position: "absolute", left: x - w / 2, top: y - h / 2, width: w, height: h, background: `radial-gradient(closest-side, rgba(20,8,2,${a}), rgba(20,8,2,0))` }} />
        ))}
      </div>
      <ThreeCanvas width={width} height={height} flat gl={{ alpha: true, antialias: true }} camera={{ near: 0.1, far: 30 }} style={{ position: "absolute", inset: 0 }}>
        <Camera set={set} view={view} />
        {/* Warm room light: soft fill, a key from above the camera, and the lit shelves behind each shoulder. */}
        <hemisphereLight args={["#ffeeda", "#7a5238", 1.35]} />
        <directionalLight position={[0, 2.6, 4]} intensity={1.85} color="#fff0de" />
        <directionalLight position={[-3, 2.4, -1.6]} intensity={1.1} color="#ffb765" />
        <directionalLight position={[3, 2.4, -1.6]} intensity={1.1} color="#ffb765" />
        {ctx.project.cast.map((m, i) => (
          <SeatedPresenter key={m.id} ctx={ctx} set={set} member={m} index={i} />
        ))}
      </ThreeCanvas>
      <div style={plane}>
        <Img src={staticFile(set.front)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: ctx.tall ? 260 : 44 }}>
        <Captions ctx={ctx} />
      </div>
      <AbsoluteFill style={{ background: "#000", opacity: 1 - prog(frame, 0, 12, inOut) + prog(frame, total - 14, 14, inOut) }} />
      {music ? <Audio name="Music" src={staticFile(music.file)} volume={level} loop /> : null}
      {ctx.lines
        .filter((l) => l.voiceFile)
        .map((l) => (
          <Sequence key={l.id} name={`Voice ${l.id}`} from={l.from} durationInFrames={l.dur + 6} layout="none">
            <Audio src={staticFile(l.voiceFile as string)} />
          </Sequence>
        ))}
    </AbsoluteFill>
  );
};
