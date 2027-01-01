import { Composition, Folder } from "remotion";
import { projects, SIZES } from "./engine/content";
import { Story } from "./engine/Story";

/**
 * One composition per project, video and format, named
 * `<project>-<video>-<format>`. They come from the files in content/, so a
 * new project appears here without touching this file.
 */
export const RemotionRoot: React.FC = () => (
  <>
    {projects.map((p) => (
      <Folder key={p.id} name={p.id}>
        {Object.values(p.videos).flatMap((v) =>
          v.formats.map((f) => (
            <Composition
              key={`${v.id}-${f}`}
              id={`${p.id}-${v.id}-${f}`}
              component={Story}
              durationInFrames={v.total}
              fps={v.fps}
              width={SIZES[f][0]}
              height={SIZES[f][1]}
              defaultProps={{ project: p.id, video: v.id }}
            />
          )),
        )}
      </Folder>
    ))}
  </>
);
