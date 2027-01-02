# avatar-tutorials

Scripted videos presented by 3D avatars. You write a script as JSON; the
project lays out the scenes, moves the presenters, lip-syncs them to the
voices, adds captions and sound, and renders an MP4 in 16:9, 9:16 or both.
GitHub Actions does the rendering, so no local setup is needed to get a video.

Nothing in the code is tied to one subject. `content/predictions-2027` is a
full example (a five-minute video and a one-minute Short); `content/hello-world`
is the smallest one.

## Get a video from GitHub

1. Open the **Actions** tab and choose **Render videos**.
2. Press **Run workflow**. Leave the fields at `all`, or name a project, a video and a format.
3. When the run finishes, download the MP4s from the **Artifacts** list at the bottom of the run page. Each video is its own artifact, named `<project>-<video>-<format>`.

A push to `main` or `tk-branch` that touches the content, avatars, voices or code starts the same run.

How the run works:

| Job | What it does |
| --- | --- |
| Plan | Lists the chosen videos and splits each into parts of 900 frames |
| Clone voices | Only if a line is new or changed: speaks it with F5-TTS and saves the file to the repository |
| Render parts | One machine per part, side by side |
| Finish | Joins the parts, adds the sound, uploads the MP4 |

## Make your own video

Copy `content/hello-world` to `content/<your-project>` and edit two files.

**`project.json`** names the cast and the videos:

```json
{
  "title": "Hello world",
  "cast": [{ "id": "host", "avatar": "plaid", "voice": "kt", "side": "left", "color": "#6d3df5" }],
  "videos": [{ "id": "intro", "file": "intro.json", "formats": ["16x9", "9x16"] }]
}
```

- `avatar` is a folder in `avatars/`, `voice` a folder in `voices/`.
- One or two cast members; `side` is `left` or `right`. `color` tints that speaker's captions and cards.
- `formats`: `16x9`, `9x16`, `1x1`, `4x5`. Add `"pace": "fast"` to a video for shorter pauses (Shorts).
- Optional: `"theme": { "preset": "light" }` (or `"night"`, plus any colour from `src/engine/theme.ts`), `"set": "studio"` for the news-desk set (leave it out for presenters standing beside the board), `"music": { "file": "audio/bed.mp3", "volume": 0.13 }` or `"music": null`.

**The video file** is a list of scenes, each with the lines spoken during it:

```json
{
  "scenes": [
    {
      "type": "points",
      "heading": "Three steps to *your own* video",
      "lines": [
        { "id": "h02", "speaker": "host", "say": "First, copy this folder and write your script.", "card": ["1", "Copy the folder, write the script"] }
      ]
    }
  ]
}
```

Every line needs a unique `id`, a `speaker` from the cast and the words to `say`.
Add `caption` when the on-screen text should differ from the spoken text
("twenty twenty-seven" spoken, "2027" shown). Add `gesture` to choose the
opening gesture: `present`, `point`, `count`, `think`, `nod`, `wave`, `cheer`,
a clip name from the model, or `none`.

### Scene types

| `type` | Shows | Scene fields | Line fields |
| --- | --- | --- | --- |
| `title` | A large heading with a label under it | `heading`, `kicker` | `tagline` |
| `list` | A row of icon tiles, each explained in turn | `heading` | `item` `{ name, text, color, icon }`, `banner` |
| `chapter` | A header card with progress, and up to two cards per line. Chapters in a row share the header | `title`, `subtitle`, `number`, `of` | `track`, `trackColor`, `cards` `[[tag, text], ...]` |
| `points` | A heading and points that stack up | `heading`, `accent` | `card` `[tag, text]` |
| `outro` | Closing messages, one at a time | | `headline`, `sub` |

`*Stars*` in a heading highlight those words. Icons: `flame`, `shield`, `coin`,
`ballot`, `chip`, `star`, `check`, `book`, `bulb`, `gear`.

To add a scene type, write a component in `src/scenes/` and register it in
`src/scenes/index.ts`; `Points.tsx` is a short one to copy.

## Voices

`tools/voices/generate.py` speaks every line in the voice of its speaker with
[F5-TTS](https://github.com/SWivid/F5-TTS) and saves
`content/<project>/voices/<line id>.wav`. A voice is a folder in `voices/`
with a clean 10 to 15 second clip (`ref.wav`) and the exact words in it
(`voice.json`).

```bash
pip install -r tools/voices/requirements.txt
python tools/voices/generate.py --project hello-world
```

On a machine without an NVIDIA GPU, install the CPU builds first:
`pip install torch torchaudio torchcodec --index-url https://download.pytorch.org/whl/cpu`.

Voice files are saved in the repository and reused. A line is spoken again
only when its words or its speaker's voice change (`voices/manifest.json` in
each project records what every file was made from). The GitHub run clones
any missing or changed lines on a CPU (about half a minute a line) and commits
them to the branch, so the next run skips the step. A line without a voice
file still renders, with a generic mouth movement and an estimated length.

Only clone a voice with the speaker's permission. This repository is public,
so the reference clips and spoken lines in it are public too.

## Avatars

Each folder in `avatars/` holds a rigged `avatar.glb` and an `avatar.json`
that names its clips (idle loop, talk loop, gestures) and face controls
(mouth shapes, blink, brows, eye bones). To add a presenter, drop in a GLB,
copy an existing `avatar.json` and change the names to match the model.

## Work on it locally

```bash
npm ci
npm run dev                                   # Remotion Studio, live preview
npm run list                                  # what can be rendered, and which lines lack a voice
npm run render                                # every video, to out/
npm run render predictions-2027-short-9x16    # one video
```

Rendering needs Node 20.19 or newer. On a machine without a GPU it uses
software WebGL, at roughly two to four frames a second.

## Layout

```
avatars/    presenter models and their settings
voices/     reference clips for voice cloning
content/    one folder per project: project.json, video scripts, voices/
src/engine  timeline, stage and camera, backdrop, captions, theme
src/scenes  the scene types
src/avatars the presenter component
scripts/    prepare (content → what the code reads), plan, render
tools/      voice cloning
public/     fonts, music, sound effects
```

Built on [Remotion](https://www.remotion.dev), which is free for individuals
and small teams and needs a licence for larger companies.

## The studio set

With `"set": "studio"` in `project.json` the presenters sit behind a news desk, and every scene plays on the display on the wall behind them. The camera is directed for you (`src/engine/camera.ts`): a wide shot opens each scene, a close-up goes to whoever starts a chapter, then the shot moves to the display with the speaker in the foreground, and it drifts slowly throughout. The presenters look at the camera, and the one who is listening turns to the one who is speaking.

Captions show what is being said. When a line's `caption` is shorter than its `say`, the caption appears once the extra spoken words are over, so you can say a month or a name aloud without printing it.
