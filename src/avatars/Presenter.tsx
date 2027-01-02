import { useEffect, useMemo, useState } from "react";
import { continueRender, delayRender, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { AvatarDef } from "../engine/types";
import { type Seat, sit } from "./seat";

/** One stretch of the performance: play `clip` (a clip name in the model) from frame `from`. */
export type Beat = { clip: string; from: number; fade?: number };

/**
 * A presenter from the avatar library. The model's clips and face controls
 * are named in its avatar.json, so any rigged GLB with a talk loop, an idle
 * loop and mouth morphs can stand in.
 */
export type PresenterProps = {
  avatar: AvatarDef;
  clip?: string;
  beats?: Beat[];
  /** `true` for generic speech, or 0..1 for how far the mouth is open on this frame. */
  talking?: boolean | number;
  /** Weights of the model's mouth shapes for the sound being made; used instead of `talking`. */
  mouthShapes?: Record<string, number> | null;
  /** Colours multiplied into the model's materials, by material name. */
  colors?: Record<string, string>;
  /** Sit down. The hands rest on the legs except while a gesture or talk clip plays. */
  seat?: Omit<Seat, "rest">;
  /** Eye direction, each −1..1: x toward the character's left, y up. */
  look?: [number, number];
  brows?: number;
  /** Radians the head is tipped back from the clip's pose; a little keeps the face up toward the camera. */
  headLift?: number;
  autoBlink?: boolean;
  position?: [number, number, number];
  rotationY?: number;
  /** World height the presenter is scaled to. */
  height?: number;
  /** Colour of the line drawn around the figure; leave out for none. */
  outline?: string;
  /** Thickness of that line, in the model's own units. */
  outlineWidth?: number;
  /** Seconds to offset the looping clips, so two presenters do not move in step. */
  phase?: number;
};

const cache = new Map<string, Promise<GLTF>>();
const load = (path: string) => {
  const url = staticFile(path);
  let p = cache.get(url);
  if (!p) {
    p = new GLTFLoader().loadAsync(url);
    cache.set(url, p);
  }
  return p;
};

type Rig = {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  durations: Map<string, number>;
  faces: THREE.Mesh[];
  browMeshes: THREE.Mesh[];
  eyes: { bone: THREE.Object3D; rest: THREE.Quaternion }[];
  head: THREE.Object3D | null;
  bones: Map<string, THREE.Object3D>;
};

const build = (gltf: GLTF, def: AvatarDef, outline: string | undefined, outlineWidth: number, colors: Record<string, string> = {}): Rig => {
  const root = cloneSkinned(gltf.scene);
  const faces: THREE.Mesh[] = [];
  const browMeshes: THREE.Mesh[] = [];
  const eyes: Rig["eyes"] = [];
  let head: THREE.Object3D | null = null;
  const bones = new Map<string, THREE.Object3D>();
  // three.js strips these characters from node names when it loads a model.
  const clean = (n: string) => n.replace(/[[\].:/]/g, "");
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh || (o as THREE.Mesh).isMesh) {
      m.frustumCulled = false;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (colors[mat.name]) {
        m.material = mat.clone();
        (m.material as THREE.MeshStandardMaterial).color.set(colors[mat.name]);
      }
      const dict = m.morphTargetDictionary;
      if (dict && def.face.mouth.open in dict) faces.push(m);
      if (dict && def.face.browUp in dict) browMeshes.push(m);
    }
    if (def.face.eyes.some((n) => clean(n) === o.name)) {
      eyes.push({ bone: o, rest: o.quaternion.clone() });
    }
    if (/^mixamorig/.test(o.name)) bones.set(o.name.replace(/^mixamorig\d*/, ""), o);
    if (def.face.head && clean(def.face.head) === o.name) head = o;
  });
  if (outline) {
    // A silhouette line: each surface again, pushed out along its normals, in
    // one flat colour, drawn first and without depth. The figure then paints
    // over all of it except the rim that sticks out past its edge.
    const skins: THREE.SkinnedMesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      const mat = m.material as THREE.Material | undefined;
      if (m.isSkinnedMesh && mat && !mat.transparent) skins.push(m);
    });
    for (const m of skins) {
      const ink = new THREE.MeshBasicMaterial({ color: outline, side: THREE.DoubleSide, depthWrite: false, depthTest: false });
      ink.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>\n transformed += normalize(objectNormal) * ${outlineWidth.toFixed(5)};`,
        );
      };
      const hull = new THREE.SkinnedMesh(m.geometry, ink);
      hull.bind(m.skeleton, m.bindMatrix);
      hull.frustumCulled = false;
      hull.renderOrder = -1;
      if (m.morphTargetInfluences) {
        hull.morphTargetInfluences = m.morphTargetInfluences;
        hull.morphTargetDictionary = m.morphTargetDictionary;
      }
      m.parent?.add(hull);
    }
  }
  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map<string, THREE.AnimationAction>();
  const durations = new Map<string, number>();
  for (const c of gltf.animations) {
    // The face is set per frame from the voice; keep the clips to the body.
    const body = c.clone();
    body.tracks = body.tracks.filter((t) => !t.name.endsWith(".morphTargetInfluences") && !/Eye[.]?[LR]\./.test(t.name));
    const a = mixer.clipAction(body);
    a.setLoop(THREE.LoopRepeat, Infinity);
    actions.set(c.name, a);
    durations.set(c.name, c.duration);
  }
  return { root, mixer, actions, durations, faces, browMeshes, eyes, head, bones };
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const setMorph = (target: THREE.Mesh | THREE.Mesh[], name: string, v: number) => {
  for (const m of Array.isArray(target) ? target : [target]) {
    const i = m.morphTargetDictionary?.[name];
    if (m.morphTargetInfluences && i !== undefined) m.morphTargetInfluences[i] = v;
  }
};

export const Presenter: React.FC<PresenterProps> = ({
  avatar,
  clip,
  beats,
  talking = false,
  mouthShapes = null,
  seat,
  colors,
  look = [0, 0],
  brows = 0,
  headLift = 0,
  autoBlink = true,
  position = [0, 0, 0],
  rotationY = 0,
  height = 1.47,
  phase = 0,
  outline,
  outlineWidth = 0.007,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [gltf, setGltf] = useState<GLTF | null>(null);
  const [handle] = useState(() => delayRender(`Loading avatar ${avatar.id}`));

  useEffect(() => {
    let live = true;
    load(avatar.url).then((g) => {
      if (live) {
        setGltf(g);
        continueRender(handle);
      }
    });
    return () => {
      live = false;
    };
  }, [handle, avatar.url]);

  const rig = useMemo(() => (gltf ? build(gltf, avatar, outline, outlineWidth, colors) : null), [gltf, avatar, outline, outlineWidth, colors]);

  if (rig) {
    const t = frame / fps;
    const plan: Beat[] = beats && beats.length > 0 ? [...beats].sort((a, b) => a.from - b.from) : [{ clip: clip ?? avatar.clips.idle, from: 0 }];
    let i = 0;
    for (let k = 0; k < plan.length; k++) {
      if (plan[k].from <= frame) i = k;
    }
    const at = (k: number) => {
      const name = plan[k].clip;
      const d = rig.durations.get(name) ?? 1;
      const local = t - plan[k].from / fps;
      if (name === avatar.clips.idle || name === avatar.clips.talk) return (((t + phase) % d) + d) % d;
      return Math.min(Math.max(local, 0), d - 1e-3);
    };
    const fade = plan[i].fade ?? 10;
    const w = i > 0 ? smooth(0, fade, frame - plan[i].from) : 1;
    rig.mixer.stopAllAction();
    const play = (k: number, weight: number) => {
      const a = rig.actions.get(plan[k].clip);
      if (!a || weight <= 0) return;
      a.reset();
      a.play();
      a.setEffectiveWeight(weight);
      a.time = at(k);
    };
    if (i > 0 && w < 1 && plan[i - 1].clip !== plan[i].clip) {
      play(i - 1, 1 - w);
      play(i, w);
    } else {
      play(i, 1);
    }
    rig.mixer.update(0);

    if (seat) {
      const still = (k: number) => (plan[k].clip === avatar.clips.idle || plan[k].clip === avatar.clips.gestures.nod ? 1 : 0);
      sit(rig.root, rig.bones, { ...seat, rest: i > 0 ? still(i - 1) * (1 - w) + still(i) * w : still(i) });
    }

    if (rig.head && headLift) rig.head.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-headLift, 0, 0)));

    // Eyes: turn each eye bone about the head's up and side axes.
    const lx = Math.max(-1, Math.min(1, look[0]));
    const ly = Math.max(-1, Math.min(1, look[1]));
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-ly * 0.3, lx * 0.42, 0, "YXZ"));
    for (const e of rig.eyes) {
      e.bone.quaternion.copy(turn).multiply(e.rest);
    }

    // Face.
    let blink = 0;
    if (autoBlink) {
      const period = Math.round(3.4 * fps);
      const n = Math.floor(frame / period);
      const start = Math.floor(random(`${avatar.id}-blink-${n}`) * (period - 12));
      const f = (frame % period) - start;
      const half = 3;
      if (f >= 0 && f <= 2 * half) blink = 1 - Math.abs(f - half) / half;
    }
    let open = 0;
    if (typeof talking === "number") {
      open = Math.max(0, Math.min(1, talking));
    } else if (talking) {
      const s = 0.55 * Math.sin(t * 19.0) + 0.3 * Math.sin(t * 31.0 + 1.3) + 0.25 * Math.sin(t * 7.3 + 0.4);
      open = Math.max(0, 0.15 + 0.75 * s);
    }
    // One loudness value, spread over a few mouth shapes that drift so no two syllables match.
    const a = 0.5 + 0.5 * Math.sin(t * 9.1 + 0.3);
    const b = 0.5 + 0.5 * Math.sin(t * 6.3 + 2.1);
    const speaking = open > 0.03;
    const f = avatar.face;
    for (const name of f.zero) {
      setMorph(rig.faces, name, 0);
      setMorph(rig.browMeshes, name, 0);
    }
    setMorph(rig.faces, f.mouth.open, open * (0.45 + 0.5 * a));
    setMorph(rig.faces, f.mouth.round, open * 0.55 * (1 - a) * b);
    setMorph(rig.faces, f.mouth.wide, open * 0.4 * (1 - b));
    setMorph(rig.faces, f.mouth.small, open * 0.2 * b);
    if (mouthShapes) {
      for (const name of [f.mouth.open, f.mouth.round, f.mouth.wide, f.mouth.small]) setMorph(rig.faces, name, 0);
      for (const [name, weight] of Object.entries(mouthShapes)) setMorph(rig.faces, name, weight);
    }
    setMorph(rig.faces, f.talkSmile, speaking ? (mouthShapes ? 0.06 : 0.12) : 0);
    setMorph(rig.faces, f.restSmile, speaking ? 0 : 0.45);
    for (const name of f.blink) setMorph(rig.faces, name, blink);
    setMorph(rig.browMeshes, f.browUp, Math.min(1, brows + 0.25 * open));
  }

  if (!rig) return null;
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={height / avatar.height}>
      <primitive object={rig.root} />
    </group>
  );
};
