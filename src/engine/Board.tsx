import { useCurrentFrame } from "remotion";
import { sceneFor } from "../scenes";
import { inQuart, mix, prog } from "./theme";
import type { Ctx } from "./types";
import { BH, BW } from "./ui";

/** Fades, scales and un-blurs a block of scenes in and out at its boundaries. */
const Shell: React.FC<{ from: number; to: number; last: boolean; children: React.ReactNode }> = ({ from, to, last, children }) => {
  const frame = useCurrentFrame();
  if (frame < from - 2 || frame > to + 8) return null;
  const a = prog(frame, from + 2, 24);
  const b = last ? 0 : prog(frame, to - 12, 18, inQuart);
  const blur = (1 - a) * 18 + b * 18;
  return (
    <div style={{ position: "absolute", inset: 0, opacity: a * (1 - b), scale: mix(0.93, 1, a) + b * 0.07, filter: blur > 0.4 ? `blur(${blur.toFixed(1)}px)` : undefined }}>
      {children}
    </div>
  );
};

/** The graphics panel: one block of scenes at a time, each dissolving into the next. */
export const Board: React.FC<{ ctx: Ctx }> = ({ ctx }) => (
  <div style={{ position: "relative", width: BW, height: BH }}>
    {ctx.video.blocks.map((b, i) => {
      const Scene = sceneFor(b.type);
      return (
        <Shell key={i} from={b.from} to={b.to} last={i === ctx.video.blocks.length - 1}>
          <Scene ctx={ctx} scenes={b.scenes.map((s) => ctx.video.scenes[s])} from={b.from} to={b.to} />
        </Shell>
      );
    })}
  </div>
);
