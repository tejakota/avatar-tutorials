/** One spoken line. Scene types read their own extra fields (cards, item, tagline, ...) from it. */
export type Line = {
  id: string;
  speaker: string;
  say: string;
  caption: string;
  /** A gesture name from the avatar's avatar.json, a raw clip name, or "none". */
  gesture?: string;
  scene: number;
  from: number;
  dur: number;
  end: number;
  voiceFile: string | null;
  mouth: number[] | null;
  /** Mouth shapes for every frame, sound by sound, when tools/voices/lipsync.py has been run. */
  sounds: { shapes: string[]; frames: number[][] } | null;
  [field: string]: unknown;
};
export type Scene = { type: string; index: number; from: number; to: number; lines: Line[]; [field: string]: unknown };
/** What is on the graphics panel for a stretch of time: one scene, or a run of merged ones. */
export type Block = { type: string; from: number; to: number; scenes: number[] };
export type Video = { id: string; formats: string[]; farewell: boolean; fps: number; total: number; scenes: Scene[]; blocks: Block[] };
export type CastMember = { id: string; avatar: string; voice?: string; side: "left" | "right"; color: string; /** Tints for the model's materials, by name. */ colors?: Record<string, string> };
export type Project = {
  id: string;
  title: string;
  cast: CastMember[];
  dial: { labels: string[] } | null;
  music: { file: string; volume: number } | null;
  theme: Record<string, string | number>;
  /** A room from sets/ to sit in, instead of the drawn backdrop. */
  set: StudioSet | null;
  videos: Record<string, Video>;
};
type SeatPlace = { x: number; z: number; hip: number; turn: number; face: [number, number] };
/** A photographed room. Places in the picture use the coordinates of `size`; seats and camera are in metres. */
export type StudioSet = {
  size: [number, number];
  room: string;
  front: string;
  tv: [number, number, number, number];
  camera: { horizon: number; focal: number; height: number; distance: number };
  seats: { left: SeatPlace; right: SeatPlace };
  scale?: number;
  shadows: [number, number, number, number, number][];
};
export type AvatarDef = {
  id: string;
  name: string;
  url: string;
  height: number;
  clips: { idle: string; talk: string; gestures: Record<string, string> };
  face: {
    eyes: string[];
    /** The head bone, tipped slightly so the face meets the camera. */
    head?: string;
    blink: string[];
    browUp: string;
    mouth: { open: string; round: string; wide: string; small: string };
    restSmile: string;
    talkSmile: string;
    zero: string[];
  };
};
/** Everything a scene or layer needs to know about the video being drawn. */
export type Ctx = {
  project: Project;
  video: Video;
  lines: Line[];
  tall: boolean;
  colorOf: (speaker: string) => string;
};
export type SceneProps = { ctx: Ctx; scenes: Scene[]; from: number; to: number };
