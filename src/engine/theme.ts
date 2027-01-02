import { loadFont } from "@remotion/fonts";
import { continueRender, delayRender, Easing, interpolate, staticFile } from "remotion";

/** Colour sets a project can choose with `"theme": { "preset": "light" }` in project.json. */
export const PRESETS = {
  light: {
    bg0: "#fbf9ff",
    bg1: "#ece4ff",
    bg2: "#d9cbff",
    ink: "#221a44",
    dim: "rgba(34,26,68,0.58)",
    accent: "#6d3df5",
    accentDeep: "#4a22c4",
    accentLight: "#9b78ff",
    ember: "#e8553d",
    onLabel: "#221a44",
    card: "rgba(255,255,255,0.78)",
    cardShadow: "rgba(84,52,170,0.20)",
    captionBg: "rgba(255,255,255,0.90)",
    captionText: "#221a44",
    captionBorder: "rgba(109,61,245,0.22)",
    dots: "122,84,235",
    dotsAlt: "255,255,255",
    cloud: "rgba(255,255,255,0.75)",
    fade: "#f4efff",
    vignette: "rgba(120,88,214,0.20)",
    floor: "rgba(109,61,245,0.16)",
    outline: "#3f2f86",
    grain: 0.05,
  },
  night: {
    bg0: "#131a44",
    bg1: "#070b1d",
    bg2: "#03040c",
    ink: "#f4efe2",
    dim: "rgba(244,239,226,0.62)",
    accent: "#f2b950",
    accentDeep: "#c9802b",
    accentLight: "#fff1c9",
    ember: "#ff7a5c",
    onLabel: "#fff6dc",
    card: "rgba(255,255,255,0.05)",
    cardShadow: "rgba(0,0,0,0.45)",
    captionBg: "rgba(5,8,24,0.74)",
    captionText: "#f4efe2",
    captionBorder: "rgba(255,255,255,0.10)",
    dots: "214,232,255",
    dotsAlt: "255,226,170",
    cloud: "rgba(150,90,255,0.20)",
    fade: "#000000",
    vignette: "rgba(0,0,0,0.55)",
    floor: "rgba(255,214,150,0.20)",
    outline: "",
    grain: 0.07,
  },
};
export type Palette = (typeof PRESETS)["light"];

/** The palette in use. `useTheme` fills it from the project before anything draws. */
export const C: Palette = { ...PRESETS.light };

/** Apply a project's theme: a preset name plus any colours it overrides. */
export const useTheme = (theme: Record<string, string | number> = {}) => {
  const preset = PRESETS[(theme.preset as keyof typeof PRESETS) ?? "light"] ?? PRESETS.light;
  const { preset: _, ...overrides } = theme;
  Object.assign(C, preset, overrides);
  return C;
};
export const DISPLAY = "Bricolage";
export const BODY = "Figtree";

const handle = delayRender("fonts");
Promise.all([
  loadFont({ family: DISPLAY, url: staticFile("fonts/bricolage-grotesque-latin-600-normal.woff2"), weight: "600" }),
  loadFont({ family: DISPLAY, url: staticFile("fonts/bricolage-grotesque-latin-800-normal.woff2"), weight: "800" }),
  loadFont({ family: BODY, url: staticFile("fonts/figtree-latin-500-normal.woff2"), weight: "500" }),
  loadFont({ family: BODY, url: staticFile("fonts/figtree-latin-700-normal.woff2"), weight: "700" }),
]).then(() => continueRender(handle));

export const outExpo = Easing.bezier(0.16, 1, 0.3, 1);
export const inOut = Easing.bezier(0.65, 0, 0.35, 1);
export const inQuart = Easing.bezier(0.5, 0, 0.75, 0);

/** 0 → 1 over `dur` frames starting at `start`. */
export const prog = (frame: number, start: number, dur: number, easing = outExpo) =>
  interpolate(frame, [start, start + Math.max(1, dur)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing });

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** "#rrggbb" → "rgba(r,g,b,a)". */
export const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
