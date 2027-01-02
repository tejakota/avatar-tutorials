import { useCurrentFrame } from "remotion";
import { BODY, C, DISPLAY, inOut, inQuart, mix, prog } from "../engine/theme";
import type { SceneProps } from "../engine/types";
import { accentText, float, ICONS, Panel, Rich, rise } from "../engine/ui";

type Item = { name: string; text?: string; color?: string; icon?: string };

/**
 * A row of named items, each lit and explained as its line is spoken.
 * Scene fields: `heading` (use *stars* to highlight a word).
 * Line fields: `item` { name, text, color, icon } for the lines that introduce one;
 * `banner` for a closing line that replaces the detail with one large phrase.
 */
export const List: React.FC<SceneProps> = ({ ctx, scenes }) => {
  const frame = useCurrentFrame();
  const lines = scenes[0].lines;
  const named = lines.filter((l) => l.item);
  const width = Math.min(150, Math.floor(900 / Math.max(1, named.length)) - 26);
  void inOut;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 20,
          textAlign: "center",
          fontFamily: DISPLAY,
          fontWeight: 800,
          fontSize: 74,
          whiteSpace: "nowrap",
          color: C.ink,
          ...rise(frame, lines[0].from - 6),
        }}
      >
        <Rich text={String(scenes[0].heading ?? "")} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 170, display: "flex", justifyContent: "center", gap: 26 }}>
        {named.map((l, i) => {
          const item = l.item as Item;
          const color = item.color ?? ctx.colorOf(l.speaker);
          const lit = prog(frame, l.from - 4, 18);
          const active = lit * (1 - prog(frame, l.end + 2, 16, inOut));
          const show = prog(frame, lines[0].from + 12 + i * 5, 22);
          return (
            <Panel
              key={l.id}
              color={color}
              radius={width * 0.3}
              style={{
                width,
                height: width,
                opacity: show,
                scale: mix(0.6, 1, show) + active * 0.14,
                translate: `0px ${(-active * 12 + float(frame, i, 4)).toFixed(1)}px`,
                background: active > 0.5 ? `linear-gradient(135deg, ${color}, ${color}cc)` : undefined,
                boxShadow: `0 18px 44px ${color}${active > 0.5 ? "66" : "22"}`,
              }}
            >
              <svg width={width} height={width} viewBox="-50 -50 100 100" style={{ overflow: "visible" }}>
                <path
                  d={ICONS[item.icon ?? "star"] ?? ICONS.star}
                  fill="none"
                  stroke={active > 0.5 ? "#ffffff" : color}
                  strokeOpacity={mix(0.45, 1, lit)}
                  strokeWidth={3.4}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  transform="scale(0.72)"
                />
              </svg>
            </Panel>
          );
        })}
      </div>
      {named.map((l) => {
        const item = l.item as Item;
        const color = item.color ?? ctx.colorOf(l.speaker);
        const a = prog(frame, l.from - 2, 20);
        const z = prog(frame, l.end + 2, 12, inQuart);
        if (a <= 0 || z >= 1) return null;
        return (
          <Panel
            key={l.id}
            color={color}
            radius={56}
            style={{
              position: "absolute",
              left: 30,
              right: 30,
              top: 372,
              padding: "44px 40px 50px",
              textAlign: "center",
              opacity: a * (1 - z),
              translate: `0px ${((1 - a) * 60 - z * 40 + float(frame, 7, 4)).toFixed(1)}px`,
              scale: mix(0.92, 1, a),
              filter: `blur(${((1 - a) * 12 + z * 12).toFixed(1)}px)`,
            }}
          >
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: item.name.length > 9 ? 110 : 150, lineHeight: 1, color }}>{item.name}</div>
            {item.text ? (
              <div style={{ fontFamily: BODY, fontWeight: 500, fontSize: 46, lineHeight: 1.22, color: C.ink, margin: "26px auto 0", width: 800, textWrap: "balance" }}>
                {item.text}
              </div>
            ) : null}
          </Panel>
        );
      })}
      {lines
        .filter((l) => l.banner)
        .map((l) => (
          <div
            key={l.id}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 440,
              textAlign: "center",
              fontFamily: DISPLAY,
              fontWeight: 800,
              fontSize: 120,
              textWrap: "balance",
              ...accentText(),
              ...rise(frame, l.from - 2),
            }}
          >
            {String(l.banner)}
          </div>
        ))}
    </>
  );
};
