// The studio's layout, the shot list and the maths that lets flat DOM layers
// (the wall and the display) sit exactly where the 3D camera sees them.
import { Easing, interpolate } from "remotion";
import { PerspectiveCamera, Vector3 } from "three";
import type { Ctx } from "./types";

export const FOV = 24;
export type Vec = [number, number, number];
export type Cam = { pos: Vec; target: Vec };
export type ShotKind = "wide" | "screen" | "close";
export type Shot = { from: number; kind: ShotKind; side: number };

/** Where things stand, in metres. A tall frame stacks the display above a narrower desk. */
export type Set = {
  /** Distance of each anchor from the middle. */
  anchorX: number;
  /** How far the anchors are sunk behind the desk, so they read as seated. */
  anchorDrop: number;
  desk: { width: number; top: number; depth: number; z: number };
  /** The display's centre, size and distance behind the anchors. */
  display: { x: number; y: number; w: number; h: number; z: number };
  wall: { w: number; h: number; z: number };
};

export const studioSet = (tall: boolean, anchors: number): Set =>
  tall
    ? {
        anchorX: anchors > 1 ? 0.56 : 0,
        anchorDrop: 0.1,
        desk: { width: 2.7, top: 0.7, depth: 0.6, z: 0.46 },
        display: { x: 0, y: 2.5, w: 1.84, h: 1.56, z: -0.95 },
        wall: { w: 7, h: 5.4, z: -1 },
      }
    : {
        anchorX: 1.5,
        anchorDrop: 0.1,
        desk: { width: 5.2, top: 0.7, depth: 0.6, z: 0.46 },
        display: { x: 0, y: 1.6, w: 2.2, h: 1.55, z: -0.95 },
        wall: { w: 11, h: 4.6, z: -1 },
      };

const sideOf = (ctx: Pick<Ctx, "project">, speaker: string) => (ctx.project.cast.find((c) => c.id === speaker)?.side === "right" ? 1 : -1);

/**
 * The edit: which camera is live from which frame. A scene opens on the wide
 * shot; each line then cuts to its speaker and on to the display, the way a
 * studio director follows the story.
 */
export const shotList = (ctx: Pick<Ctx, "project" | "video" | "lines">): Shot[] => {
  const shots: Shot[] = [{ from: 0, kind: "wide", side: 0 }];
  for (const scene of ctx.video.scenes) {
    if (scene.index > 0) shots.push({ from: scene.from, kind: "wide", side: scene.index % 2 ? 1 : -1 });
    scene.lines.forEach((l, i) => {
      const side = sideOf(ctx, l.speaker);
      if (scene.type === "chapter") {
        shots.push({ from: l.from - 8, kind: "close", side });
        if (l.dur > 70) shots.push({ from: l.from + 34, kind: "screen", side });
      } else if (scene.type === "title") {
        if (i > 0) shots.push({ from: l.from - 8, kind: "close", side }, { from: l.from + Math.min(50, Math.round(l.dur * 0.4)), kind: "screen", side });
      } else if (scene.type === "outro") {
        shots.push({ from: l.from - 8, kind: i % 2 ? "screen" : "close", side });
        if (i % 2 === 0 && l.dur > 90) shots.push({ from: l.from + 40, kind: "screen", side });
      } else {
        shots.push({ from: l.from - 8, kind: i % 3 === 2 ? "close" : "screen", side });
        if (i % 3 === 2 && l.dur > 80) shots.push({ from: l.from + 36, kind: "screen", side });
      }
    });
  }
  const end = ctx.lines[ctx.lines.length - 1].end;
  shots.push({ from: end + 12, kind: "wide", side: 0 });
  return shots.filter((s, i, a) => i === 0 || s.from - a[i - 1].from >= 18).sort((a, b) => a.from - b.from);
};

const ease = Easing.bezier(0.65, 0, 0.35, 1);

/** The live camera on this frame. Every shot drifts a little, so nothing is ever locked off. */
export const cameraAt = (ctx: Ctx, shots: Shot[], frame: number): Cam => {
  const set = studioSet(ctx.tall, ctx.project.cast.length);
  let i = 0;
  for (let k = 0; k < shots.length; k++) if (shots[k].from <= frame) i = k;
  const shot = shots[i];
  const length = (shots[i + 1]?.from ?? ctx.video.total) - shot.from;
  const u = Math.min(1, (frame - shot.from) / Math.max(1, length));
  const t = (frame - shot.from) / 30;
  const sway = Math.sin(frame / 61) * 0.02;
  const d = set.display;
  const s = shot.side;
  let cam: Cam;
  if (ctx.tall) {
    if (shot.kind === "close") cam = { pos: [s * (set.anchorX - 0.1), 1.32, 3.2 - 0.05 * t], target: [s * set.anchorX, 1.2, 0] };
    else if (shot.kind === "screen") cam = { pos: [s * 0.34 - s * 0.03 * t, 2.02, 7.7 - 0.07 * t], target: [s * 0.1, 2.04, -0.3] };
    else cam = { pos: [s * (0.25 - 0.06 * t), 2.0, 8.3 - 0.08 * t], target: [0, 2.0, -0.3] };
  } else if (shot.kind === "close") {
    cam = { pos: [s * (set.anchorX - 0.42) + s * 0.02 * t, 1.36, 2.75 - 0.05 * t], target: [s * (set.anchorX - 0.1), 1.17, 0] };
  } else if (shot.kind === "screen") {
    cam = { pos: [s * (0.95 - 0.04 * t), 1.55, 4.4 - 0.07 * t], target: [s * 0.42, d.y - 0.2, -0.5] };
  } else {
    cam = { pos: [s * (0.5 - 0.09 * t), 1.62, 5.45 - 0.07 * t], target: [0, 1.3, -0.4] };
  }
  // First and last seconds: a crane down into the studio, and a pull back out of it.
  const open = interpolate(frame, [0, 75], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  const close = interpolate(frame, [ctx.video.total - 70, ctx.video.total], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  const lift = open * 0.9 + close * 0.25;
  const back = open * 2.6 + close * 1.1;
  void u;
  return { pos: [cam.pos[0] + sway, cam.pos[1] + lift, cam.pos[2] + back], target: [cam.target[0], cam.target[1] + lift * 0.35, cam.target[2]] };
};

const probe = new PerspectiveCamera(FOV, 1, 0.1, 80);
const v = new Vector3();

/** Where world points land on the frame, in pixels, for this camera. */
export const projector = (cam: Cam, width: number, height: number) => {
  probe.aspect = width / height;
  probe.position.set(...cam.pos);
  probe.lookAt(...cam.target);
  probe.updateProjectionMatrix();
  probe.updateMatrixWorld(true);
  return (p: Vec): [number, number] => {
    v.set(...p).project(probe);
    return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
  };
};

/**
 * The CSS transform that maps a w × h element (origin top left) onto four
 * frame points: top left, top right, bottom right, bottom left.
 */
export const quadTransform = (w: number, h: number, q: [number, number][]) => {
  const src: [number, number][] = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [X, Y] = q[i];
    A.push([x, y, 1, 0, 0, 0, -X * x, -X * y, X]);
    A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y, Y]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
    }
  }
  const m = A.map((row, i) => row[8] / row[i]);
  return `matrix3d(${m[0]},${m[3]},0,${m[6]},${m[1]},${m[4]},0,${m[7]},0,0,1,0,${m[2]},${m[5]},0,1)`;
};

/** The four corners of an upright rectangle facing the camera, for `quadTransform`. */
export const uprightQuad = (cx: number, cy: number, w: number, h: number, z: number): Vec[] => [
  [cx - w / 2, cy + h / 2, z],
  [cx + w / 2, cy + h / 2, z],
  [cx + w / 2, cy - h / 2, z],
  [cx - w / 2, cy - h / 2, z],
];
