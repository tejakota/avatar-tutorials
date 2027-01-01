// Pieces the scene types share: the dial, entrance motion, cards and icons.
import { BODY, C, DISPLAY, mix, prog } from "./theme";

/** Size of the graphics panel every scene draws into. */
export const BW = 980;
export const BH = 830;

/** Gradient lettering in the theme's accent colour. */
export const accentText = (): React.CSSProperties => ({
  backgroundImage: `linear-gradient(180deg, ${C.accentLight} 0%, ${C.accent} 50%, ${C.accentDeep} 100%)`,
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
});

/** Fade up into place, starting at frame `at`. */
export const rise = (frame: number, at: number, dist = 46, dur = 22): React.CSSProperties => {
  const p = prog(frame, at, dur);
  return { opacity: p, translate: `0px ${((1 - p) * dist).toFixed(1)}px`, filter: p < 0.98 ? `blur(${((1 - p) * 10).toFixed(1)}px)` : undefined };
};

/** Text with *starred* words picked out in the accent colour (or `color`). */
export const Rich: React.FC<{ text: string; color?: string }> = ({ text, color }) => (
  <>
    {text.split("*").map((part, i) =>
      i % 2 ? (
        <span key={i} style={color ? { color } : accentText()}>
          {part}
        </span>
      ) : (
        part
      ),
    )}
  </>
);

/**
 * A ring of labels (months, chapters, steps) with a pointer at the top;
 * `at` is the label under the pointer and may be fractional mid-turn.
 */
export const Dial: React.FC<{ size: number; labels: string[]; at: number; spin?: number; tint?: string; style?: React.CSSProperties }> = ({
  size,
  labels,
  at: rawAt,
  spin = 0,
  tint,
  style,
}) => {
  const stroke = tint ?? C.accent;
  const n = Math.max(1, labels.length);
  const step = 360 / n;
  const at = ((rawAt % n) + n) % n;
  return (
    <svg width={size} height={size} viewBox="-100 -100 200 200" style={{ overflow: "visible", ...style }}>
      <circle r={96} fill="none" stroke={stroke} strokeOpacity={0.55} strokeWidth={0.8} />
      <circle r={66} fill="none" stroke={stroke} strokeOpacity={0.35} strokeWidth={0.6} />
      <g style={{ rotate: `${-at * step}deg` }}>
        {labels.map((m, i) => {
          const d = Math.min(Math.abs(i - at), n - Math.abs(i - at));
          const on = Math.max(0, 1 - d);
          return (
            <g key={i} style={{ rotate: `${i * step}deg` }}>
              <line x1={0} y1={-96} x2={0} y2={-88} stroke={stroke} strokeOpacity={0.8} strokeWidth={0.9} transform={`rotate(${step / 2})`} />
              <text
                y={-74}
                textAnchor="middle"
                fontFamily={DISPLAY}
                fontWeight={800}
                fontSize={mix(12, 19, on)}
                fill={on > 0.5 ? C.onLabel : stroke}
                fillOpacity={mix(0.55, 1, on)}
              >
                {m}
              </text>
            </g>
          );
        })}
      </g>
      <g style={{ rotate: `${spin}deg` }}>
        <circle r={52} fill="none" stroke={stroke} strokeOpacity={0.5} strokeWidth={0.7} strokeDasharray="1.5 5" />
        <polygon
          points={Array.from({ length: 24 }, (_, i) => {
            const r = i % 2 ? 26 : 46;
            const a = (i * Math.PI) / 12;
            return `${(Math.sin(a) * r).toFixed(2)},${(-Math.cos(a) * r).toFixed(2)}`;
          }).join(" ")}
          fill="none"
          stroke={stroke}
          strokeOpacity={0.4}
          strokeWidth={0.6}
        />
      </g>
      <circle r={3.2} fill={stroke} />
      <path d="M 0 -99 L 5 -110 L -5 -110 Z" fill={C.onLabel} />
    </svg>
  );
};

/** Line icons for list items, drawn in a −32..32 box. Name one in a line's `item.icon`. */
export const ICONS: Record<string, string> = {
  flame: "M0 -30 C 14 -12 24 -2 24 12 A 24 24 0 0 1 -24 12 C -24 0 -14 -6 -10 -18 C -4 -10 0 -16 0 -30 Z",
  shield: "M0 -30 L 24 -20 V 2 C 24 18 12 26 0 32 C -12 26 -24 18 -24 2 V -20 Z",
  coin: "M-26 0 A 26 26 0 1 0 26 0 A 26 26 0 1 0 -26 0 M -9 9 C -3 15 10 14 10 6 C 10 -3 -9 1 -9 -8 C -9 -15 3 -16 9 -10 M 0 -20 V 20",
  ballot: "M-26 -4 H 26 V 28 H -26 Z M -14 -4 V -26 H 14 V -4 M -8 -15 L -2 -9 L 9 -20",
  chip: "M-18 -18 H 18 V 18 H -18 Z M -8 -8 H 8 V 8 H -8 Z M -10 -18 V -28 M 0 -18 V -28 M 10 -18 V -28 M -10 18 V 28 M 0 18 V 28 M 10 18 V 28 M -18 -10 H -28 M -18 0 H -28 M -18 10 H -28 M 18 -10 H 28 M 18 0 H 28 M 18 10 H 28",
  star: "M0 -30 L 8 -9 L 30 -9 L 12 5 L 19 27 L 0 14 L -19 27 L -12 5 L -30 -9 L -8 -9 Z",
  check: "M-26 0 A 26 26 0 1 0 26 0 A 26 26 0 1 0 -26 0 M -12 0 L -3 10 L 14 -10",
  book: "M0 -20 C -10 -28 -22 -28 -28 -24 V 22 C -22 18 -10 18 0 26 C 10 18 22 18 28 22 V -24 C 22 -28 10 -28 0 -20 Z M 0 -20 V 26",
  bulb: "M-14 8 C -24 0 -24 -22 0 -28 C 24 -22 24 0 14 8 V 16 H -14 Z M -9 24 H 9 M -6 30 H 6",
  gear: "M-9 -9 H 9 V 9 H -9 Z M 0 -28 V -16 M 0 16 V 28 M -28 0 H -16 M 16 0 H 28 M -20 -20 L -12 -12 M 12 12 L 20 20 M -20 20 L -12 12 M 12 -12 L 20 -20",
};

/** A gentle, endless bob so cards feel afloat. `seed` keeps neighbours out of step. */
export const float = (frame: number, seed = 0, amount = 5) => Math.sin(frame / 38 + seed * 1.9) * amount;

/** A rounded, softly lit card: the base of every widget on the panel. */
export const Panel: React.FC<{ color?: string; radius?: number; style?: React.CSSProperties; children?: React.ReactNode }> = ({ color, radius = 44, style, children }) => {
  const c = color ?? C.accent;
  return (
    <div
      style={{
        borderRadius: radius,
        background: `linear-gradient(135deg, ${c}1f 0%, ${c}08 55%, ${c}12 100%), ${C.card}`,
        border: `1.5px solid ${c}3d`,
        boxShadow: `0 26px 70px ${C.cardShadow}, inset 0 1.5px 0 rgba(255,255,255,0.55)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/** A pill label. `solid` fills it with the colour; otherwise it is a light tint. */
export const Chip: React.FC<{ color?: string; solid?: boolean; dot?: boolean; size?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({
  color,
  solid,
  dot,
  size = 30,
  style,
  children,
}) => {
  const c = color ?? C.accent;
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: size * 0.4,
        padding: `${size * 0.36}px ${size * 0.8}px`,
        borderRadius: 999,
        background: solid ? `linear-gradient(135deg, ${c}, ${c}cc)` : `${c}1c`,
        border: solid ? "none" : `1.5px solid ${c}40`,
        color: solid ? "#ffffff" : c,
        fontFamily: BODY,
        fontWeight: 700,
        fontSize: size,
        letterSpacing: size * 0.12,
        lineHeight: 1,
        whiteSpace: "nowrap",
        boxShadow: solid ? `0 10px 26px ${c}55` : undefined,
        ...style,
      }}
    >
      {dot ? <div style={{ width: size * 0.42, height: size * 0.42, borderRadius: 99, background: solid ? "#ffffff" : c }} /> : null}
      {children}
    </div>
  );
};

const tagSize = (s: string) => (s.length <= 4 ? 70 : s.length <= 6 ? 58 : s.length <= 8 ? 48 : s.length <= 11 ? 38 : 32);

/** A prediction, fact or step: a tag in a coloured pill (date, number, label) and a sentence. */
export const CardRow: React.FC<{ tag: string; text: string; color: string; big?: boolean; p: number; out?: number; dir?: number; bob?: number }> = ({
  tag,
  text,
  color,
  big,
  p,
  out = 0,
  dir = -1,
  bob = 0,
}) => (
  <Panel
    color={color}
    radius={46}
    style={{
      display: "grid",
      gridTemplateColumns: "300px 1fr",
      gap: 34,
      alignItems: "center",
      minHeight: big ? 240 : 178,
      padding: "22px 40px 22px 26px",
      opacity: p * (1 - out),
      translate: `${((1 - p) * 140 * dir - out * 150 * dir).toFixed(1)}px ${((1 - p) * 40 + bob).toFixed(1)}px`,
      rotate: `${((1 - p) * 3 * dir).toFixed(2)}deg`,
      scale: mix(0.9, 1, p) - out * 0.05,
      filter: p < 0.98 || out > 0.02 ? `blur(${((1 - p) * 12 + out * 10).toFixed(1)}px)` : undefined,
    }}
  >
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: big ? 150 : 118,
        borderRadius: 36,
        background: `linear-gradient(135deg, ${color} 0%, ${color}c8 100%)`,
        boxShadow: `0 14px 34px ${color}55, inset 0 2px 0 rgba(255,255,255,0.35)`,
        color: "#ffffff",
        fontFamily: DISPLAY,
        fontWeight: 800,
        fontSize: tagSize(tag) * (big ? 1.15 : 1),
        lineHeight: 1,
        letterSpacing: -0.5,
        padding: "0 14px",
        textAlign: "center",
      }}
    >
      {tag}
    </div>
    <div style={{ fontFamily: BODY, fontWeight: 500, fontSize: big ? 54 : 45, lineHeight: 1.16, color: C.ink, textWrap: "balance" }}>{text}</div>
  </Panel>
);
