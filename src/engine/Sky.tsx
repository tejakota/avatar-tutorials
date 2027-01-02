import { useMemo } from "react";
import { AbsoluteFill, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { lineAt } from "./content";
import { focusAt } from "./direction";
import { C, inOut, prog, rgba } from "./theme";
import type { Ctx } from "./types";

const dots = (seed: string, n: number, w: number, h: number, size: number, color: string, altColor: string) =>
  Array.from({ length: n }, (_, i) => {
    const x = Math.round(random(`${seed}x${i}`) * w);
    const y = Math.round(random(`${seed}y${i}`) * h);
    const a = 0.35 + random(`${seed}a${i}`) * 0.65;
    const alt = random(`${seed}c${i}`) > 0.7;
    return `${x}px ${y}px 0 ${size}px rgba(${alt ? altColor : color},${a.toFixed(2)})`;
  }).join(",");

/** The backdrop: a soft gradient, drifting specks in three depths, two colour clouds, and a streak at scene changes. */
/** One soft ribbon across the frame; its crests travel sideways over time. */
const wave = (w: number, base: number, amp: number, len: number, phase: number, h: number) => {
  let d = `M 0 ${h} L 0 ${base.toFixed(1)}`;
  for (let x = 0; x <= w; x += w / 24) d += ` L ${x.toFixed(1)} ${(base + Math.sin(x / len + phase) * amp + Math.sin(x / (len * 0.43) + phase * 1.7) * amp * 0.35).toFixed(1)}`;
  return `${d} L ${w} ${h} Z`;
};

export const Sky: React.FC<{ ctx: Ctx; size?: [number, number] }> = ({ ctx, size }) => {
  const total = ctx.video.total;
  const frame = useCurrentFrame();
  const video = useVideoConfig();
  const [width, height] = size ?? [video.width, video.height];
  const layers = useMemo(
    () => [
      { s: dots("far", 220, width * 1.3, height * 1.3, 0.6, C.dots, C.dotsAlt), v: 0.05 },
      { s: dots("mid", 110, width * 1.3, height * 1.3, 1.3, C.dots, C.dotsAlt), v: 0.12 },
      { s: dots("near", 34, width * 1.3, height * 1.3, 2.6, C.dots, C.dotsAlt), v: 0.26 },
    ],
    [width, height, C.dots, C.dotsAlt],
  );
  const focus = focusAt(ctx, frame);
  const line = lineAt(ctx, frame) ?? ctx.lines.find((l) => l.from > frame) ?? ctx.lines[ctx.lines.length - 1];
  const glow = ctx.colorOf(line.speaker);
  // Scene changes: the stars streak sideways for a moment.
  let warp = 0;
  for (const g of ctx.video.scenes) {
    if (g.index === 0) continue;
    const t = prog(frame, g.from - 6, 14, inOut) * (1 - prog(frame, g.from + 8, 20, inOut));
    warp = Math.max(warp, t);
  }
  const intro = prog(frame, 0, 60, inOut);
  const fade = 1 - prog(frame, total - 28, 26, inOut);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(130% 100% at 50% 12%, ${C.bg0} 0%, ${C.bg1} 55%, ${C.bg2} 100%)`, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          width: width * 0.9,
          height: width * 0.9,
          left: width * (0.5 + focus * 0.16) - width * 0.45,
          top: height * 0.42 - width * 0.45,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${rgba(glow, 0.27)} 0%, rgba(255,255,255,0) 62%)`,
          opacity: 0.55 + 0.45 * intro,
        }}
      />
      <div
        style={{
          position: "absolute",
          width: width * 0.7,
          height: width * 0.7,
          left: width * (0.5 - focus * 0.3) - width * 0.35 + Math.sin(frame / 140) * 40,
          top: height * 0.1 - width * 0.35,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${C.cloud} 0%, rgba(255,255,255,0) 60%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          width: width * 0.42,
          height: width * 0.42,
          left: width * 0.04 + Math.sin(frame / 170) * 50,
          top: height * 0.5 + Math.cos(frame / 130) * 40,
          background: `linear-gradient(135deg, ${rgba(glow, 0.16)}, ${C.cloud})`,
          borderRadius: `${50 + 12 * Math.sin(frame / 61)}% ${50 - 12 * Math.sin(frame / 61)}% ${46 + 10 * Math.cos(frame / 47)}% ${54 - 10 * Math.cos(frame / 47)}% / ${52 + 9 * Math.cos(frame / 71)}% ${44 + 9 * Math.sin(frame / 53)}% ${56 - 9 * Math.sin(frame / 53)}% ${48 - 9 * Math.cos(frame / 71)}%`,
          rotate: `${frame / 9}deg`,
          filter: "blur(30px)",
          opacity: 0.8,
        }}
      />
      <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
        <path d={wave(width, height * 0.8, height * 0.03, width / 5.2, frame / 58, height)} fill={rgba(glow, 0.1)} />
        <path d={wave(width, height * 0.87, height * 0.026, width / 3.9, -frame / 44 + 2, height)} fill={rgba(glow, 0.12)} />
        <path d={wave(width, height * 0.935, height * 0.02, width / 6.3, frame / 37 + 4, height)} fill={C.cloud} />
      </svg>
      {layers.map((l, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: -width * 0.15,
            top: -height * 0.15,
            width: 1,
            height: 1,
            borderRadius: "50%",
            boxShadow: l.s,
            opacity: (0.75 + 0.25 * Math.sin(frame / (19 + i * 7) + i)) * intro,
            translate: `${(-frame * l.v - focus * 40 * (i + 1)) % (width * 0.15)}px ${Math.sin(frame / 200 + i) * 6}px`,
            scale: `${1 + warp * (0.5 + i * 0.9)} 1`,
            transformOrigin: `${width * 0.65}px ${height * 0.65}px`,
            filter: warp > 0.02 ? `blur(${(warp * (1 + i) * 1.6).toFixed(1)}px)` : undefined,
          }}
        />
      ))}
      <AbsoluteFill
        style={{
          background: `linear-gradient(105deg, rgba(0,0,0,0) 38%, rgba(255,255,255,${(0.35 * warp).toFixed(3)}) 50%, rgba(0,0,0,0) 62%)`,
          translate: `${(warp - 0.5) * width * 0.6}px 0px`,
        }}
      />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 60% 26% at 50% 104%, ${C.floor} 0%, rgba(255,255,255,0) 70%)` }} />
      <AbsoluteFill style={{ background: C.fade, opacity: 1 - fade }} />
    </AbsoluteFill>
  );
};

/** Film grain and vignette over the finished frame. */
export const Finish: React.FC<{ total: number }> = ({ total }) => {
  const frame = useCurrentFrame();
  const fadeIn = 1 - prog(frame, 0, 26, inOut);
  const fadeOut = prog(frame, total - 26, 24, inOut);
  return (
    <>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 80% 80% at 50% 46%, rgba(255,255,255,0) 58%, ${C.vignette} 100%)`, pointerEvents: "none" }} />
      <AbsoluteFill
        style={{
          backgroundImage: `url(${staticFile("fx/grain.png")})`,
          backgroundPosition: `${Math.floor(random(`gx${frame}`) * 512)}px ${Math.floor(random(`gy${frame}`) * 512)}px`,
          opacity: C.grain,
          mixBlendMode: "overlay",
          pointerEvents: "none",
        }}
      />
      <AbsoluteFill style={{ background: C.fade, opacity: Math.max(fadeIn, fadeOut), pointerEvents: "none" }} />
    </>
  );
};
