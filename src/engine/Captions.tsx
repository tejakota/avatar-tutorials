import { useCurrentFrame } from "remotion";
import { lineAt } from "./content";
import { BODY, C, prog } from "./theme";
import type { Ctx } from "./types";

/** Break a caption into short on-screen chunks, each with its share of the line's time. */
const chunks = (text: string, max: number) => {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > max && cur) {
      out.push(cur);
      cur = w;
    } else {
      cur = next;
    }
    if (/[.?!]$/.test(w) && cur.length > max * 0.45) {
      out.push(cur);
      cur = "";
    }
  }
  if (cur) out.push(cur);
  return out;
};

/** The spoken words, a few at a time, marked with the speaker's colour. */
export const Captions: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const { tall } = ctx;
  const frame = useCurrentFrame();
  const line = lineAt(ctx, frame);
  if (!line) return null;
  const parts = chunks(line.caption, tall ? 30 : 52);
  const total = parts.reduce((a, p) => a + p.length + 6, 0);
  let t0 = line.from;
  let text = parts[parts.length - 1];
  for (const p of parts) {
    const d = ((p.length + 6) / total) * line.dur;
    if (frame < t0 + d) {
      text = p;
      break;
    }
    t0 += d;
  }
  const a = prog(frame, t0, 7);
  const color = ctx.colorOf(line.speaker);
  return (
    <div style={{ display: "flex", justifyContent: "center" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 18,
          padding: tall ? "18px 36px" : "16px 36px",
          borderRadius: 999,
          background: C.captionBg,
          boxShadow: `0 10px 34px ${C.cardShadow}`,
          border: `1px solid ${C.captionBorder}`,
          fontFamily: BODY,
          fontWeight: 700,
          fontSize: tall ? 50 : 42,
          lineHeight: 1.15,
          color: C.captionText,
          opacity: 0.4 + 0.6 * a,
          translate: `0px ${((1 - a) * 10).toFixed(1)}px`,
          whiteSpace: "nowrap",
        }}
      >
        <div style={{ width: 14, height: 14, borderRadius: 7, background: color, flexShrink: 0 }} />
        {text}
      </div>
    </div>
  );
};
