import { AbsoluteFill, Audio, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Board } from "./Board";
import { Captions } from "./Captions";
import { loadVideo } from "./content";
import { Finish, Sky } from "./Sky";
import { Stage } from "./Stage";
import { Studio } from "./Studio";
import { useTheme } from "./theme";
import type { Ctx } from "./types";
import { BH, BW, Chip } from "./ui";

export type StoryProps = { project: string; video: string };

/**
 * One scripted video: the set (a news studio, or an open stage), the graphics,
 * the presenters, captions and sound.
 * Everything comes from the project's files in content/; the layout follows
 * the frame it is given (wide or tall).
 */
export const Story: React.FC<StoryProps> = ({ project, video }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const tall = height > width;
  const ctx: Ctx = { ...loadVideo(project, video), tall };
  const palette = useTheme(ctx.project.theme);
  const total = ctx.video.total;
  const music = ctx.project.music;
  const level = music ? interpolate(frame, [0, 40, total - 70, total - 6], [0, music.volume, music.volume, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
  const boardScale = Math.min(1, (width - 100) / BW);
  return (
    <AbsoluteFill style={{ background: palette.fade }}>
      {ctx.project.set === "studio" ? (
        <>
          <Studio ctx={ctx} />
          <div style={{ position: "absolute", left: tall ? 44 : 52, top: tall ? 150 : 40 }}>
            <Chip solid dot size={tall ? 26 : 24}>
              {ctx.project.title.toUpperCase()}
            </Chip>
          </div>
          <div style={{ position: "absolute", left: 0, right: 0, top: tall ? height - 330 : height - 124 }}>
            <Captions ctx={ctx} />
          </div>
        </>
      ) : (
        <>
          <Sky ctx={ctx} />
          <div style={{ position: "absolute", left: (width - BW) / 2, top: tall ? 170 : 56, width: BW, height: BH, scale: boardScale, transformOrigin: "50% 0%" }}>
            <Board ctx={ctx} />
          </div>
          <Stage ctx={ctx} />
          <div style={{ position: "absolute", left: 0, right: 0, top: tall ? 1040 : height - 134 }}>
            <Captions ctx={ctx} />
          </div>
        </>
      )}
      <Finish total={total} />

      {music ? <Audio name="Music" src={staticFile(music.file)} volume={level} loop /> : null}
      {ctx.lines
        .filter((l) => l.voiceFile)
        .map((l) => (
          <Sequence key={l.id} name={`Voice ${l.id}`} from={l.from} durationInFrames={l.dur + 6} layout="none">
            <Audio src={staticFile(l.voiceFile as string)} />
          </Sequence>
        ))}
      {ctx.video.scenes
        .filter((s) => s.index > 0)
        .map((s) => (
          <Sequence key={s.index} name="Whoosh" from={Math.max(0, s.from - 8)} durationInFrames={28} layout="none">
            <Audio src={staticFile("audio/whoosh.wav")} volume={0.2} />
          </Sequence>
        ))}
      <Sequence name="Title hit" from={Math.max(0, ctx.lines[0].from - 22)} durationInFrames={20} layout="none">
        <Audio src={staticFile("audio/thud.wav")} volume={0.4} />
      </Sequence>
      {ctx.video.scenes
        .filter((s) => s.type === "chapter")
        .map((s) => (
          <Sequence key={s.index} name="Chime" from={s.from + 8} durationInFrames={42} layout="none">
            <Audio src={staticFile("audio/chime.wav")} volume={0.1} />
          </Sequence>
        ))}
    </AbsoluteFill>
  );
};
