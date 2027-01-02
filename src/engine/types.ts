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
  [field: string]: unknown;
};
export type Scene = { type: string; index: number; from: number; to: number; lines: Line[]; [field: string]: unknown };
/** What is on the graphics panel for a stretch of time: one scene, or a run of merged ones. */
export type Block = { type: string; from: number; to: number; scenes: number[] };
export type Video = { id: string; formats: string[]; fps: number; total: number; scenes: Scene[]; blocks: Block[] };
export type CastMember = { id: string; avatar: string; voice?: string; side: "left" | "right"; color: string };
export type Project = {
  id: string;
  title: string;
  cast: CastMember[];
  dial: { labels: string[] } | null;
  music: { file: string; volume: number } | null;
  theme: Record<string, string | number>;
  /** "studio": anchors at a news desk with the graphics on a display. "stage": presenters standing either side of the graphics. */
  set: "studio" | "stage";
  videos: Record<string, Video>;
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
