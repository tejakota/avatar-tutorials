import { useCurrentFrame } from "remotion";
import { BODY, C, DISPLAY } from "../engine/theme";
import type { SceneProps } from "../engine/types";
import { float, Panel, Rich, rise } from "../engine/ui";

/**
 * A heading and a stack of points that build up, one per line.
 * Scene fields: `heading` (use *stars* to highlight a word), `accent` (a colour).
 * Line fields: `card` [tag, text]. Lines without one add nothing to the stack.
 * Also used for scene types the engine does not know: each caption becomes a point.
 */
export const Points: React.FC<SceneProps> = ({ ctx, scenes }) => {
  const frame = useCurrentFrame();
  const scene = scenes[0];
  const lines = scene.lines;
  const known = scene.type === "points";
  const cards = lines
    .map((l, i) => ({ l, card: (l.card as [string, string] | undefined) ?? (known ? null : ([String(i + 1), l.caption] as [string, string])) }))
    .filter((x) => x.card);
  const accent = String(scene.accent ?? C.ember);
  const small = cards.length > 3;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 10,
          fontFamily: DISPLAY,
          fontWeight: 800,
          fontSize: 88,
          lineHeight: 1.04,
          color: C.ink,
          textWrap: "balance",
          ...rise(frame, lines[0].from - 4),
        }}
      >
        <Rich text={String(scene.heading ?? "")} color={accent} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 262, display: "flex", flexDirection: "column", gap: small ? 14 : 22 }}>
        {cards.map(({ l, card }, i) => {
          const r = rise(frame, l.from - 2, 60, 24);
          return (
            <Panel
              key={l.id}
              color={accent}
              radius={46}
              style={{
                display: "grid",
                gridTemplateColumns: "118px 1fr",
                gap: 30,
                alignItems: "center",
                minHeight: small ? 118 : 156,
                padding: "16px 36px 16px 22px",
                ...r,
                translate: `0px ${(parseFloat(String(r.translate).split(" ")[1]) + float(frame, i, 4)).toFixed(1)}px`,
              }}
            >
              <div
                style={{
                  width: small ? 88 : 112,
                  height: small ? 88 : 112,
                  borderRadius: 999,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: `linear-gradient(135deg, ${accent}, ${accent}c8)`,
                  boxShadow: `0 12px 30px ${accent}55, inset 0 2px 0 rgba(255,255,255,0.35)`,
                  color: "#ffffff",
                  fontFamily: DISPLAY,
                  fontWeight: 800,
                  fontSize: card![0].length > 2 ? 34 : small ? 52 : 66,
                  lineHeight: 1,
                }}
              >
                {card![0]}
              </div>
              <div style={{ fontFamily: BODY, fontWeight: 500, fontSize: small ? 42 : 50, lineHeight: 1.15, color: C.ink, textWrap: "balance" }}>{card![1]}</div>
            </Panel>
          );
        })}
      </div>
    </>
  );
};
