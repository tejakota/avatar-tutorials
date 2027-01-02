import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import type { PerspectiveCamera } from "three";
import { Presenter } from "../avatars/Presenter";
import { Board } from "./Board";
import { cameraAt, FOV, projector, quadTransform, shotList, studioSet, uprightQuad, type Cam, type Set } from "./camera";
import { avatarDef } from "./content";
import { beatsFor, focusAt, mouthFor } from "./direction";
import { Sky } from "./Sky";
import { C, mix } from "./theme";
import type { Ctx } from "./types";
import { BH, BW } from "./ui";

/** Pixels per metre for the wall, and the display's own width in pixels (kept high so its text stays sharp in close shots). */
const WALL_PX = 170;
const DISPLAY_PX = 1500;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

const Camera: React.FC<{ cam: Cam }> = ({ cam }) => {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  camera.position.set(...cam.pos);
  camera.lookAt(...cam.target);
  camera.updateProjectionMatrix();
  return null;
};

/** The back wall: panels and light strips, drawn flat and placed in perspective. */
const Wall: React.FC<{ set: Set }> = ({ set }) => {
  const frame = useCurrentFrame();
  const W = set.wall.w * WALL_PX;
  const H = set.wall.h * WALL_PX;
  const x = (m: number) => (m + set.wall.w / 2) * WALL_PX;
  const y = (m: number) => (set.wall.h - m) * WALL_PX;
  const d = set.display;
  const strips = [d.w / 2 + 0.34, d.w / 2 + 1.5, d.w / 2 + 2.7, d.w / 2 + 3.9].flatMap((m) => [m, -m]).filter((m) => Math.abs(m) < set.wall.w / 2 - 0.1);
  return (
    <div style={{ position: "absolute", inset: 0, width: W, height: H, overflow: "hidden", background: `linear-gradient(180deg, ${C.bg0} 0%, ${C.bg1} 55%, ${C.bg2} 100%)` }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `repeating-linear-gradient(90deg, rgba(255,255,255,0) 0px, rgba(255,255,255,0) ${WALL_PX - 3}px, ${C.accent}1c ${WALL_PX - 3}px, ${C.accent}1c ${WALL_PX}px)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: x(d.x) - 520,
          top: y(d.y) - 520,
          width: 1040,
          height: 1040,
          borderRadius: 999,
          background: `radial-gradient(circle, ${C.accent}30 0%, rgba(255,255,255,0) 68%)`,
        }}
      />
      {strips.map((m, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: x(m) - 6,
            top: y(set.wall.h - 0.25),
            width: 12,
            height: (set.wall.h - 0.5) * WALL_PX,
            borderRadius: 6,
            background: `linear-gradient(180deg, ${C.accentLight}, ${C.accent})`,
            boxShadow: `0 0 26px ${C.accent}88`,
            opacity: 0.72 + 0.28 * Math.sin(frame / 40 + i * 1.3),
          }}
        />
      ))}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: y(set.wall.h - 0.18),
          height: 10,
          background: `linear-gradient(90deg, rgba(255,255,255,0), ${C.accent}aa, rgba(255,255,255,0))`,
        }}
      />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 0.5 * WALL_PX, background: `linear-gradient(180deg, rgba(255,255,255,0), ${C.accent}26)` }} />
    </div>
  );
};

/**
 * A news studio: anchors behind a desk, and the graphics on a display on the
 * back wall. The desk, floor and anchors are 3D; the wall and the display are
 * flat layers transformed to match the camera, so they move as one with it.
 */
export const Studio: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const cast = ctx.project.cast;
  const set = studioSet(ctx.tall, cast.length);
  const shots = useMemo(() => shotList(ctx), [ctx.video, ctx.project]);
  const cam = cameraAt(ctx, shots, frame);
  const project = projector(cam, width, height);
  const focus = focusAt(ctx, frame);

  const wallW = set.wall.w * WALL_PX;
  const wallH = set.wall.h * WALL_PX;
  const wallQuad = uprightQuad(0, set.wall.h / 2, set.wall.w, set.wall.h, set.wall.z).map(project);
  const d = set.display;
  const dispH = Math.round((DISPLAY_PX * d.h) / d.w);
  const dispQuad = uprightQuad(d.x, d.y, d.w, d.h, d.z).map(project);
  const pad = 56;
  const boardScale = Math.min((DISPLAY_PX - pad * 2) / BW, (dispH - pad * 2) / BH);
  const desk = set.desk;
  const bodyDepth = desk.depth - 0.12;
  const front = desk.z + bodyDepth / 2;

  return (
    <>
      <AbsoluteFill style={{ background: C.bg2 }} />
      <div style={{ position: "absolute", left: 0, top: 0, width: wallW, height: wallH, transformOrigin: "0 0", transform: quadTransform(wallW, wallH, wallQuad) }}>
        <Wall set={set} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: DISPLAY_PX,
          height: dispH,
          transformOrigin: "0 0",
          transform: quadTransform(DISPLAY_PX, dispH, dispQuad),
          borderRadius: 44,
          overflow: "hidden",
          boxShadow: `0 0 0 14px ${C.ink}, 0 0 90px ${C.accent}66`,
          background: C.bg0,
        }}
      >
        <Sky ctx={ctx} size={[DISPLAY_PX, dispH]} />
        <div
          style={{
            position: "absolute",
            left: (DISPLAY_PX - BW * boardScale) / 2,
            top: (dispH - BH * boardScale) / 2,
            width: BW,
            height: BH,
            scale: boardScale,
            transformOrigin: "0 0",
          }}
        >
          <Board ctx={ctx} />
        </div>
      </div>

      <ThreeCanvas width={width} height={height} flat gl={{ alpha: true, antialias: true }} camera={{ fov: FOV, near: 0.1, far: 80 }} style={{ position: "absolute", inset: 0 }}>
        <Camera cam={cam} />
        {/* Lit from the front, level with the anchors; colours shown as lit, with no tone curve. */}
        <ambientLight intensity={1.85} />
        <directionalLight position={[0, 0.2, 6]} intensity={2.8} color="#fffaf4" />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 2.5]}>
          <planeGeometry args={[set.wall.w, 7]} />
          <meshBasicMaterial color={C.bg2} />
        </mesh>
        {/* The desk: a pale body with an accent line and a lit base, under a tinted top with a dark edge. */}
        <mesh position={[0, (desk.top - 0.06) / 2, desk.z]}>
          <boxGeometry args={[desk.width - 0.2, desk.top - 0.06, bodyDepth]} />
          <meshBasicMaterial color="#f6f2ff" />
        </mesh>
        <mesh position={[0, desk.top * 0.46, front + 0.011]}>
          <boxGeometry args={[desk.width - 0.9, 0.05, 0.02]} />
          <meshBasicMaterial color={C.accent} />
        </mesh>
        <mesh position={[0, 0.03, front + 0.011]}>
          <boxGeometry args={[desk.width - 0.2, 0.06, 0.02]} />
          <meshBasicMaterial color={C.accentLight} />
        </mesh>
        <mesh position={[0, desk.top - 0.03, desk.z]}>
          <boxGeometry args={[desk.width, 0.06, desk.depth]} />
          <meshBasicMaterial color={C.accentLight} />
        </mesh>
        <mesh position={[0, desk.top - 0.03, front + 0.012 + (desk.depth - bodyDepth) / 2]}>
          <boxGeometry args={[desk.width, 0.06, 0.02]} />
          <meshBasicMaterial color={C.accentDeep} />
        </mesh>
        {cast.map((member, i) => {
          const sign = member.side === "right" ? 1 : -1;
          const ax = sign * set.anchorX;
          const turn = (ctx.tall ? 0.1 : 0.22) * -sign;
          // Eyes and head follow the live camera; while the other anchor speaks, they turn to them instead.
          const dx = cam.pos[0] - ax;
          const dz = cam.pos[2];
          const yaw = Math.atan2(dx, dz) - turn;
          const pitch = Math.atan2(cam.pos[1] - (1.36 - set.anchorDrop), Math.hypot(dx, dz));
          const listening = cast.length > 1 ? clamp(-focus * sign, 0, 1) : 0;
          return (
            <Presenter
              key={member.id}
              avatar={avatarDef(member.avatar)}
              beats={beatsFor(ctx, member)}
              talking={mouthFor(ctx, member.id, frame)}
              look={[mix(clamp(yaw / 0.42, -1, 1), -sign * 0.7, listening), clamp(pitch / 0.3, -1, 1) + 0.12]}
              headLift={clamp(pitch * 0.6 + 0.07, -0.1, 0.28)}
              brows={0.25 * Math.max(0, focus * sign)}
              position={[ax, -set.anchorDrop, 0]}
              rotationY={turn}
              phase={i * 1.7}
              outline={C.outline || undefined}
            />
          );
        })}
      </ThreeCanvas>
    </>
  );
};
