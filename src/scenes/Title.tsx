import { useCurrentFrame } from "remotion";
import { C, DISPLAY, inOut, mix, prog } from "../engine/theme";
import type { SceneProps } from "../engine/types";
import { accentText, BW, Chip, Dial, Panel, rise } from "../engine/ui";

/**
 * Opening title.
 * Scene fields: `heading` (large), `kicker` (spaced capitals under it), `dial` (true to show the ring).
 * Line fields: `tagline`, which appears as that line is spoken.
 */
export const Title: React.FC<SceneProps> = ({ ctx, scenes, from }) => {
  const frame = useCurrentFrame();
  const scene = scenes[0];
  const first = scene.lines[0];
  const heading = String(scene.heading ?? ctx.project.title);
  const t = prog(frame, first.from - 26, 44);
  const size = heading.length <= 4 ? 330 : heading.length <= 8 ? 220 : heading.length <= 14 ? 150 : 110;
  return (
    <>
      {scene.dial ? (
        <Dial
          size={700}
          labels={ctx.project.dial?.labels ?? []}
          at={frame / 90}
          spin={-frame / 3}
          style={{ position: "absolute", left: (BW - 700) / 2, top: 40, opacity: 0.42 * prog(frame, from + 6, 50, inOut) }}
        />
      ) : null}
      <div
        style={{
          position: "absolute",
          left: -100,
          right: -100,
          top: 190 + (330 - size) / 2,
          textAlign: "center",
          fontFamily: DISPLAY,
          fontWeight: 800,
          fontSize: size,
          lineHeight: 1,
          letterSpacing: mix(40, -6, t),
          opacity: t,
          scale: mix(1.35, 1, t),
          filter: t < 0.98 ? `blur(${((1 - t) * 26).toFixed(1)}px)` : undefined,
          ...accentText(),
        }}
      >
        {heading}
      </div>
      {scene.kicker ? (
        <div style={{ position: "absolute", left: 0, right: 0, top: 536, display: "flex", justifyContent: "center", ...rise(frame, first.from + 22) }}>
          <Chip color={C.ink} size={40}>
            {String(scene.kicker)}
          </Chip>
        </div>
      ) : null}
      {scene.lines
        .filter((l) => l.tagline)
        .map((l) => (
          <div key={l.id} style={{ position: "absolute", left: 0, right: 0, top: 650, display: "flex", justifyContent: "center", ...rise(frame, l.from + 8) }}>
            <Panel
              color={ctx.colorOf(l.speaker)}
              radius={999}
              style={{
                padding: "22px 48px",
                fontFamily: DISPLAY,
                fontWeight: 600,
                fontSize: 50,
                color: ctx.colorOf(l.speaker),
                textAlign: "center",
                maxWidth: 940,
                textWrap: "balance",
              }}
            >
              {String(l.tagline)}
            </Panel>
          </div>
        ))}
    </>
  );
};
