import type { SceneProps } from "../engine/types";
import { Chapters } from "./Chapters";
import { List } from "./List";
import { Outro } from "./Outro";
import { Points } from "./Points";
import { Title } from "./Title";

/**
 * Scene types a script can use, by the `type` it writes.
 *
 * To add one: write a component that takes `SceneProps` (see Points.tsx for a
 * short example), draw into the 980 × 830 panel, time everything from the
 * lines' `from` and `end` frames, and register it here. A type that is not
 * registered falls back to `points`.
 */
export const SCENES: Record<string, React.FC<SceneProps>> = {
  title: Title,
  list: List,
  chapter: Chapters,
  points: Points,
  outro: Outro,
};

export const sceneFor = (type: string) => SCENES[type] ?? Points;
