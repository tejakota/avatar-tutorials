import * as THREE from "three";

/** How a presenter sits. Lengths are in the model's own units. */
export type Seat = {
  /** Height of the hip bone above the floor. */
  hip: number;
  /** 1 = hands on the legs, 0 = arms as the body clip has them. */
  rest: number;
  /** Radians the head turns from the body's direction (positive = the character's left) and tips down. */
  headYaw: number;
  headPitch: number;
};

const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * Turns a standing pose into a seated one: thighs forward, shins down, and the
 * hands laid on the legs by as much as `rest` says. Works in the space of
 * `root`, after the body clips have been applied.
 */
export const sit = (root: THREE.Object3D, bones: Map<string, THREE.Object3D>, seat: Seat) => {
  const get = (n: string) => bones.get(n);
  const turnOf = (o: THREE.Object3D | null): THREE.Quaternion => (!o || o === root ? new THREE.Quaternion() : turnOf(o.parent).multiply(o.quaternion));
  const placeOf = (o: THREE.Object3D): THREE.Vector3 => {
    const p = o.position.clone();
    for (let q = o.parent; q && q !== root; q = q.parent) p.multiply(q.scale).applyQuaternion(q.quaternion).add(q.position);
    return p;
  };
  const setTurn = (o: THREE.Object3D, q: THREE.Quaternion) => o.quaternion.copy(turnOf(o.parent).invert().multiply(q));
  const turnBy = (o: THREE.Object3D, q: THREE.Quaternion) => setTurn(o, q.clone().multiply(turnOf(o)));
  const aim = (o: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3) => {
    const now = placeOf(child).sub(placeOf(o)).normalize();
    turnBy(o, new THREE.Quaternion().setFromUnitVectors(now, dir.clone().normalize()));
  };

  const hips = get("Hips");
  if (!hips) return;
  hips.position.set(0, seat.hip, 0);
  turnBy(hips, new THREE.Quaternion().setFromAxisAngle(X, -0.07));

  for (const [side, s] of [
    ["Left", 1],
    ["Right", -1],
  ] as const) {
    const [up, leg, foot, toe] = ["UpLeg", "Leg", "Foot", "ToeBase"].map((n) => get(side + n));
    if (up && leg && foot) {
      aim(up, leg, v(s * 0.1, -0.1, 1));
      aim(leg, foot, v(s * 0.02, -1, -0.03));
      if (toe) {
        aim(foot, toe, v(s * 0.2, -0.36, 1));
      }
    }
    const [arm, fore, hand, finger] = ["Arm", "ForeArm", "Hand", "HandMiddle1"].map((n) => get(side + n));
    if (arm && fore && hand && seat.rest > 0) {
      const chain = [arm, fore, hand];
      const before = chain.map((b) => b.quaternion.clone());
      const from = placeOf(arm);
      const a = placeOf(fore).distanceTo(from);
      const b = placeOf(hand).distanceTo(placeOf(fore));
      const to = v(s * 0.165, seat.hip + 0.13, 0.27).sub(from);
      const d = Math.min(to.length(), a + b - 0.012);
      const dir = to.clone().normalize();
      const along = (a * a - b * b + d * d) / (2 * d);
      const pole = v(s * 0.75, -0.25, -0.7);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const elbow = dir.clone().multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
      aim(arm, fore, elbow);
      aim(fore, hand, dir.clone().multiplyScalar(d).sub(elbow));
      // Palm down: some of the roll in the forearm, the rest in the wrist.
      const roll = (o: THREE.Object3D, child: THREE.Object3D, angle: number) =>
        turnBy(o, new THREE.Quaternion().setFromAxisAngle(placeOf(child).sub(placeOf(o)).normalize(), angle));
      roll(fore, hand, s * ROLL[0]);
      if (finger) {
        aim(hand, finger, v(-s * 0.18, -0.22, 1));
        roll(hand, finger, s * ROLL[1]);
      }
      chain.forEach((o, i) => {
        const target = o.quaternion.clone();
        o.quaternion.copy(before[i]).slerp(target, seat.rest);
      });
    }
  }

  const head = get("Head");
  const neck = get("Neck");
  const look = (o: THREE.Object3D | undefined, share: number) => {
    if (!o) return;
    turnBy(o, new THREE.Quaternion().setFromAxisAngle(Y, seat.headYaw * share));
    const side = X.clone().applyAxisAngle(Y, seat.headYaw);
    turnBy(o, new THREE.Quaternion().setFromAxisAngle(side, seat.headPitch * share));
  };
  look(neck, 0.35);
  look(head, 0.65);
};
const ROLL = [0.5, 0.7];
