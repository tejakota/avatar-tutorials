"""
Mouth shapes for every spoken line, sound by sound. Windows only.

Windows' built-in speech engine reads each line and reports which sound it is
making when. That reading is lined up with the real voice file by comparing
how the two sound, so it works for cloned and recorded voices. Writes
content/<project>/voices/<line id>.mouth.json: weights of the avatar's mouth
shapes for every video frame. Without that file a line falls back to a mouth
that follows loudness.

    python tools/voices/lipsync.py --project ai-2026-recap
"""
import argparse
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]
SR, HOP, FPS = 16000, 160, 30
NAMES = ["AA", "EE", "IH", "OH", "OO", "FV", "MBP"]
# Windows viseme number -> weight of each shape in NAMES
SHAPES = np.float32([
    (0, 0, 0, 0, 0, 0, 0), (.6, .1, 0, 0, 0, 0, 0), (1, 0, 0, 0, 0, 0, 0), (.25, 0, 0, .85, 0, 0, 0), (.4, .45, 0, 0, 0, 0, 0), (.1, 0, .3, .4, 0, 0, 0),
    (.05, .8, 0, 0, 0, 0, 0), (0, 0, 0, 0, .95, 0, 0), (.1, 0, 0, .9, 0, 0, 0), (.9, 0, 0, 0, 0, 0, 0), (.1, 0, 0, .85, 0, 0, 0), (.9, .1, 0, 0, 0, 0, 0),
    (.3, 0, .1, 0, 0, 0, 0), (0, 0, .2, 0, .45, 0, 0), (.15, 0, .5, 0, 0, 0, 0), (0, .4, .15, 0, 0, 0, 0), (0, 0, .25, 0, .5, 0, 0), (.05, 0, .45, 0, 0, 0, 0),
    (0, 0, 0, 0, 0, 1, 0), (0, .1, .35, 0, 0, 0, 0), (.15, 0, .3, 0, 0, 0, 0), (0, 0, 0, 0, 0, 0, 1)])
GLIDE = {8: 7, 9: 7, 10: 6, 11: 6}      # ow, aw, oy, ay end in another shape
TOUCH = {18: 5, 21: 6}                  # f v and p b m must be reached in full


def read(path):
    a, sr = sf.read(path, dtype="float32", always_2d=True)
    a = a.mean(1)
    n = int(len(a) * SR / sr)
    k = max(1, round(sr / SR))
    a = np.convolve(a, np.ones(k) / k, "same")
    return np.interp(np.arange(n) * sr / SR, np.arange(len(a)), a).astype(np.float32)


def features(a):
    """Log mel spectrum per 10 ms, which steps hold speech, and loudness."""
    f = np.lib.stride_tricks.sliding_window_view(np.pad(a, (200, 400)), 400)[::HOP] * np.hanning(400)
    p = np.abs(np.fft.rfft(f, 512)) ** 2
    hz = 700 * (10 ** (np.linspace(0, 2595 * np.log10(1 + 7000 / 700), 28) / 2595) - 1) * 512 / SR
    k = np.arange(257)
    bank = np.stack([np.clip(np.minimum((k - hz[i]) / (hz[i + 1] - hz[i]), (hz[i + 2] - k) / (hz[i + 2] - hz[i + 1])), 0, None) for i in range(26)], 1)
    e = np.sqrt((f ** 2).mean(1))
    m = np.log(p @ bank + 1e-6)
    speech = e > e.max() * 0.03
    m = (m - m[speech].mean(0)) / (m[speech].std(0) + 1e-3)
    return np.hstack([m, np.gradient(m, axis=0) * 2]), speech, e


def short_gaps(speech, longest=10):
    out, run = [], 0
    for i, s in enumerate(speech):
        run = 0 if s else run + 1
        if run <= longest:
            out.append(i)
    return np.array(out)


def line_up(target, guide):
    """For each 10 ms of target, the matching time in guide (dynamic time warping)."""
    (A, sa, e), (B, sb, _) = features(target), features(guide)
    ia, ib = short_gaps(sa), short_gaps(sb)
    X, Y = A[ia], B[ib]
    C = 1 - (X / np.linalg.norm(X, axis=1, keepdims=True)) @ (Y / np.linalg.norm(Y, axis=1, keepdims=True)).T
    n, m = C.shape
    D, back, moves = np.full((n + 2, m + 2), np.inf), np.zeros((n, m), np.int8), ((1, 1), (1, 2), (2, 1), (1, 0))
    D[1, 1] = 0
    for i in range(n):
        c = C[i]
        o = np.stack([D[i + 1, 1:m + 1] + c, D[i + 1, :m] + 1.3 * c, D[i, 1:m + 1] + 1.3 * c, D[i + 1, 2:m + 2] + 1.6 * c])
        back[i] = np.argmin(o, 0)
        D[i + 2, 2:] = o[back[i], np.arange(m)]
    i, j, pairs = n - 1, m - 1, []
    while i >= 0 and j >= 0:
        pairs.append((ia[i], ib[j], C[i, j]))
        di, dj = moves[back[i, j]]
        i, j = i - di, j - dj
    p = np.array(pairs[::-1])
    return np.interp(np.arange(len(A)), p[:, 0], p[:, 1]) * HOP / SR, sa, e, p[:, 2].mean()


def shapes(marks, when, speech, e):
    start, vis = np.array([m[0] for m in marks]), np.array([m[1] for m in marks])
    end = np.r_[start[1:], start[-1] + 0.3]
    seg = np.clip(np.searchsorted(start, when, "right") - 1, 0, len(marks) - 1)
    now = vis[seg]
    raw = SHAPES[now].copy()
    for v, to in GLIDE.items():
        raw[(now == v) & ((when - start[seg]) / (end[seg] - start[seg]) > 0.55)] = SHAPES[to]
    loud = np.clip(e / np.percentile(e[speech], 75), 0, 1.4)
    vowel = (now >= 1) & (now <= 11)
    raw[vowel] *= (0.5 + 0.5 * loud[vowel])[:, None]               # stressed vowels open wide, weak ones hardly
    raw[np.convolve(~speech, np.ones(9), "same") >= 9] = 0         # a real pause, not the stop inside a "t"
    g = np.exp(-0.5 * (np.arange(-9, 10) / 2.4) ** 2)              # neighbouring sounds blend
    flow = np.stack([np.convolve(np.pad(raw[:, c], 9, "edge"), g / g.sum(), "valid") for c in range(len(NAMES))], 1)
    flow = np.minimum(flow * 1.3, 1.1)                             # blending softens the shapes; bring them back up
    for s in range(len(marks)):
        at = np.flatnonzero(seg == s)
        if vis[s] in TOUCH and len(at):
            mid = (at[0] + at[-1]) // 2
            hit = np.arange(max(0, min(at[0], mid - 2)), min(len(flow), max(at[-1], mid + 2) + 1))
            flow[hit] = 0
            flow[hit, TOUCH[vis[s]]] = 1
    return flow


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    args = ap.parse_args()
    folder = ROOT / "content" / args.project
    project = json.loads((folder / "project.json").read_text(encoding="utf-8"))
    todo = []
    for v in project["videos"]:
        for s in json.loads((folder / v["file"]).read_text(encoding="utf-8"))["scenes"]:
            for line in s["lines"]:
                wav, out = folder / "voices" / f"{line['id']}.wav", folder / "voices" / f"{line['id']}.mouth.json"
                if not wav.exists():
                    print(f"{line['id']}: no voice file yet, skipped")
                    continue
                key = hashlib.sha1(wav.read_bytes()).hexdigest()[:16]
                if not out.exists() or json.loads(out.read_text())["voice"] != key:
                    todo.append((line, wav, out, key))
    if not todo:
        return print("Every line has current mouth shapes.")
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        jobs = [dict(text=l["say"], wav=str(tmp / f"{i}.wav"), out=str(tmp / f"{i}.txt")) for i, (l, *_) in enumerate(todo)]
        (tmp / "jobs.json").write_text(json.dumps(jobs), encoding="utf-8")
        subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(ROOT / "tools/voices/visemes.ps1"), "-Jobs", str(tmp / "jobs.json")], check=True)
        for i, (line, wav, out, key) in enumerate(todo):
            marks = [(float(t), int(v)) for t, v in (x.split() for x in (tmp / f"{i}.txt").read_text().splitlines())]
            a = read(wav)
            when, speech, e, miss = line_up(a, read(tmp / f"{i}.wav"))
            flow = shapes(marks, when, speech, e)
            at = np.clip(np.round((np.arange(int(np.ceil(len(a) / SR * FPS))) / FPS + 0.03) * 100).astype(int), 0, len(flow) - 1)   # lips lead the sound slightly
            out.write_text(json.dumps(dict(voice=key, shapes=NAMES, frames=[[round(float(x), 2) for x in r] for r in flow[at]]), separators=(",", ":")), encoding="utf-8")
            mouth = flow[:, :5].sum(1)
            r = [float(np.corrcoef(mouth[20:-20], np.roll(np.log(e + 1e-3), d)[20:-20])[0, 1]) for d in range(-12, 13, 3)]
            print(f"{line['id']}: {len(a) / SR:.1f}s, best offset {(int(np.argmax(r)) - 4) * 30} ms, match {max(r):.2f}" + ("  CHECK: voice and text differ" if miss > 0.62 else ""))


if __name__ == "__main__":
    main()
