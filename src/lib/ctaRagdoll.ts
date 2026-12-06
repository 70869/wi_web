import {
  type Bone,
  type Color,
  type Material,
  Matrix4,
  type Mesh,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";
import type { CtaHit } from "@/lib/ctaIdle";
import { clamp, rotateWorld } from "@/lib/rig";

/**
 * Phys-gun punt ragdoll for the contact agent (Jakobsen / "Hitman" style).
 *
 * Every body part is a rigid set of Verlet particles held by sticks. Ball joints are a particle
 * shared by two bodies; hinges (knees, elbows) share two particles, the joint and a marker on
 * its axis. Joint limits are min/max distances between a particle of the parent body and one of
 * the child body, derived once by sampling the allowed rotations in the standing pose. Every
 * constraint is a central force, so no limit can add momentum or spin: the body tumbles, slides
 * and settles without pumping energy.
 *
 * Bones are driven from body frames relative to the pose at the moment of the hit, so switching
 * from the animated pose never pops.
 */

export type RagdollStage = {
  /** Visible floor x range at depth z (world metres). */
  minX: (z: number) => number;
  maxX: (z: number) => number;
  /** Front wall (toward the footer line, larger z) and back wall. */
  near: number;
  far: number;
  /** Top of the canvas at depth z. */
  ceiling: (z: number) => number;
};

export type PuntOptions = {
  /** Speed (m/s) given at the hit point, falling off with distance. */
  local: number;
  /** Speed (m/s) given to the whole body. */
  body: number;
  /** Upward speed (m/s), more near the hit. */
  lift: number;
  /** Falloff radius (m) of the local share. */
  sigma: number;
};

type Particle = {
  name: string;
  pos: Vector3;
  prev: Vector3;
  vPre: Vector3;
  mass: number;
  w: number;
  r: number;
  grounded: boolean;
};
type Stick = { a: Particle; b: Particle; length: number; min: number; max: number };

export const RAGDOLL = {
  STEP: 1 / 120,
  MAX_STEPS: 6,
  ITERATIONS: 10,
  GRAVITY: 13,
  AIR_DAMPING: 0.9985,
  FRICTION: 0.7,
  RESTITUTION: 0.2,
  WALL_RESTITUTION: 0.35,
  BOUNCE_MIN_SPEED: 1.2,
  SLEEP_SPEED: 0.08,
  /** Per-step slide (m) below which a floor contact sticks: 0.0012 m at 120 Hz = 0.14 m/s. */
  STATIC_SLIDE: 0.0012,
  /** A held point follows the cursor this fast (1/s), up to this speed (m/s): firm, not rigid. */
  GRAB_RATE: 22,
  GRAB_SPEED: 9,
};

export function makeCtaRagdoll(bone: (name: string) => Bone) {
  const particles: Particle[] = [];
  const rigid: Stick[] = [];
  const limits: Stick[] = [];
  const byName = new Map<string, Particle>();
  /** Where each particle sits in its bone's space (bone origin or a marker offset). */
  const anchors = new Map<Particle, { bone: Bone; local: Vector3 }>();
  const v = new Vector3();
  const t1 = new Vector3();
  const t2 = new Vector3();
  const q = new Quaternion();

  function particle(name: string, mass: number, r: number, boneName: string) {
    const p: Particle = {
      name,
      pos: new Vector3(),
      prev: new Vector3(),
      vPre: new Vector3(),
      mass,
      w: 1 / mass,
      r,
      grounded: false,
    };
    particles.push(p);
    byName.set(name, p);
    anchors.set(p, { bone: bone(boneName), local: new Vector3() });
    return p;
  }
  /** A light marker at a world offset from `at` (captured in the standing pose). */
  function marker(name: string, boneName: string, at: Particle, offset: () => Vector3, r = 0) {
    const p = particle(name, 0.4, r, boneName);
    markerOffsets.set(p, { at, offset });
    return p;
  }
  const markerOffsets = new Map<Particle, { at: Particle; offset: () => Vector3 }>();
  /** A rigid body: a stick between every pair of its particles. */
  function body(list: Particle[]) {
    list.forEach((a, i) => {
      for (const b of list.slice(i + 1)) rigid.push({ a, b, length: 0, min: 0, max: 0 });
    });
  }

  // ---------------------------------------------------------------- particles (mass kg, radius m)
  // The spine's ball joint: on the spine_0 origin, so the rigid chest turns where the bones do.
  const pelvis = particle("pelvis", 8, 0.15, "spine_0");
  const hipL = particle("hipL", 6, 0.11, "leg_upper_l");
  const hipR = particle("hipR", 6, 0.11, "leg_upper_r");
  const chest = particle("chest", 10, 0.17, "spine_2");
  const upper = particle("upper", 8, 0.17, "spine_3");
  const neck = particle("neck", 2, 0.07, "neck_0");
  const shL = particle("shL", 3, 0.08, "arm_upper_l");
  const shR = particle("shR", 3, 0.08, "arm_upper_r");
  const head = particle("head", 5, 0.125, "head_0"); // offset to the skull centre in neutral()
  const front = marker("pelvisFront", "pelvis", pelvis, () => forwardOf(0.16));
  // Out of the chest's (nearly flat) plane so the chest body is rigid in 3D; it is also the
  // vest's front pouches when he lands face down.
  const sternum = marker("sternum", "spine_2", chest, () => forwardOf(0.14), 0.12);
  sternum.mass = 3;
  sternum.w = 1 / 3;

  // Neutral-pose axes, filled by neutral() before marker offsets are read.
  const axisLeft = new Vector3(1, 0, 0);
  const axisForward = new Vector3(0, 0, 1);
  const forwardOf = (d: number) => axisForward.clone().multiplyScalar(d);
  const hingeOf = new Map<string, Vector3>();
  const flexOf = new Map<string, Vector3>();

  const limbs = (["l", "r"] as const).map((s) => {
    const side = s === "l" ? 1 : -1;
    const shoulder = s === "l" ? shL : shR;
    const hip = s === "l" ? hipL : hipR;
    const elbow = particle(`elbow_${s}`, 2, 0.06, `arm_lower_${s}`);
    const hand = particle(`hand_${s}`, 1.2, 0.05, `hand_${s}`);
    const tip = particle(`tip_${s}`, 0.6, 0.035, `finger_middle_1_${s}`);
    const knee = particle(`knee_${s}`, 5, 0.075, `leg_lower_${s}`);
    const ankle = particle(`ankle_${s}`, 2.5, 0.065, `ankle_${s}`);
    const toe = particle(`toe_${s}`, 0.8, 0.03, `ball_${s}`);
    const elbowAxis = marker(`elbowAxis_${s}`, `arm_upper_${s}`, elbow, () =>
      (hingeOf.get(`arm_${s}`) ?? axisLeft).clone().multiplyScalar(0.08),
    );
    const kneeAxis = marker(`kneeAxis_${s}`, `leg_upper_${s}`, knee, () =>
      axisLeft.clone().multiplyScalar(0.1 * side),
    );
    const kneecap = marker(`kneecap_${s}`, `leg_upper_${s}`, knee, () => forwardOf(0.09), 0.05);
    const elbowFlex = marker(`elbowFlex_${s}`, `arm_upper_${s}`, elbow, () =>
      (flexOf.get(`arm_${s}`) ?? axisForward).clone().multiplyScalar(0.08),
    );
    return {
      s,
      side,
      shoulder,
      hip,
      elbow,
      hand,
      tip,
      knee,
      ankle,
      toe,
      elbowAxis,
      kneeAxis,
      kneecap,
      elbowFlex,
    };
  });

  // ---------------------------------------------------------------- bodies
  body([pelvis, hipL, hipR, front]);
  // The spine is a ball joint at the pelvis particle, shared by both bodies.
  body([pelvis, chest, upper, neck, shL, shR, sternum]);
  body([neck, head]);
  for (const l of limbs) {
    body([l.shoulder, l.elbow, l.elbowAxis, l.elbowFlex]);
    body([l.elbow, l.elbowAxis, l.hand]); // hinge: elbow + axis marker
    body([l.hand, l.tip]);
    body([l.hip, l.knee, l.kneeAxis, l.kneecap]);
    body([l.knee, l.kneeAxis, l.ankle]); // hinge: knee + axis marker
    body([l.ankle, l.toe]);
  }
  const [L, R] = limbs;
  if (!L || !R) throw new Error("ctaRagdoll: expected two limbs");

  // ---------------------------------------------------------------- joint limits
  /**
   * A ball joint's allowed rotations, sampled: swing `u` about the parent's left axis (+ is
   * backward for a hanging limb, forward for the spine and neck), swing `w` about its forward
   * axis (mirrored so + is outward), and twist `t` about the rest direction. Each listed pair
   * (parent particle, child particle) gets the min/max distance seen over the samples.
   */
  type Joint = {
    pivot: Particle;
    child: Particle[];
    side: number;
    u: [number, number];
    w: [number, number];
    t: [number, number];
    pairs: [Particle, Particle][];
  };
  const joints: Joint[] = [
    {
      pivot: pelvis,
      child: [chest, upper, neck, shL, shR, sternum],
      side: 1,
      u: [-0.3, 0.6],
      w: [-0.35, 0.35],
      t: [-0.45, 0.45],
      pairs: [
        [front, neck],
        [front, upper],
        [hipL, shL],
        [hipR, shR],
        [hipL, shR],
        [hipR, shL],
      ],
    },
    {
      pivot: neck,
      child: [head],
      side: 1,
      u: [-0.5, 0.7],
      w: [-0.55, 0.55],
      t: [0, 0],
      pairs: [
        [chest, head],
        [shL, head],
        [shR, head],
        [upper, head],
      ],
    },
  ];
  for (const l of limbs) {
    const other = l === L ? R : L;
    joints.push(
      {
        pivot: l.shoulder,
        child: [l.elbow, l.elbowAxis],
        side: l.side,
        u: [-2.6, 0.9],
        w: [-0.4, 2.3],
        t: [-1.1, 1.1],
        pairs: [
          [l.hip, l.elbow],
          [neck, l.elbow],
          [other.shoulder, l.elbow],
          [chest, l.elbow],
          [upper, l.elbow],
          [neck, l.elbowAxis],
          [l.hip, l.elbowAxis],
        ],
      },
      {
        pivot: l.hand,
        child: [l.tip],
        side: l.side,
        u: [-1.0, 1.0],
        w: [-0.45, 0.45],
        t: [0, 0],
        pairs: [
          [l.elbow, l.tip],
          [l.elbowAxis, l.tip],
        ],
      },
      {
        pivot: l.hip,
        child: [l.knee, l.kneeAxis, l.kneecap],
        side: l.side,
        u: [-1.9, 0.35],
        w: [-0.3, 0.8],
        t: [-0.5, 0.6],
        pairs: [
          [front, l.knee],
          [other.hip, l.knee],
          [pelvis, l.knee],
          [front, l.kneeAxis],
          [other.hip, l.kneecap],
          [front, l.kneecap],
        ],
      },
      {
        pivot: l.ankle,
        child: [l.toe],
        side: l.side,
        u: [-0.55, 0.6],
        w: [-0.3, 0.3],
        t: [0, 0],
        pairs: [
          [l.knee, l.toe],
          [l.kneeAxis, l.toe],
        ],
      },
    );
  }
  /** Hinges: flex range as an angle (0 = straight) from the far ends' distance. */
  const hinges = limbs.flatMap((l) => [
    {
      a: l.shoulder,
      mid: l.elbow,
      b: l.hand,
      flex: 2.55,
      front: undefined as Particle | undefined,
      flexSide: l.elbowFlex as Particle | undefined,
    },
    {
      a: l.hip,
      mid: l.knee,
      b: l.ankle,
      flex: 2.45,
      front: l.kneecap as Particle | undefined,
      flexSide: undefined as Particle | undefined,
    },
  ]);
  // Legs never pass through each other.
  const apart: [Particle, Particle, number][] = [
    [L.knee, R.knee, 0.15],
    [L.ankle, R.ankle, 0.13],
    [L.toe, R.toe, 0.1],
    [L.knee, R.ankle, 0.13],
    [R.knee, L.ankle, 0.13],
    [L.kneecap, R.kneecap, 0.12],
  ];
  /** Arms stay outside the vest: elbows, hands and fingertips vs the torso capsule. */
  const guests = limbs.flatMap((l) => [l.elbow, l.hand]).map((p) => ({ p, radius: 0.16 }));

  // ---------------------------------------------------------------- neutral pose (once)
  const frameM = new Matrix4();
  const frameQ = new Quaternion();
  const rot = new Quaternion();
  const ax = new Vector3();

  /** Call once with the skeleton in the standing pose (after makeCtaIdle has posed it). */
  function neutral() {
    // Skull centre: 7 cm past head_0 along the neck.
    const headBone = bone("head_0");
    const neckPos = bone("neck_0").getWorldPosition(new Vector3());
    const headPos = headBone.getWorldPosition(new Vector3());
    anchors
      .get(head)
      ?.local.copy(
        headBone.worldToLocal(headPos.clone().add(headPos.clone().sub(neckPos).setLength(0.07))),
      );
    axisLeft
      .subVectors(bone("leg_upper_l").getWorldPosition(v), bone("leg_upper_r").getWorldPosition(t1))
      .setY(0)
      .normalize();
    axisForward.crossVectors(axisLeft, new Vector3(0, 1, 0));
    for (const l of limbs) {
      const s0 = bone(`arm_upper_${l.s}`).getWorldPosition(new Vector3());
      const e0 = bone(`arm_lower_${l.s}`).getWorldPosition(new Vector3());
      const h0 = bone(`hand_${l.s}`).getWorldPosition(new Vector3());
      // Elbow axis from the idle bend; it points the same way on both arms (his left).
      const hinge = new Vector3().crossVectors(h0.sub(e0), e0.clone().sub(s0)).normalize();
      if (hinge.dot(axisLeft) < 0) hinge.negate();
      hingeOf.set(`arm_${l.s}`, hinge);
      const upperDir = e0.clone().sub(s0).normalize();
      flexOf.set(`arm_${l.s}`, h0.clone().addScaledVector(upperDir, -h0.dot(upperDir)).normalize());
    }
    for (const [p, { bone: b, local }] of anchors) {
      const m = markerOffsets.get(p);
      if (!m) continue;
      const atBone = anchors.get(m.at);
      if (!atBone) continue;
      const world = atBone.bone.localToWorld(atBone.local.clone()).add(m.offset());
      local.copy(b.worldToLocal(world));
    }
    readPose();
    for (const j of joints) sampleJoint(j);
    for (const h of hinges) {
      const a = h.a.pos.distanceTo(h.mid.pos);
      const b = h.b.pos.distanceTo(h.mid.pos);
      const at = (angle: number) => Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(angle));
      limits.push({ a: h.a, b: h.b, length: 0, min: at(h.flex), max: Infinity });
      if (h.front) {
        // No hyperextension: the shin can't swing toward the kneecap side of straight.
        const c = h.front.pos.distanceTo(h.mid.pos);
        const ang = Math.acos(
          clamp(
            t1
              .subVectors(h.front.pos, h.mid.pos)
              .normalize()
              .dot(t2.subVectors(h.b.pos, h.mid.pos).normalize()),
            -1,
            1,
          ),
        );
        // keep at least the straight-leg distance (angle to the kneecap ≥ its standing value − 4°)
        const min = Math.sqrt(c * c + b * b - 2 * c * b * Math.cos(ang - 0.07));
        limits.push({ a: h.front, b: h.b, length: 0, min, max: Infinity });
      }
      if (h.flexSide) {
        // No hyperextension: the forearm stays on the flex side (angle to the marker ≤ 95°).
        const c = h.flexSide.pos.distanceTo(h.mid.pos);
        const max = Math.sqrt(c * c + b * b - 2 * c * b * Math.cos(Math.PI / 2 + 0.09));
        limits.push({ a: h.flexSide, b: h.b, length: 0, min: 0, max });
      }
    }
    for (const [a, b, min] of apart) limits.push({ a, b, length: 0, min, max: Infinity });
  }

  function sampleJoint(j: Joint) {
    // Parent frame at the pivot: left, up (the pivot's body), forward.
    const left = axisLeft;
    const fwd = axisForward;
    const restDir = new Vector3();
    for (const p of j.child) restDir.add(t1.subVectors(p.pos, j.pivot.pos));
    restDir.normalize();
    const pairs = j.pairs.map(([a, b]) => ({ a, b, min: Infinity, max: -Infinity }));
    const N = 6;
    const lin = (r: [number, number], i: number) => r[0] + ((r[1] - r[0]) * i) / N;
    const moved = new Map<Particle, Vector3>();
    for (let iu = 0; iu <= N; iu++)
      for (let iw = 0; iw <= N; iw++)
        for (let it = 0; it <= (j.t[0] === j.t[1] ? 0 : N); it++) {
          const u = lin(j.u, iu);
          const w = lin(j.w, iw) * j.side;
          const t = lin(j.t, it);
          // Elliptic corners are not reachable: skip samples outside the ellipse.
          const eu = (u - (j.u[0] + j.u[1]) / 2) / ((j.u[1] - j.u[0]) / 2 || 1);
          const ew = (lin(j.w, iw) - (j.w[0] + j.w[1]) / 2) / ((j.w[1] - j.w[0]) / 2 || 1);
          if (eu * eu + ew * ew > 1.0001) continue;
          rot.setFromAxisAngle(restDir, t);
          ax.copy(left).multiplyScalar(u).addScaledVector(fwd, w);
          const angle = ax.length();
          if (angle > 1e-6) rot.premultiply(frameQ.setFromAxisAngle(ax.divideScalar(angle), angle));
          moved.clear();
          for (const p of j.child)
            moved.set(
              p,
              t1.subVectors(p.pos, j.pivot.pos).applyQuaternion(rot).add(j.pivot.pos).clone(),
            );
          for (const pair of pairs) {
            const d = (moved.get(pair.a) ?? pair.a.pos).distanceTo(moved.get(pair.b) ?? pair.b.pos);
            pair.min = Math.min(pair.min, d);
            pair.max = Math.max(pair.max, d);
          }
        }
    for (const pair of pairs)
      limits.push({ a: pair.a, b: pair.b, length: 0, min: pair.min, max: pair.max });
  }

  function readPose() {
    for (const [p, { bone: b, local }] of anchors) {
      b.updateWorldMatrix(true, false);
      p.pos.copy(local).applyMatrix4(b.matrixWorld);
      p.prev.copy(p.pos);
    }
  }

  // ---------------------------------------------------------------- solver
  function solve(st: Stick) {
    const { a, b } = st;
    v.subVectors(b.pos, a.pos);
    const d = v.length();
    if (d < 1e-7) return;
    let target: number;
    if (st.max === 0)
      target = st.length; // rigid
    else if (d < st.min) target = st.min;
    else if (d > st.max) target = st.max;
    else return;
    const k = (d - target) / d / (a.w + b.w);
    a.pos.addScaledVector(v, k * a.w);
    b.pos.addScaledVector(v, -k * b.w);
  }

  const axisT = new Vector3();
  const closest = new Vector3();
  function solveTorso() {
    axisT.subVectors(upper.pos, pelvis.pos);
    const len2 = axisT.lengthSq();
    for (const g of guests) {
      const t = clamp(v.subVectors(g.p.pos, pelvis.pos).dot(axisT) / len2, 0, 1);
      closest.copy(pelvis.pos).addScaledVector(axisT, t);
      v.subVectors(g.p.pos, closest);
      const d = v.length();
      if (d >= g.radius || d < 1e-6) continue;
      // Push the guest out and the torso back (central, by mass).
      const push = (g.radius - d) / d;
      const torsoW = 1 / (pelvis.mass + upper.mass);
      const sum = g.p.w + torsoW;
      g.p.pos.addScaledVector(v, (push * g.p.w) / sum);
      pelvis.pos.addScaledVector(v, (-push * torsoW * (1 - t)) / sum);
      upper.pos.addScaledVector(v, (-push * torsoW * t) / sum);
    }
  }

  function collide(stage: RagdollStage) {
    for (const p of particles) {
      if (p.r === 0) continue;
      const { pos, prev, r } = p;
      if (pos.y < r + 1e-4) {
        pos.y = Math.max(pos.y, r);
        // Static friction, at the position level: a slow slide on the floor (anything a
        // constraint pushes it into) is cancelled outright, so nothing creeps once he is down.
        const dx = pos.x - prev.x;
        const dz = pos.z - prev.z;
        if (dx * dx + dz * dz < RAGDOLL.STATIC_SLIDE * RAGDOLL.STATIC_SLIDE) {
          pos.x = prev.x;
          pos.z = prev.z;
        }
      }
      pos.y = Math.min(pos.y, stage.ceiling(pos.z) - r);
      pos.x = clamp(pos.x, stage.minX(pos.z) + r, stage.maxX(pos.z) - r);
      pos.z = clamp(pos.z, stage.far + r, stage.near - r);
    }
  }

  const vel = new Vector3();
  function respond(stage: RagdollStage) {
    const h = RAGDOLL.STEP;
    for (const p of particles) {
      if (p.r === 0) continue;
      const { pos, prev, r, vPre } = p;
      vel.subVectors(pos, prev);
      p.grounded = pos.y <= r + 1e-5;
      if (p.grounded) {
        const incoming = vPre.y;
        vel.y =
          incoming < -RAGDOLL.BOUNCE_MIN_SPEED * h
            ? -RAGDOLL.RESTITUTION * incoming
            : Math.max(vel.y, 0);
        // Coulomb: tangential speed lost is μ × normal speed the floor took away.
        const removed = Math.max(0, vel.y - incoming);
        const slide = Math.hypot(vel.x, vel.z);
        const keep = slide > 1e-9 ? Math.max(0, slide - RAGDOLL.FRICTION * removed) / slide : 0;
        vel.x *= keep;
        vel.z *= keep;
      }
      const e = RAGDOLL.WALL_RESTITUTION;
      if (pos.y >= stage.ceiling(pos.z) - r - 1e-5 && vPre.y > 0) vel.y = -e * vPre.y;
      const lo = stage.minX(pos.z) + r;
      const hi = stage.maxX(pos.z) - r;
      if ((pos.x <= lo + 1e-5 && vPre.x < 0) || (pos.x >= hi - 1e-5 && vPre.x > 0))
        vel.x = -e * vPre.x;
      if (
        (pos.z <= stage.far + r + 1e-5 && vPre.z < 0) ||
        (pos.z >= stage.near - r - 1e-5 && vPre.z > 0)
      )
        vel.z = -e * vPre.z;
      prev.subVectors(pos, vel);
    }
  }

  /** Held by the cursor (phys-gun style): one particle, pinned and pulled toward `goal`. */
  const held = { p: undefined as Particle | undefined, goal: new Vector3(), w: 0 };

  let accumulator = 0;
  let calm = 0;
  function step(dt: number, stage: RagdollStage, gravityScale = 1) {
    accumulator = Math.min(accumulator + dt, RAGDOLL.STEP * RAGDOLL.MAX_STEPS);
    const h = RAGDOLL.STEP;
    let fastest = 0;
    while (accumulator >= h) {
      accumulator -= h;
      for (const p of particles) {
        vel.subVectors(p.pos, p.prev).multiplyScalar(RAGDOLL.AIR_DAMPING);
        vel.y -= RAGDOLL.GRAVITY * gravityScale * h * h;
        p.vPre.copy(vel);
        p.prev.copy(p.pos);
        p.pos.add(vel);
      }
      if (held.p) {
        // The held point moves itself, from where it was toward the cursor and no faster than
        // GRAB_SPEED, without momentum of its own; the rest of him hangs off it through the joints.
        const { pos, prev } = held.p;
        const pull = t1.subVectors(held.goal, prev);
        pull.multiplyScalar(1 - Math.exp(-RAGDOLL.GRAB_RATE * h));
        pos.copy(prev).add(pull.clampLength(0, RAGDOLL.GRAB_SPEED * h));
      }
      for (let i = 0; i < RAGDOLL.ITERATIONS; i++) {
        for (const st of rigid) solve(st);
        for (const st of limits) solve(st);
        solveTorso();
        collide(stage);
      }
      respond(stage);
      fastest = 0;
      for (const p of particles) if (p.r) fastest = Math.max(fastest, p.pos.distanceTo(p.prev) / h);
    }
    calm = fastest < RAGDOLL.SLEEP_SPEED && !held.p ? calm + dt : 0;
    return fastest;
  }

  /** Take hold of him at the colliding particle nearest `point` (world). */
  function grab(point: Vector3) {
    letGo();
    let best = Infinity;
    for (const p of particles) {
      if (!p.r) continue;
      const d = p.pos.distanceToSquared(point);
      if (d < best) {
        best = d;
        held.p = p;
      }
    }
    if (!held.p) return;
    held.w = held.p.w;
    // Infinitely heavy while held: the joints move the body, never the hand.
    held.p.w = 0;
    held.goal.copy(held.p.pos);
    calm = 0;
  }

  /** Where the cursor wants the held point (world). */
  function drag(goal: Vector3) {
    held.goal.copy(goal);
  }

  /** Let go: the body carries on with the speed it had, so a flick throws him. */
  function letGo() {
    if (held.p) held.p.w = held.w;
    held.p = undefined;
  }

  /** Begin from the current animated pose; `carry` is the body's velocity (m/s), e.g. mid-hop. */
  function start(carry?: Vector3) {
    readPose();
    for (const st of rigid) st.length = st.a.pos.distanceTo(st.b.pos);
    if (carry) for (const p of particles) p.prev.addScaledVector(carry, -RAGDOLL.STEP);
    accumulator = 0;
    calm = 0;
    bindBones();
  }

  /** The hit: speed along the click ray, concentrated around the impact point, plus lift. */
  function punt(point: Vector3, direction: Vector3, o: PuntOptions) {
    const dir = t2.copy(direction);
    dir.y = Math.max(dir.y, -0.1);
    dir.normalize();
    for (const p of particles) {
      const near = Math.exp(-p.pos.distanceToSquared(point) / (2 * o.sigma * o.sigma));
      p.prev.addScaledVector(dir, -(o.local * near + o.body) * RAGDOLL.STEP);
      p.prev.y -= o.lift * (0.6 + 0.4 * near) * RAGDOLL.STEP;
    }
    calm = 0;
  }

  // ---------------------------------------------------------------- driving the skeleton
  /** A body's orientation (from its particles) driving one bone. */
  type Frame = { from: () => Quaternion; bone: Bone; bind: Quaternion; boneBind: Quaternion };
  const qa = new Quaternion();
  const fx = new Vector3();
  const fy = new Vector3();
  const fz = new Vector3();
  /** Orientation from a "left" and an "up" vector (orthonormalised). */
  function basis(left: Vector3, up: Vector3, out: Quaternion) {
    fy.copy(up).normalize();
    fx.copy(left).addScaledVector(fy, -left.dot(fy)).normalize();
    fz.crossVectors(fx, fy);
    return out.setFromRotationMatrix(frameM.makeBasis(fx, fy, fz));
  }
  const subA = new Vector3();
  const subB = new Vector3();
  const midV = new Vector3();
  const sub = (a: Particle, b: Particle, out = subA) => out.subVectors(a.pos, b.pos);
  const mid = (a: Particle, b: Particle) => midV.addVectors(a.pos, b.pos).multiplyScalar(0.5);
  const fq = new Quaternion();
  const frame = (name: string, from: () => Quaternion): Frame => ({
    from,
    bone: bone(name),
    bind: new Quaternion(),
    boneBind: new Quaternion(),
  });
  // Parents before children: each goal is a world rotation, so a parent must be set first.
  const pelvisFrame = frame("pelvis", () =>
    basis(sub(hipL, hipR, subA), subB.subVectors(pelvis.pos, mid(hipL, hipR)), fq),
  );
  const frames: Frame[] = [
    pelvisFrame,
    frame("spine_0", () => basis(sub(shL, shR, subA), sub(neck, chest, subB), fq)),
    ...limbs.flatMap((l) => [
      frame(`arm_upper_${l.s}`, () =>
        basis(sub(l.elbowAxis, l.elbow, subA), sub(l.shoulder, l.elbow, subB), fq),
      ),
      frame(`arm_lower_${l.s}`, () =>
        basis(sub(l.elbowAxis, l.elbow, subA), sub(l.elbow, l.hand, subB), fq),
      ),
      frame(`leg_upper_${l.s}`, () =>
        basis(sub(l.kneeAxis, l.knee, subA), sub(l.hip, l.knee, subB), fq),
      ),
      frame(`leg_lower_${l.s}`, () =>
        basis(sub(l.kneeAxis, l.knee, subA), sub(l.knee, l.ankle, subB), fq),
      ),
    ]),
  ];
  /** Two-particle parts: aim the bone at the particle (twist follows the parent). */
  const aims = [
    ...limbs.flatMap((l) => [
      { bone: bone(`hand_${l.s}`), target: l.tip, local: new Vector3(), amount: 1 },
      { bone: bone(`ankle_${l.s}`), target: l.toe, local: new Vector3(), amount: 1 },
    ]),
    { bone: bone("neck_0"), target: head, local: new Vector3(), amount: 0.45 },
    { bone: bone("head_0"), target: head, local: new Vector3(), amount: 1 },
  ];
  const pelvisBone = bone("pelvis");
  const pelvisLocal = new Vector3(); // pelvis bone origin in the pelvis frame
  const snapshot = new Map<Bone, Quaternion>();

  const pelvisRest = new Vector3();
  function bindBones() {
    snapshot.clear();
    pelvisRest.copy(pelvisBone.position);
    for (const f of frames) {
      f.bind.copy(f.from());
      snapshot.set(f.bone, f.bone.quaternion.clone());
      f.bone.getWorldQuaternion(f.boneBind);
    }
    for (const a of aims) {
      snapshot.set(a.bone, a.bone.quaternion.clone());
      a.local.copy(a.bone.worldToLocal(a.target.pos.clone()));
    }
    pelvisLocal
      .subVectors(pelvisBone.getWorldPosition(v), pelvis.pos)
      .applyQuaternion(qa.copy(pelvisFrame.bind).invert());
  }

  /** Pose the skeleton from the particles. Call after step(), before render. */
  function apply() {
    for (const [b, r] of snapshot) b.quaternion.copy(r);
    pelvisBone.parent?.updateMatrixWorld(true);
    for (const f of frames) {
      // World goal: (frame now) (frame at the hit)⁻¹ (bone at the hit).
      const goal = qa.copy(f.from()).multiply(q.copy(f.bind).invert()).multiply(f.boneBind);
      setWorldQuaternion(f.bone, goal);
      if (f !== pelvisFrame) continue;
      v.copy(pelvisLocal).applyQuaternion(fq.copy(pelvisFrame.from())).add(pelvis.pos);
      if (pelvisBone.parent) pelvisBone.position.copy(pelvisBone.parent.worldToLocal(v));
      pelvisBone.updateMatrixWorld(true);
    }
    for (const a of aims) aimLocal(a.bone, a.local, a.target.pos, a.amount);
  }

  /** Put every bone the ragdoll drove back to the pose it had at the hit (before respawn). */
  function release() {
    letGo();
    for (const [b, r] of snapshot) b.quaternion.copy(r);
    if (pelvisBone.parent) pelvisBone.position.copy(pelvisRest);
    pelvisBone.parent?.updateMatrixWorld(true);
  }

  return {
    release,
    neutral,
    start,
    punt,
    step,
    apply,
    grab,
    drag,
    letGo,
    /** The held point (world), while he is held. */
    get holding() {
      return held.p?.pos;
    },
    /** Where the torso lies: hips (pelvis particle) and upper chest, for its floor shadow. */
    pelvis: pelvis.pos,
    upperChest: upper.pos,
    /** Seconds every colliding particle has been nearly still. */
    get calm() {
      return calm;
    },
  };
}

const _bp = new Vector3();
const _cur = new Vector3();
const _want = new Vector3();
const _qa = new Quaternion();
const _qi = new Quaternion();
const _qp = new Quaternion();
/** Rotate `bone` so the point `tipLocal` (bone space, at bind) points at `target` (world). */
export function aimLocal(bone: Object3D, tipLocal: Vector3, target: Vector3, amount = 1) {
  bone.getWorldPosition(_bp);
  _cur.copy(tipLocal).applyMatrix4(bone.matrixWorld).sub(_bp).normalize();
  _want.subVectors(target, _bp).normalize();
  _qa.setFromUnitVectors(_cur, _want);
  if (amount < 1) _qa.slerp(_qi, 1 - amount);
  rotateWorld(bone, _qa);
}

export function setWorldQuaternion(bone: Object3D, world: Quaternion) {
  if (bone.parent) bone.parent.getWorldQuaternion(_qp);
  else _qp.identity();
  bone.quaternion.copy(_qp.invert().multiply(world));
  bone.updateMatrixWorld(true);
}

// ==================================================================== knockout states

export type KnockPhase = "live" | "ragdoll" | "down" | "vanish" | "drop";

/** Seconds and metres. GMod-ish: tumble, lie there a beat, dissolve, drop back in at home. */
export const KNOCK = {
  /** Calm for this long (all colliders under SLEEP_SPEED) counts as settled. */
  SETTLE: 0.35,
  /** Settled or not, the body is "down" this long after the last hit. */
  MAX_TUMBLE: 3.2,
  /** Lying still before the dissolve starts. Re-hits restart the tumble. */
  LIE: 1.1,
  VANISH: 0.75,
  GAP: 0.15,
  DROP_HEIGHT: 0.55,
  /** Free fall from DROP_HEIGHT at the scene's hop gravity (8.3 m/s²): ~0.36 s. */
  DROP_GRAVITY: 8.3,
  MATERIALIZE: 0.5,
  /** Seconds he hangs at the top while burning in, before the fall starts. */
  HANG: 0.34,
  LAND: 0.45,
};

export function makeKnockout() {
  let phase: KnockPhase = "live";
  let age = 0;
  let calmFor = 0;
  const out = {
    /** 0 = solid, 1 = gone (dissolve shader threshold). */
    dissolve: 0,
    /** Ragdoll gravity scale (the dissolver lifts the body slightly while it burns away). */
    gravity: 1,
    /** Height above the floor during the drop-in, and the bhop-style pose inputs. */
    dropY: 0,
    tuck: 0,
    crouch: 0,
  };
  const fallTime = Math.sqrt((2 * KNOCK.DROP_HEIGHT) / KNOCK.DROP_GRAVITY);
  return {
    get phase() {
      return phase;
    },
    out,
    /** Back to live at once (a layout change mid-knockout). */
    reset() {
      phase = "live";
      age = 0;
      calmFor = 0;
      Object.assign(out, { dissolve: 0, gravity: 1, dropY: 0, tuck: 0, crouch: 0 });
    },
    /** A click on the body. Returns false while he is dissolving or dropping back in. */
    hit() {
      if (phase === "vanish" || phase === "drop") return false;
      phase = "ragdoll";
      age = 0;
      calmFor = 0;
      return true;
    },
    /** Advance; returns the phase that just ended (for one-shot work), else undefined. */
    step(dt: number, calm: number): KnockPhase | undefined {
      age += dt;
      const was = phase;
      out.gravity = 1;
      out.dissolve = 0;
      out.tuck = 0;
      out.crouch = 0;
      out.dropY = 0;
      switch (phase) {
        case "live":
          return undefined;
        case "ragdoll":
          calmFor = calm;
          if (calmFor >= KNOCK.SETTLE || age >= KNOCK.MAX_TUMBLE) {
            phase = "down";
            age = 0;
          }
          break;
        case "down":
          if (age >= KNOCK.LIE) {
            phase = "vanish";
            age = 0;
          }
          break;
        case "vanish": {
          const t = Math.min(1, age / KNOCK.VANISH);
          out.dissolve = t * t * (3 - 2 * t);
          out.gravity = 1 - 1.12 * Math.min(1, age / 0.25); // floats up a touch
          if (age >= KNOCK.VANISH + KNOCK.GAP) {
            phase = "drop";
            age = 0;
          }
          break;
        }
        case "drop": {
          // Burns back in while hanging at the top, then falls once he is mostly solid.
          out.dissolve = 1 - Math.min(1, age / KNOCK.MATERIALIZE);
          const air = Math.max(0, age - KNOCK.HANG);
          const fall = Math.min(air, fallTime);
          out.dropY = Math.max(0, KNOCK.DROP_HEIGHT - 0.5 * KNOCK.DROP_GRAVITY * fall * fall);
          const landed = Math.max(0, air - fallTime);
          out.tuck = air < fallTime ? 1 - (air / fallTime) ** 2 : 0;
          // Same landing curve as ctaBhop's "land": 0.8 crouch easing out over LAND.
          const k = Math.min(1, landed / KNOCK.LAND);
          out.crouch =
            landed > 0
              ? 0.8 * (1 - (k < 0.1 ? 0 : ((k - 0.1) / 0.9) ** 2 * (3 - 2 * ((k - 0.1) / 0.9))))
              : 0;
          if (landed >= KNOCK.LAND) {
            phase = "live";
            age = 0;
          }
          break;
        }
      }
      return was !== phase ? was : undefined;
    },
  };
}

// ==================================================================== the hit

/** Tuned in the headless sim: ~1.2–2.6 m of travel, settled in 1.4–2.4 s. */
export const PUNT: Record<CtaHit, PuntOptions> = {
  head: { local: 11, body: 3.4, lift: 3.6, sigma: 0.2 },
  chest: { local: 8, body: 3.6, lift: 4.2, sigma: 0.25 },
  gut: { local: 8, body: 3.6, lift: 3.8, sigma: 0.25 },
  groin: { local: 6, body: 3.2, lift: 4.4, sigma: 0.25 },
  leg: { local: 9, body: 3.0, lift: 4.8, sigma: 0.3 },
};
/** A hit on a body that is already down: a pop up off the floor, GMod punt style. */
export const REPUNT: PuntOptions = { local: 7, body: 2.6, lift: 5.2, sigma: 0.3 };

/**
 * Along the click ray, flattened, with the depth share cut and a glancing sideways share from
 * where on the body the click landed (`across`, −1 left edge … 1 right edge on screen), so he
 * tumbles across the stage instead of shrinking into it.
 */
export function puntDirection(ray: Vector3, across: number, out = new Vector3()) {
  out.set(ray.x, 0, ray.z * 0.75);
  out.normalize();
  out.x -= across * 0.6;
  return out.normalize();
}

// ==================================================================== dissolve

/**
 * Burn-away for the respawn, in the spirit of the Combine dissolver: a noise threshold in the
 * mesh's bind space (so the pattern sticks to the body), with a bright accent edge. Discard,
 * not alpha, so there is no sorting trouble on the skinned mesh.
 * Call once at load with agentRoot at the identity transform.
 */
export function makeDissolve(meshes: Mesh[], root: Object3D, edge: Color) {
  const unroot = new Matrix4();
  const uniforms = { uDissolve: { value: 0 }, uEdge: { value: edge }, uUnroot: { value: unroot } };
  for (const mesh of meshes) {
    const material = mesh.material as Material;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      // The skinned, posed position in his root's space: the pattern rides along with him and
      // holds still on a body lying still, which is all the dissolve needs.
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform mat4 uUnroot;\nvarying vec3 vBind;",
        )
        .replace(
          "#include <project_vertex>",
          "vBind = (uUnroot * modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
uniform float uDissolve;
uniform vec3 uEdge;
varying vec3 vBind;
float dHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float dNoise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dHash(i), dHash(i + vec3(1,0,0)), f.x), mix(dHash(i + vec3(0,1,0)), dHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(dHash(i + vec3(0,0,1)), dHash(i + vec3(1,0,1)), f.x), mix(dHash(i + vec3(0,1,1)), dHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`,
        )
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
float dN = 0.65 * dNoise(vBind * 9.0) + 0.35 * dNoise(vBind * 23.0);
// Burns from the feet up a little ahead of the noise, like a sweep.
float dT = dN * 0.8 + clamp(vBind.y / 2.0, 0.0, 1.0) * 0.2;
// dT spans about 0.2..0.8, so map the threshold over that range to keep the burn even in time.
float dCut = mix(0.18, 0.84, uDissolve);
if (uDissolve > 0.0 && dT < dCut) discard;`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
totalEmissiveRadiance += uEdge * 2.2 * step(0.001, uDissolve) * (1.0 - smoothstep(0.0, 0.05, dT - dCut));`,
        );
    };
    material.customProgramCacheKey = () => "cta-dissolve";
    material.needsUpdate = true;
  }
  return {
    set(value: number) {
      uniforms.uDissolve.value = value;
      if (value > 0) unroot.copy(root.matrixWorld).invert();
    },
  };
}
