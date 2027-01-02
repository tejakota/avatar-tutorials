import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { PerspectiveCamera } from "three";
import { Presenter } from "../avatars/Presenter";
import { avatarDef } from "./content";
import { beatsFor, focusAt, mouthFor } from "./direction";
import { C, inOut, mix, prog } from "./theme";
import type { Ctx } from "./types";

/** How far each presenter stands from the middle, in world units. */
const SIDE = 1.5;

/** Applied to the presenter layer only, so faces and clothes read clearly against a pale backdrop. */
const CONTRAST = 1.16;
const SATURATION = 1.2;

const Camera: React.FC<{ pos: [number, number, number]; target: [number, number, number] }> = ({ pos, target }) => {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  camera.position.set(...pos);
  camera.lookAt(...target);
  camera.updateProjectionMatrix();
  return null;
};

/**
 * The presenters on one 3D layer. In a wide frame they flank the graphics and
 * the camera leans toward the speaker; in a tall frame the speaker fills the
 * lower half and the camera swings between them.
 */
export const Stage: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const { tall } = ctx;
  const total = ctx.video.total;
  const focus = focusAt(ctx, frame, !tall);
  const speed = Math.abs(focusAt(ctx, frame + 1, !tall) - focusAt(ctx, frame - 1, !tall)) / 2;
  const open = prog(frame, 0, 70, inOut);
  const close = prog(frame, total - 70, 70, inOut);
  const drift = Math.sin(frame / 53) * 0.012;
  const breathe = Math.sin(frame / 97) * 0.05;

  let pos: [number, number, number];
  let target: [number, number, number];
  if (tall) {
    const x = focus * SIDE;
    pos = [x + drift, mix(2.25, 1.74, open), mix(6.4, 4.8, open) + breathe + close * 0.5];
    target = [x, mix(2.0, 1.72, open), 0];
  } else {
    const x = focus * 0.1;
    pos = [x * 2 + drift, mix(2.1, 1.24, open), mix(7.6, 5.0, open) + breathe - Math.abs(focus) * 0.08 + close * 0.7];
    target = [x, mix(1.45, 1.2, open), 0];
  }
  const blur = tall ? Math.min(14, speed * 260) : 0;
  // A thin line around each presenter's silhouette, so pale skin does not melt into a pale backdrop.
  const w = Math.max(1.5, Math.min(width, height) / 540).toFixed(1);
  const outline = C.outline
    ? ` drop-shadow(${w}px 0 0 ${C.outline}) drop-shadow(-${w}px 0 0 ${C.outline}) drop-shadow(0 ${w}px 0 ${C.outline}) drop-shadow(0 -${w}px 0 ${C.outline})`
    : "";

  return (
    <div style={{ position: "absolute", inset: 0, filter: `contrast(${CONTRAST}) saturate(${SATURATION})${outline}${blur > 0.3 ? ` blur(${blur.toFixed(1)}px)` : ""}` }}>
      <ThreeCanvas width={width} height={height} gl={{ alpha: true, antialias: true }} camera={{ fov: 24, near: 0.1, far: 60 }} style={{ position: "absolute", inset: 0 }}>
        <Camera pos={pos} target={target} />
        {/* Lit from the front, level with the presenters: no top or bottom shading. A strong key over a lower fill gives the faces some shape. */}
        <ambientLight intensity={1.7} />
        <directionalLight position={[0, 0.2, 6]} intensity={3.1} color="#fffaf4" />
        {ctx.project.cast.map((member, i) => {
          const right = member.side === "right";
          const sign = right ? 1 : -1;
          // Listening: eyes go to whoever is speaking. Speaking: eyes to camera.
          const toOther = interpolate(focus * sign, [-1, 0, 1], [0.75, 0.25, 0.05]) * -sign;
          return (
            <Presenter
              key={member.id}
              avatar={avatarDef(member.avatar)}
              beats={beatsFor(ctx, member)}
              talking={mouthFor(ctx, member.id, frame)}
              look={[ctx.project.cast.length > 1 ? toOther : 0, tall ? 0.25 : 0.15]}
              headLift={tall ? 0.18 : 0.12}
              brows={0.25 * Math.max(0, focus * sign)}
              position={[sign * SIDE, 0, 0]}
              rotationY={(tall ? 0.1 : 0.34) * -sign}
              phase={i * 1.7}
            />
          );
        })}
      </ThreeCanvas>
    </div>
  );
};
