// Lists what can be rendered, and (for CI) splits the chosen videos into
// chunks that separate machines render side by side.
//   node scripts/plan.mjs --list
//   node scripts/plan.mjs --project predictions-2027 --video short --chunk 900
import { appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { buildTimeline, listCompositions, listProjects, listVoices, voiceHash } from "./lib.mjs";

const arg = (name, fallback = "") => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : fallback;
};
const pick = (value, id) =>
  !value ||
  value === "all" ||
  value
    .split(",")
    .map((s) => s.trim())
    .includes(id);

const projects = listProjects();
const voices = listVoices();
const chunk = Number(arg("chunk", "900"));
const comps = listCompositions(projects).filter((c) => pick(arg("project"), c.project) && pick(arg("video"), c.video) && pick(arg("format"), c.format));

const jobs = [];
const totals = {};
const counts = {};
for (const c of comps) {
  const p = projects.find((x) => x.id === c.project);
  const total = buildTimeline(
    p,
    p.videos.find((v) => v.id === c.video),
  ).total;
  totals[c.id] = total;
  const n = Math.max(1, Math.ceil(total / chunk));
  counts[c.id] = n;
  for (let i = 0; i < n; i++) jobs.push({ comp: c.id, part: `${i + 1}/${n}`, label: `${c.id} ${i + 1}/${n}` });
}

// Lines whose voice file is missing or was made from different words.
const missing = [];
for (const p of projects.filter((x) => comps.some((c) => c.project === x.id))) {
  const cast = Object.fromEntries(p.cast.map((c) => [c.id, c]));
  for (const v of p.videos.filter((x) => comps.some((c) => c.project === p.id && c.video === x.id))) {
    for (const s of v.scenes) {
      for (const l of s.lines) {
        const voice = cast[l.speaker]?.voice;
        if (!voice || !voices[voice]) continue;
        const ok = existsSync(join(p.dir, "voices", `${l.id}.wav`)) && p.voiceManifest[l.id] === voiceHash(voice, l.say);
        if (!ok) missing.push(`${p.id}/${l.id}`);
      }
    }
  }
}

if (process.argv.includes("--list")) {
  for (const c of comps) console.log(`${c.id.padEnd(44)} ${String(totals[c.id]).padStart(6)} frames  ${(totals[c.id] / 30).toFixed(1)}s`);
  console.log(
    missing.length
      ? `\n${missing.length} line(s) need a voice file: ${missing.slice(0, 12).join(", ")}${missing.length > 12 ? ", ..." : ""}`
      : "\nEvery line has a current voice file.",
  );
} else {
  const out = { comps: comps.map((c) => ({ id: c.id, parts: counts[c.id] })), jobs, missing };
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `jobs=${JSON.stringify(jobs)}\ncomps=${JSON.stringify(out.comps)}\nneeds_voices=${missing.length > 0}\nprojects=${[...new Set(comps.map((c) => c.project))].join(",")}\n`,
    );
  }
  console.log(JSON.stringify(out, null, 1));
  if (!comps.length) {
    console.error("Nothing matches that project, video and format.");
    process.exit(1);
  }
}
