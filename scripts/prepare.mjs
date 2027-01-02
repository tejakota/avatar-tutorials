// Builds what the video code reads: copies avatar models and voice files into
// public/, and writes src/generated/content.json with every video's timeline.
// Runs before the Studio, a render or a type-check.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildTimeline, listAvatars, listProjects, readJson, ROOT, SIZES } from "./lib.mjs";

const pub = join(ROOT, "public");
for (const d of ["avatars", "voices", "content", "sets"]) rmSync(join(pub, d), { recursive: true, force: true });

const avatars = listAvatars();
mkdirSync(join(pub, "avatars"), { recursive: true });
for (const a of Object.values(avatars)) {
  cpSync(join(ROOT, "avatars", a.id, a.file), join(pub, "avatars", `${a.id}.glb`));
  a.url = `avatars/${a.id}.glb`;
}

/** A photographed room from sets/, with its pictures copied to public/. */
const loadSet = (id) => {
  const dir = join(ROOT, "sets", id);
  if (!existsSync(dir)) throw new Error(`There is no set "${id}" in sets/`);
  const set = readJson(join(dir, "set.json"));
  for (const k of ["room", "front"]) {
    cpSync(join(dir, set[k]), join(pub, "sets", id, set[k]));
    set[k] = `sets/${id}/${set[k]}`;
  }
  return set;
};

const projects = {};
let voiced = 0;
let unvoiced = 0;
for (const p of listProjects()) {
  for (const c of p.cast) {
    if (!avatars[c.avatar]) throw new Error(`${p.id}: cast member "${c.id}" uses avatar "${c.avatar}", which is not in avatars/`);
  }
  const voices = join(p.dir, "voices");
  if (existsSync(voices)) {
    mkdirSync(join(pub, "voices", p.id), { recursive: true });
    for (const f of readdirSync(voices).filter((n) => n.endsWith(".wav"))) cpSync(join(voices, f), join(pub, "voices", p.id, f));
  }
  if (existsSync(join(p.dir, "assets"))) cpSync(join(p.dir, "assets"), join(pub, "content", p.id), { recursive: true });
  const videos = {};
  for (const v of p.videos) {
    const ids = new Set();
    for (const s of v.scenes) {
      for (const l of s.lines) {
        if (ids.has(l.id)) throw new Error(`${p.id}/${v.file}: line id "${l.id}" is used twice`);
        ids.add(l.id);
        if (!p.cast.some((c) => c.id === l.speaker)) throw new Error(`${p.id}/${v.file}: line "${l.id}" has speaker "${l.speaker}", who is not in the cast`);
      }
    }
    for (const f of v.formats ?? ["16x9"]) if (!SIZES[f]) throw new Error(`${p.id}/${v.file}: unknown format "${f}" (use ${Object.keys(SIZES).join(", ")})`);
    const t = buildTimeline(p, v);
    for (const s of t.scenes) for (const l of s.lines) l.voiceFile ? voiced++ : unvoiced++;
    videos[v.id] = { id: v.id, formats: v.formats ?? ["16x9"], farewell: v.farewell ?? true, ...t };
  }
  projects[p.id] = { id: p.id, title: p.title, cast: p.cast, dial: p.dial ?? null, music: p.music ?? { file: "audio/bed.mp3", volume: 0.13 }, theme: p.theme ?? {}, set: p.set ? loadSet(p.set) : null, videos };
}

mkdirSync(join(ROOT, "src", "generated"), { recursive: true });
writeFileSync(join(ROOT, "src", "generated", "content.json"), JSON.stringify({ sizes: SIZES, avatars, projects }));
console.log(`prepared ${Object.keys(projects).length} project(s), ${Object.keys(avatars).length} avatar(s); ${voiced} voiced line(s), ${unvoiced} without a voice file`);
