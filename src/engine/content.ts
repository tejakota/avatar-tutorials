import generated from "../generated/content.json";
import type { AvatarDef, Ctx, Project } from "./types";

type Generated = { sizes: Record<string, [number, number]>; avatars: Record<string, AvatarDef>; projects: Record<string, Project> };
const data = generated as unknown as Generated;

export const SIZES = data.sizes;
export const projects = Object.values(data.projects);
export const avatarDef = (id: string) => data.avatars[id];

const cache = new Map<string, Omit<Ctx, "tall">>();

/** The prepared project and video, with its lines in speaking order. */
export const loadVideo = (projectId: string, videoId: string) => {
  const key = `${projectId}/${videoId}`;
  let hit = cache.get(key);
  if (!hit) {
    const project = data.projects[projectId];
    const video = project?.videos[videoId];
    if (!video) throw new Error(`No video "${videoId}" in project "${projectId}". Run: npm run list`);
    const colors = Object.fromEntries(project.cast.map((c) => [c.id, c.color]));
    hit = { project, video, lines: video.scenes.flatMap((s) => s.lines), colorOf: (speaker: string) => colors[speaker] ?? "#6d3df5" };
    cache.set(key, hit);
  }
  return hit;
};

/** The line being spoken at `frame`, if any. */
export const lineAt = (ctx: Pick<Ctx, "lines">, frame: number) => ctx.lines.find((l) => frame >= l.from && frame < l.end) ?? null;
