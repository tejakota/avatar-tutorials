import { useCurrentFrame } from "remotion";
import { C, DISPLAY, inOut, inQuart, mix, prog } from "../engine/theme";
import type { Ctx, Line, SceneProps } from "../engine/types";
import { accentText, CardRow, Chip, float, Panel, rise } from "../engine/ui";

type CardT = [string, string];

const Cards: React.FC<{ ctx: Ctx; line: Line; until: number }> = ({ ctx, line, until }) => {
  const frame = useCurrentFrame();
  const cards = (line.cards as CardT[] | undefined) ?? [];
  if (!cards.length || frame < line.from - 12 || frame > until + 6) return null;
  const color = String(line.trackColor ?? ctx.colorOf(line.speaker));
  const dir = ctx.project.cast.find((c) => c.id === line.speaker)?.side === "right" ? 1 : -1;
  const out = prog(frame, until - 12, 14, inQuart);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 322, display: "flex", flexDirection: "column", gap: 24 }}>
      {cards.slice(0, 2).map((c, k) => (
        <CardRow
          key={k}
          tag={c[0]}
          text={c[1]}
          color={color}
          big={cards.length === 1}
          dir={dir}
          out={out}
          bob={float(frame, k + 1)}
          p={prog(frame, line.from + 40 + Math.round(k * (line.dur - 40) * 0.42), 26)}
        />
      ))}
    </div>
  );
};

/**
 * A chapter (a month, a lesson, a step). Chapters that follow one another
 * share the panel: the header card stays, its title rolls over, and the
 * progress ring and bar fill up.
 * Scene fields: `title`, `subtitle`, `number` and `of` (the ring shows "03 of 12").
 * Line fields: `track` (a label such as NEWS), `trackColor`, `cards` (up to two [tag, text] pairs).
 */
export const Chapters: React.FC<SceneProps> = ({ ctx, scenes }) => {
  const frame = useCurrentFrame();
  const idx = (i: number) => Number(scenes[i].number ?? i + 1) - 1;
  let at = idx(0);
  for (let i = 1; i < scenes.length; i++) at = mix(at, idx(i), prog(frame, scenes[i].from - 4, 34, inOut));
  const g = [...scenes].reverse().find((x) => x.from <= frame) ?? scenes[0];
  const cur = [...g.lines].reverse().find((l) => l.from - 12 <= frame) ?? g.lines[0];
  const color = String(cur.trackColor ?? ctx.colorOf(cur.speaker));
  const count = Number(scenes[0].of ?? scenes.length);
  return (
    <>
      <Panel
        color={color}
        radius={52}
        style={{ position: "absolute", left: 0, right: 0, top: 0, height: 292, overflow: "hidden", translate: `0px ${float(frame, 0, 3).toFixed(1)}px` }}
      >
        <svg width={220} height={220} viewBox="-110 -110 220 220" style={{ position: "absolute", right: 34, top: 30 }}>
          <circle r={92} fill={`${color}12`} stroke={`${color}30`} strokeWidth={14} />
          <circle
            r={92}
            fill="none"
            stroke={color}
            strokeWidth={14}
            strokeLinecap="round"
            strokeDasharray={`${(((at + 1) / count) * 578).toFixed(1)} 578`}
            transform="rotate(-90)"
          />
          <text y={22} textAnchor="middle" fontFamily={DISPLAY} fontWeight={800} fontSize={78} fill={C.ink}>
            {String(Math.round(at) + 1).padStart(2, "0")}
          </text>
          <text y={56} textAnchor="middle" fontFamily={DISPLAY} fontWeight={600} fontSize={24} fill={color}>
            of {count}
          </text>
        </svg>
        {scenes.map((s) => {
          if (frame < s.from - 2 || frame > s.to + 10) return null;
          const a = prog(frame, s.from + 6, 24);
          const z = prog(frame, s.to - 10, 16, inQuart);
          const title = String(s.title ?? "");
          return (
            <div
              key={s.index}
              style={{
                position: "absolute",
                left: 44,
                top: 92,
                width: 650,
                opacity: a * (1 - z),
                translate: `0px ${((1 - a) * 90 - z * 90).toFixed(1)}px`,
                filter: a < 0.98 || z > 0.02 ? `blur(${((1 - a) * 14 + z * 14).toFixed(1)}px)` : undefined,
              }}
            >
              <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: title.length > 12 ? 76 : 108, lineHeight: 1.02, color: C.ink, letterSpacing: -2.5 }}>{title}</div>
              {s.subtitle ? (
                <div style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 40, ...accentText(), marginTop: 4, ...rise(frame, s.from + 16, 24) }}>{String(s.subtitle)}</div>
              ) : null}
            </div>
          );
        })}
        <div style={{ position: "absolute", left: 44, top: 30, display: "flex", gap: 14, alignItems: "center" }}>
          {g.lines.map((l, i) => {
            if (!l.track) return null;
            const a = prog(frame, l.from - 12, 18);
            const end = g.lines[i + 1] ? g.lines[i + 1].from - 12 : g.to - 10;
            const z = prog(frame, end, 12, inQuart);
            if (a <= 0 || z >= 1) return null;
            return (
              <Chip
                key={l.id}
                solid
                dot
                size={26}
                color={String(l.trackColor ?? ctx.colorOf(l.speaker))}
                style={{
                  position: i ? "absolute" : "relative",
                  left: i ? 0 : undefined,
                  opacity: a * (1 - z),
                  translate: `${((1 - a) * -24 + z * 24).toFixed(1)}px 0px`,
                }}
              >
                {String(l.track)}
              </Chip>
            );
          })}
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 10, background: `${color}1f` }}>
          <div
            style={{ height: 10, width: `${(((at + 1) / count) * 100).toFixed(2)}%`, borderRadius: "0 999px 999px 0", background: `linear-gradient(90deg, ${color}99, ${color})` }}
          />
        </div>
      </Panel>
      {scenes.flatMap((s) => s.lines.map((l, i) => <Cards key={l.id} ctx={ctx} line={l} until={s.lines[i + 1] ? s.lines[i + 1].from - 6 : s.to - 4} />))}
    </>
  );
};
