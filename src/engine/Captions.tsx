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
  // Words spoken before the caption's text begins (a chapter name, say) are left to the voice.
  const lead = Math.max(0, 1 - line.caption.split(/\s+/).length / line.say.split(/\s+/).length);
  const start = line.from + (lead > 0.08 ? Math.round(lead * line.dur) : 0);
  if (frame < start) return null;
  const span = line.end - start;
  let t0 = start;
  let text = parts[parts.length - 1];
  for (const p of parts) {
    const d = ((p.length + 6) / total) * span;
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
