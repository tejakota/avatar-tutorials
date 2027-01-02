# -*- coding: utf-8 -*-
"""
Speak a project's script in cloned voices with F5-TTS.

For every line in content/<project>/*.json this writes
content/<project>/voices/<line id>.wav in the voice of the line's speaker.
A speaker's voice is the `voice` of their cast entry in project.json, which
names a folder in voices/ holding a short reference clip (ref.wav) and the
words spoken in it (voice.json).

Lines that already have a current file are skipped, so after editing a script
only the changed lines are spoken again.

    pip install -r tools/voices/requirements.txt
    python tools/voices/generate.py                       # every project
    python tools/voices/generate.py --project hello-world
    python tools/voices/generate.py --only m07,m08 --force

A GPU makes this quick; on a CPU allow roughly half a minute per line.
Only clone a voice with the speaker's permission.
"""

import argparse
import hashlib
import json
import os
import sys

import numpy as np
import soundfile as sf

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def read_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def voice_hash(voice, say):
    """Matches voiceHash in scripts/lib.mjs."""
    return hashlib.sha1(f"{voice}|{say}".encode("utf-8")).hexdigest()[:16]


def trim_edges(wav, sr, pad=0.06, floor=0.012):
    """Cut silence before the first and after the last sound, keeping a short pad."""
    loud = np.where(np.abs(wav) > floor)[0]
    if len(loud) == 0:
        return wav
    return wav[max(0, loud[0] - int(pad * sr)): min(len(wav), loud[-1] + int(pad * sr))]


def synthesize(tts, ref_audio, ref_text, text, speed):
    kwargs = dict(ref_file=ref_audio, ref_text=ref_text.strip(), gen_text=text.strip())
    try:
        result = tts.infer(**kwargs, speed=float(speed), remove_silence=True)
    except TypeError:
        result = tts.infer(**kwargs)
    if not (isinstance(result, tuple) and len(result) >= 2):
        raise RuntimeError("Unexpected F5-TTS return value; check help(F5TTS.infer).")
    return int(result[1]), np.asarray(result[0], dtype=np.float32)


def pending_lines(project_id, only, force):
    """(line, voice id, output path, hash) for each line that needs speaking."""
    pdir = os.path.join(ROOT, "content", project_id)
    project = read_json(os.path.join(pdir, "project.json"))
    cast = {c["id"]: c for c in project["cast"]}
    vdir = os.path.join(pdir, "voices")
    manifest_path = os.path.join(vdir, "manifest.json")
    manifest = read_json(manifest_path) if os.path.exists(manifest_path) else {}
    todo = []
    for video in project["videos"]:
        for scene in read_json(os.path.join(pdir, video["file"]))["scenes"]:
            for line in scene["lines"]:
                voice = cast.get(line["speaker"], {}).get("voice")
                if not voice or not os.path.exists(os.path.join(ROOT, "voices", voice, "voice.json")):
                    continue
                if only and line["id"] not in only:
                    continue
                h = voice_hash(voice, line["say"])
                out = os.path.join(vdir, f"{line['id']}.wav")
                if force or not os.path.exists(out) or manifest.get(line["id"]) != h:
                    todo.append((line, voice, out, h))
    return todo, manifest, manifest_path


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", default="all", help="project folder name(s), comma separated, or 'all'")
    ap.add_argument("--only", default="", help="line ids, comma separated")
    ap.add_argument("--force", action="store_true", help="speak lines again even if their file is current")
    ap.add_argument("--speed", type=float, default=1.0)
    ap.add_argument("--dry-run", action="store_true", help="list the lines that would be spoken")
    args = ap.parse_args()

    content = os.path.join(ROOT, "content")
    wanted = [p.strip() for p in args.project.split(",") if p.strip()]
    projects = sorted(d for d in os.listdir(content) if os.path.isfile(os.path.join(content, d, "project.json")))
    if "all" not in wanted:
        missing = [p for p in wanted if p not in projects]
        if missing:
            sys.exit(f"No such project: {', '.join(missing)}")
        projects = wanted
    only = {s.strip() for s in args.only.split(",") if s.strip()}

    plan = {p: pending_lines(p, only, args.force) for p in projects}
    total = sum(len(t[0]) for t in plan.values())
    print(f"{total} line(s) to speak")
    if args.dry_run or total == 0:
        for p, (todo, _, _) in plan.items():
            for line, voice, _, _ in todo:
                print(f"  {p}/{line['id']} [{voice}] {line['say'][:70]}")
        return

    import torch
    import torchaudio
    from f5_tts.api import F5TTS

    def load_wav(path, *_, **__):
        """Read the reference clip without FFmpeg, which torchaudio would otherwise need on Windows."""
        data, rate = sf.read(path, dtype="float32", always_2d=True)
        return torch.from_numpy(data.T), rate

    torchaudio.load = load_wav

    print("Device:", torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU (slow)")
    tts = F5TTS(model="F5TTS_v1_Base")

    done = 0
    for p, (todo, manifest, manifest_path) in plan.items():
        if not todo:
            continue
        os.makedirs(os.path.dirname(manifest_path), exist_ok=True)
        for line, voice, out, h in todo:
            vdir = os.path.join(ROOT, "voices", voice)
            ref = read_json(os.path.join(vdir, "voice.json"))
            sr, wav = synthesize(tts, os.path.join(vdir, ref["ref"]), ref["refText"], line["say"], args.speed)
            wav = trim_edges(wav, sr)
            wav = wav / (float(np.max(np.abs(wav))) or 1.0) * 0.89
            sf.write(out, wav, sr, subtype="PCM_16")
            manifest[line["id"]] = h
            with open(manifest_path, "w", encoding="utf-8") as f:
                json.dump(dict(sorted(manifest.items())), f, indent=2)
                f.write("\n")
            done += 1
            print(f"{done:>3}/{total} {p}/{line['id']} [{voice}] {len(wav) / sr:5.2f}s  {line['say'][:60]}", flush=True)


if __name__ == "__main__":
    main()
