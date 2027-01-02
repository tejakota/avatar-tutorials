// Renders videos to out/<composition>.mp4.
//   node scripts/render.mjs                               every video
//   node scripts/render.mjs predictions-2027-short-9x16   one video
//   node scripts/render.mjs <id> --chunk 2/5              only that part, to out/chunks/ (CI)
//   node scripts/render.mjs <id> --assemble               join the parts and add the sound (CI)
// A video is rendered in parts so an interrupted run can pick up where it stopped.
// Environment: BROWSER_EXECUTABLE (a Chrome to use), GL (default swangle, or angle on Windows), CONCURRENCY, CHUNK (frames per part).
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { listCompositions, readJson, ROOT } from "./lib.mjs";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i > -1 ? (args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true) : null;
};
const ids = args.filter((a, i) => !a.startsWith("--") && !(args[i - 1] ?? "").match(/^--(chunk|out|assemble)$/));
const out = join(ROOT, flag("out") || "out");
const bundle = join(ROOT, ".bundle");
const run = (cmd, a) => {
  const r = spawnSync(cmd, a, { cwd: ROOT, stdio: "inherit" });
  if (r.status !== 0) throw new Error(`${cmd} ${a.slice(0, 3).join(" ")} failed`);
};
// Called through node, because "npx" cannot be started directly on Windows.
const remotion = (...a) => run(process.execPath, [join(ROOT, "node_modules", "@remotion", "cli", "remotion-cli.js"), ...a]);
const browser = process.env.BROWSER_EXECUTABLE ? [`--browser-executable=${process.env.BROWSER_EXECUTABLE}`] : [];
const common = [`--gl=${process.env.GL || (process.platform === "win32" ? "angle" : "swangle")}`, ...browser, ...(process.env.CONCURRENCY ? [`--concurrency=${process.env.CONCURRENCY}`] : [])];

run(process.execPath, ["scripts/prepare.mjs"]);
if (!flag("assemble") || !existsSync(bundle)) remotion("bundle", "--out-dir", bundle);
const content = readJson(join(ROOT, "src", "generated", "content.json"));
const all = listCompositions();
const chosen = ids.length
  ? ids.map(
      (id) =>
        all.find((c) => c.id === id) ??
        (() => {
          throw new Error(`No composition "${id}". Run: npm run list`);
        })(),
    )
  : all;

const parts = (total, n) => Array.from({ length: n }, (_, i) => [Math.floor((total * i) / n), Math.floor((total * (i + 1)) / n) - 1]);
const partFile = (id, i) => join(out, "chunks", id, `${String(i).padStart(3, "0")}.mp4`);

const renderPart = (id, range, i) => {
  const file = partFile(id, i);
  if (existsSync(file)) return;
  mkdirSync(join(out, "chunks", id), { recursive: true });
  const tmp = file.replace(/\.mp4$/, ".partial.mp4");
  remotion("render", bundle, id, tmp, `--frames=${range[0]}-${range[1]}`, "--muted", "--crf=19", ...common);
  renameSync(tmp, file);
};

const assemble = (id, n) => {
  const dir = join(out, "chunks", id);
  const wav = join(dir, "audio.wav");
  if (!existsSync(wav)) remotion("render", bundle, id, wav, "--codec=wav", ...browser);
  const list = join(dir, "list.txt");
  writeFileSync(list, Array.from({ length: n }, (_, i) => `file '${partFile(id, i)}'`).join("\n"));
  for (let i = 0; i < n; i++) if (!existsSync(partFile(id, i))) throw new Error(`${id}: part ${i + 1} of ${n} has not been rendered`);
  const tmp = join(out, `${id}.partial.mp4`);
  remotion(
    "ffmpeg",
    "-y",
    "-loglevel",
    "error",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    list,
    "-i",
    wav,
    "-map",
    "0:v",
    "-map",
    "1:a",
    "-c:v",
    "copy",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-movflags",
    "+faststart",
    tmp,
  );
  renameSync(tmp, join(out, `${id}.mp4`));
  console.log(`\n✔ ${join(out, `${id}.mp4`)}`);
};

for (const c of chosen) {
  const total = content.projects[c.project].videos[c.video].total;
  const chunk = flag("chunk");
  if (chunk && chunk !== true) {
    const [k, n] = chunk.split("/").map(Number);
    renderPart(c.id, parts(total, n)[k - 1], k - 1);
  } else if (flag("assemble")) {
    assemble(c.id, Number(flag("assemble") === true ? readFileSync(join(out, "chunks", c.id, "count"), "utf8") : flag("assemble")));
  } else {
    const n = Math.max(1, Math.ceil(total / Number(process.env.CHUNK || 900)));
    parts(total, n).forEach((r, i) => renderPart(c.id, r, i));
    assemble(c.id, n);
  }
}
