// Shared by prepare, plan and render: reads the avatar library and the content
// projects, and works out every video's timing.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const FPS = 30;
export const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const dirs = (p) =>
  existsSync(p)
    ? readdirSync(p, { withFileTypes: true })
        .filter((d) => d.isDirectory() && !d.name.startsWith("_"))
        .map((d) => d.name)
        .sort()
    : [];

/** The same hash tools/voices/generate.py stores: a voice file is current while its text and voice match. */
export const voiceHash = (voice, say) => createHash("sha1").update(`${voice}|${say}`).digest("hex").slice(0, 16);

export const listAvatars = () => Object.fromEntries(dirs(join(ROOT, "avatars")).map((id) => [id, { id, ...readJson(join(ROOT, "avatars", id, "avatar.json")) }]));
export const listVoices = () => Object.fromEntries(dirs(join(ROOT, "voices")).map((id) => [id, { id, ...readJson(join(ROOT, "voices", id, "voice.json")) }]));

export const listProjects = () =>
  dirs(join(ROOT, "content")).map((id) => {
    const dir = join(ROOT, "content", id);
    const project = readJson(join(dir, "project.json"));
    const videos = project.videos.map((v) => ({ ...v, ...readJson(join(dir, v.file)) }));
    const manifestPath = join(dir, "voices", "manifest.json");
    return { id, dir, ...project, videos, voiceManifest: existsSync(manifestPath) ? readJson(manifestPath) : {} };
  });

/** Decode a PCM (16-bit) or float (32-bit) WAV to mono samples in −1..1. */
export const readWav = (path) => {
  const b = readFileSync(path);
  if (b.toString("ascii", 0, 4) !== "RIFF" || b.toString("ascii", 8, 12) !== "WAVE") throw new Error(`${path} is not a WAV file`);
  let fmt = null;
  let data = null;
  for (let o = 12; o + 8 <= b.length; ) {
    const id = b.toString("ascii", o, o + 4);
    const size = b.readUInt32LE(o + 4);
    if (id === "fmt ") fmt = { format: b.readUInt16LE(o + 8), channels: b.readUInt16LE(o + 10), rate: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) };
    if (id === "data") data = b.subarray(o + 8, Math.min(b.length, o + 8 + size));
    o += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error(`${path} has no audio data`);
  const bytes = fmt.bits / 8;
  const frames = Math.floor(data.length / (bytes * fmt.channels));
  const out = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let s = 0;
    for (let c = 0; c < fmt.channels; c++) {
      const p = (i * fmt.channels + c) * bytes;
      s +=
        fmt.format === 3
          ? data.readFloatLE(p)
          : fmt.bits === 16
            ? data.readInt16LE(p) / 32768
            : fmt.bits === 24
              ? data.readIntLE(p, 3) / 8388608
              : data.readInt32LE(p) / 2147483648;
    }
    out[i] = s / fmt.channels;
  }
  return { rate: fmt.rate, samples: out };
};

/** A line's length in seconds and its mouth-opening curve, one value per video frame. */
export const measureVoice = (path) => {
  const { rate, samples } = readWav(path);
  const per = rate / FPS;
  const env = [];
  for (let i = 0; i * per < samples.length; i++) {
    let sum = 0;
    let n = 0;
    for (let k = Math.floor(i * per); k < Math.min(samples.length, (i + 1) * per); k++) {
      sum += samples[k] * samples[k];
      n++;
    }
    env.push(Math.sqrt(sum / Math.max(1, n)));
  }
  const peak = Math.max(...env, 1e-6);
  return { seconds: samples.length / rate, mouth: env.map((v) => +Math.min(1, Math.sqrt(v / peak) * 1.15).toFixed(2)) };
};

/** Mouth shapes from tools/voices/lipsync.py, if they were made from this exact voice file. */
const mouthShapes = (wav) => {
  const path = wav.replace(/\.wav$/, ".mouth.json");
  if (!existsSync(path)) return null;
  const { voice, shapes, frames } = readJson(path);
  if (voice === createHash("sha1").update(readFileSync(wav)).digest("hex").slice(0, 16)) return { shapes, frames };
  console.warn(`${path} was made from another recording. Run tools/voices/lipsync.py again.`);
  return null;
};

const LEAD = { normal: { title: 56, default: 32 }, fast: { title: 44, default: 23 } };
const TAIL = { normal: 80, fast: 54 };
const GAP = 9;

/**
 * Lay a video's scenes on the timeline. Lines with a voice file take its
 * length; the rest are estimated from their word count. Consecutive scenes
 * of a type listed in `merge` share one on-screen block.
 */
export const buildTimeline = (project, video, merge = ["chapter"]) => {
  const pace = video.pace === "fast" ? "fast" : "normal";
  const lines = [];
  const scenes = [];
  let f = 0;
  video.scenes.forEach((raw, index) => {
    const { lines: rawLines, ...props } = raw;
    const scene = { ...props, index, from: f, to: 0, lines: [] };
    f += LEAD[pace][raw.type] ?? LEAD[pace].default;
    for (const l of rawLines) {
      const wav = join(project.dir, "voices", `${l.id}.wav`);
      const voice = existsSync(wav) ? measureVoice(wav) : null;
      const seconds = voice ? voice.seconds : l.say.split(/\s+/).length / 2.55 + 0.35;
      const dur = Math.round(seconds * FPS);
      const line = {
        ...l,
        caption: l.caption ?? l.say,
        scene: index,
        from: f,
        dur,
        end: f + dur,
        voiceFile: voice ? `voices/${project.id}/${l.id}.wav` : null,
        mouth: voice ? voice.mouth : null,
        sounds: voice ? mouthShapes(wav) : null,
      };
      lines.push(line);
      scene.lines.push(line);
      f += dur + GAP;
    }
    scenes.push(scene);
  });
  const total = f + TAIL[pace];
  scenes.forEach((s, i) => (s.to = scenes[i + 1] ? scenes[i + 1].from : total));
  const blocks = [];
  for (const s of scenes) {
    const last = blocks[blocks.length - 1];
    if (last && last.type === s.type && merge.includes(s.type)) {
      last.to = s.to;
      last.scenes.push(s.index);
    } else {
      blocks.push({ type: s.type, from: s.from, to: s.to, scenes: [s.index] });
    }
  }
  return { fps: FPS, total, scenes, blocks, lines: lines.map((l) => l.id) };
};

export const SIZES = { "16x9": [1920, 1080], "9x16": [1080, 1920], "1x1": [1080, 1080], "4x5": [1080, 1350] };

/** Every renderable composition: one per project, video and format. */
export const listCompositions = (projects = listProjects()) =>
  projects.flatMap((p) => p.videos.flatMap((v) => (v.formats ?? ["16x9"]).map((format) => ({ id: `${p.id}-${v.id}-${format}`, project: p.id, video: v.id, format }))));
