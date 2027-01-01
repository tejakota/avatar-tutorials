import { useCurrentFrame } from "remotion";
import { DISPLAY, inQuart, mix, prog } from "../engine/theme";
import type { SceneProps } from "../engine/types";
import { accentText, BW, Chip, Dial, float, Panel } from "../engine/ui";

/**
 * Closing messages, one at a time.
 * Scene fields: `dial` (true to show the ring behind).
 * Line fields: `headline`, `sub`. A line without a headline keeps the previous one on screen.
 */
export const Outro: React.FC<SceneProps> = ({ ctx, scenes }) => {
  const frame = useCurrentFrame();
  const lines = scenes[0].lines.filter((l) => l.headline);
  return (
    <>
      {scenes[0].dial ? (
        <Dial size={640} labels={ctx.project.dial?.labels ?? []} at={frame / 90} spin={-frame / 3} style={{ position: "absolute", left: (BW - 640) / 2, top: 70, opacity: 0.32 }} />
      ) : null}
      {lines.map((l, i) => {
        const a = prog(frame, l.from - 4, 22);
        const z = i < lines.length - 1 ? prog(frame, lines[i + 1].from - 14, 12, inQuart) : 0;
        if (a <= 0 || z >= 1) return null;
        return (
          <Panel
            key={l.id}
            radius={64}
            style={{
              position: "absolute",
              left: 20,
              right: 20,
              top: 190,
              padding: "64px 44px 58px",
              textAlign: "center",
              opacity: a * (1 - z),
              scale: mix(0.9, 1, a) + z * 0.06,
              translate: `0px ${float(frame, 2, 5).toFixed(1)}px`,
              filter: `blur(${((1 - a) * 14 + z * 14).toFixed(1)}px)`,
            }}
          >
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 104, lineHeight: 1.05, textWrap: "balance", ...accentText() }}>{String(l.headline)}</div>
            {l.sub ? (
              <div style={{ marginTop: 34, display: "flex", justifyContent: "center" }}>
                <Chip solid size={38} style={{ letterSpacing: 1 }}>
                  {String(l.sub)}
                </Chip>
              </div>
            ) : null}
          </Panel>
        );
      })}
    </>
  );
};
