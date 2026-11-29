import {
  type Bone,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Material,
  type Mesh,
  PerspectiveCamera,
  Plane,
  Quaternion,
  Raycaster,
  Scene,
  SRGBColorSpace,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/**
 * The agent who peeks in from the right edge of the story headline.
 *
 * Everything is procedural: the model ships without animations, so the pose is rebuilt every
 * frame from its rest pose by rotating bones about world-space axes (peek lean, breathing,
 * head look). World-space deltas keep the maths independent of the Valve skeleton's odd
 * local bone axes.
 */

/**
 * Meshopt-compressed (gltf-transform meshopt): about a third smaller over the wire than the
 * original, which lives in git history if it ever needs re-exporting.
 */
const MODEL_URL = "/assets/models/idf.glb";
/** Feet to crown in the source file's units. */
const MODEL_HEIGHT = 80;
const HEIGHT = 1.8;

const FOV = 30;
/** Close on his head and shoulders: his legs never enter the frame. */
const CAM_Y = 1.3;
const CAM_DIST = 1.6;

/**
 * He stands past the right edge of the frame and leans out from the feet, like peeking round
 * a corner: `peek` drives both how far he leans (`TILT`) and a slight step in (`STAND`).
 */
const STAND = { hidden: 0.9, shown: 0.74 };
const TILT = { hidden: -0.04, shown: 0.46 };
/** Body turned toward the headline on the left. */
const BODY_YAW = -0.42;
/** Total sideways lean at full peek (radians), spread over the spine. */
const LEAN = 0.36;
const SPINE_WEIGHTS = [0.3, 0.25, 0.25, 0.2];

/** Pointer counts as "active" for this long after it last moved; then he goes back to reading. */
const POINTER_IDLE_MS = 2500;
/** Look limits relative to the body (radians). */
const MAX_YAW = 1.1;
const MIN_PITCH = -0.45;
const MAX_PITCH = 0.55;

/** Spring for the peek amount: just under critical damping, so he leans out in one smooth move. */
const SPRING_K = 90;
const SPRING_C = 18;

/**
 * Click = a punch. Each body part takes the hit differently; the reaction is an angular kick
 * into an underdamped spring, so he snaps, wobbles and settles back on his own.
 */
type Part = "head" | "chest" | "gut" | "groin";
/** Hit zones: bone, lift above the bone (world units), radius. */
const ZONES: Record<Part, { lift: number; r: number }> = {
  head: { lift: 0.08, r: 0.14 },
  chest: { lift: -0.06, r: 0.22 },
  gut: { lift: 0, r: 0.16 },
  groin: { lift: -0.07, r: 0.15 },
};
/** Groin shot: doubles over and covers up for a beat, then straightens out. Seconds. */
const GROIN_IN = 0.12;
const GROIN_HOLD = 1.1;
const GROIN_OUT = 0.8;
/** How the punch spreads over the spine (pelvis → chest) and over neck → head. */
const TORSO_WEIGHTS = [0.2, 0.25, 0.25, 0.3];
const NECK_SHARE = 0.35;

/**
 * Arm poses as segment directions in his own frame (x = outward, y = up, z = forward), plus a
 * forearm twist that rolls the palm. They're re-aimed every frame, so the spine lean can't
 * swing a hand into his hips.
 */
type ArmPose = { upper: Vector3; fore: Vector3; twist: number };
const armPose = (
  upper: [number, number, number],
  fore: [number, number, number],
  twist: number,
): ArmPose => ({
  upper: new Vector3(...upper).normalize(),
  fore: new Vector3(...fore).normalize(),
  twist,
});
/** The arm on the headline side: hangs relaxed by his side. */
const NEAR_ARM = armPose([0.2, -1, -0.02], [0.12, -1, 0.15], 0.6);
/** The arm behind him, mostly hidden: hangs loose. */
const FAR_ARM = armPose([0.3, -1, 0.05], [0.15, -1, 0.35], 0);
/** Both hands after a groin shot. */
const COVER_ARM = armPose([-0.05, -1, 0.45], [-0.75, -0.55, 0.45], 2.4);
/** How much the arms ride along with the chest (punches, lean) versus hanging plumb. */
const ARM_FOLLOW = 0.6;
/** Loose fist: radians per finger joint. */
const FINGER_CURL = 0.75;

const UP = new Vector3(0, 1, 0);

export type PeekSceneOptions = {
  /** Sized box the canvas fills; also the element whose visibility drives the render loop. */
  box: HTMLElement;
  canvas: HTMLCanvasElement;
  /** What he reads when the pointer is idle (the headline). */
  gaze: () => HTMLElement | null;
  /** Camera height; defaults to CAM_Y. Higher frames him lower in the box. */
  camY?: number;
  /** Gets `cursor: pointer` while the pointer is over him. */
  cursorHost: HTMLElement;
  onReady: () => void;
};

export type PeekScene = { dispose: () => void };

type Rig = {
  spine: Bone[];
  neck: Bone;
  head: Bone;
  arms: { upper: Bone; fore: Bone; hand: Bone; out: number }[];
  pelvis: Bone;
  /** Chest orientation in the rest pose, so the arms can follow how far it has turned. */
  chestRest: Quaternion;
  rest: Map<Bone, Quaternion>;
};

/** Critically-ish damped 3D spring around zero; `value` is a rotation vector or an offset. */
function spring(k: number, c: number, max: number) {
  const value = new Vector3();
  const vel = new Vector3();
  return {
    value,
    kick: (v: Vector3) => vel.add(v),
    step(dt: number) {
      const n = Math.max(1, Math.ceil(dt * 240));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        vel.addScaledVector(value, -k * h).multiplyScalar(1 - Math.min(1, c * h));
        value.addScaledVector(vel, h);
      }
      if (value.length() > max) value.setLength(max);
    },
  };
}

const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const damp = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));

const _qParent = new Quaternion();
const _axis = new Vector3();
const _qDelta = new Quaternion();
const _qTmp = new Quaternion();

/** Rotate a bone by `delta`, expressed in world space: local' = P⁻¹ · delta · P · local. */
function rotateWorld(bone: Bone, delta: Quaternion) {
  if (bone.parent) bone.parent.getWorldQuaternion(_qParent);
  else _qParent.identity();
  _qTmp.copy(_qParent).invert().multiply(delta).multiply(_qParent);
  bone.quaternion.premultiply(_qTmp);
  bone.updateMatrixWorld(true);
}
function rotateWorldAxis(bone: Bone, axis: Vector3, angle: number) {
  if (angle === 0) return;
  rotateWorld(bone, _qDelta.setFromAxisAngle(axis, angle));
}
/** Apply a share of a world rotation vector (axis × angle). */
function rotateWorldVec(bone: Bone, rot: Vector3, share: number) {
  const angle = rot.length();
  if (angle < 1e-5) return;
  rotateWorldAxis(bone, _axis.copy(rot).divideScalar(angle), angle * share);
}

const _a = new Vector3();
const _b = new Vector3();
const _want = new Vector3();
const _qAim = new Quaternion();
/** Turn `bone` so the segment to `child` points along `dir` (world), by `amount` of the way. */
function aimSegment(bone: Bone, child: Bone, dir: Vector3, amount: number) {
  bone.getWorldPosition(_a);
  child.getWorldPosition(_b);
  const cur = _b.sub(_a).normalize();
  _qAim.setFromUnitVectors(cur, _want.copy(dir));
  _qAim.slerp(_qDelta.identity(), 1 - amount);
  rotateWorld(bone, _qAim);
}

export function mountPeekScene({
  box,
  canvas,
  gaze,
  cursorHost,
  onReady,
  camY = CAM_Y,
}: PeekSceneOptions): PeekScene {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let disposed = false;

  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 20);
  camera.position.set(0, camY, CAM_DIST);
  camera.lookAt(0, camY - 0.04, 0);

  // Key light from the headline's side, a soft fill, and an accent rim from behind the edge.
  const accent = getComputedStyle(box).getPropertyValue("--inv-accent").trim() || "#00ff88";
  scene.add(new HemisphereLight(0xffffff, 0x3a3a36, 1.5));
  const key = new DirectionalLight(0xffffff, 2.4);
  key.position.set(-2, 2.6, 2.4);
  const rim = new DirectionalLight(new Color(accent), 4);
  rim.position.set(2.2, 2, -1.6);
  scene.add(key, rim);

  const root = new Group();
  root.rotation.y = BODY_YAW;
  scene.add(root);

  let rig: Rig | null = null;

  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(
    MODEL_URL,
    (gltf) => {
      if (disposed) return;
      const model = gltf.scene;
      model.scale.setScalar(HEIGHT / MODEL_HEIGHT);
      root.add(model);
      model.traverse((o) => {
        if ((o as Mesh).isMesh) o.frustumCulled = false; // bones move him past his bind bounds
      });

      // glTF node names lose their dots on load: "ValveBiped.Bip01_Head1" → "ValveBipedBip01_Head1".
      const bones: Bone[] = [];
      model.traverse((o) => {
        if ((o as Bone).isBone) bones.push(o as Bone);
      });
      const bone = (part: string) => {
        const hit = bones.find((b) => b.name.includes(`Bip01_${part}_`));
        if (!hit) throw new Error(`peekScene: bone ${part} not found`);
        return hit;
      };

      // The rest pose is an A-pose; pose() hangs the arms every frame.

      const next: Rig = {
        spine: ["Spine", "Spine1", "Spine2", "Spine4"].map(bone),
        neck: bone("Neck1"),
        head: bone("Head1"),
        // The model's left side is +x in its own frame.
        arms: [
          { upper: bone("L_UpperArm"), fore: bone("L_Forearm"), hand: bone("L_Hand"), out: 1 },
          { upper: bone("R_UpperArm"), fore: bone("R_Forearm"), hand: bone("R_Hand"), out: -1 },
        ],
        pelvis: bone("Pelvis"),
        chestRest: new Quaternion(),
        rest: new Map(),
      };
      const posed = [
        ...next.spine,
        next.neck,
        next.head,
        ...next.arms.flatMap((a) => [a.upper, a.fore, a.hand]),
      ];
      for (const b of posed) next.rest.set(b, b.quaternion.clone());
      root.updateMatrixWorld(true);
      next.spine[3]?.getWorldQuaternion(next.chestRest);

      // The source hands are flat and open; curl the fingers once into a loose fist. They're
      // never posed again, so this sticks.
      for (const side of ["L", "R"]) {
        const knuckle = new Vector3();
        const f1 = bone(`${side}_Finger1`).getWorldPosition(new Vector3());
        bone(`${side}_Finger2`).getWorldPosition(knuckle).sub(f1).normalize();
        const sign = side === "L" ? 1 : -1;
        for (const name of ["Finger1", "Finger11", "Finger12", "Finger2", "Finger21", "Finger22"])
          rotateWorldAxis(bone(`${side}_${name}`), knuckle, FINGER_CURL * sign);
        rotateWorldAxis(bone(`${side}_Finger01`), knuckle, FINGER_CURL * 0.5 * sign);
      }
      rig = next;
      pose(0, 0);
      renderer.render(scene, camera);
      onReady();
    },
    undefined,
    () => {
      // Decorative: if the model can't load, the headline stands on its own.
    },
  );

  // ----- input -----

  const pointer = { x: 0, y: 0, at: -Infinity };
  const onMove = (e: PointerEvent) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.at = performance.now();
    if (grab && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) > 6) grab.moved = true;
  };
  /** Click and hold to grab him and yank him around; a quick click is still a punch. */
  let grab: { part: Part; x: number; y: number; at: number; moved: boolean } | null = null;
  let suppressClick = false;
  const onDown = (e: PointerEvent) => {
    // Touch drags scroll the page; a tap is still a punch (via click).
    if (reduced || e.button !== 0 || e.pointerType === "touch") return;
    const hit = hitTest(e.clientX, e.clientY);
    if (!hit) return;
    // Stops the text underneath from starting a selection.
    e.preventDefault();
    grab = { part: hit.part, x: e.clientX, y: e.clientY, at: performance.now(), moved: false };
  };
  const onUp = () => {
    if (!grab) return;
    // Held or dragged: it was a yank, so the click that follows isn't a punch.
    suppressClick = grab.moved || performance.now() - grab.at > 280;
    letGo();
    grab = null;
  };
  const onClick = (e: MouseEvent) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    if (reduced) return;
    const hit = hitTest(e.clientX, e.clientY);
    if (hit) punch(hit.part, hit.dx, hit.dy);
  };
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("pointerdown", onDown);
  addEventListener("pointerup", onUp);
  addEventListener("pointercancel", onUp);
  addEventListener("click", onClick);

  const _p = new Vector3();
  /**
   * Which part the point lands on (screen-space circles), plus where on it: dx/dy in -1..1
   * from the part's centre, +x to screen right, +y up.
   */
  function hitTest(x: number, y: number) {
    if (!rig || peek < 0.4) return null;
    const rect = canvas.getBoundingClientRect();
    const bones = { head: rig.head, chest: rig.spine[3], gut: rig.spine[1], groin: rig.pelvis };
    let best: { part: Part; dx: number; dy: number; d: number } | null = null;
    for (const part of Object.keys(ZONES) as Part[]) {
      const zone = ZONES[part];
      const b = bones[part];
      if (!b) continue;
      b.getWorldPosition(_p);
      _p.y += zone.lift;
      // Radius in pixels at the bone's own depth.
      const r =
        (zone.r * rect.height) /
        (2 * _p.distanceTo(camera.position) * Math.tan((FOV * Math.PI) / 360));
      _p.project(camera);
      const dx = (x - (rect.left + ((_p.x + 1) / 2) * rect.width)) / r;
      const dy = -(y - (rect.top + ((1 - _p.y) / 2) * rect.height)) / r;
      const d = Math.hypot(dx, dy);
      if (d < 1 && (!best || d < best.d)) best = { part, dx, dy, d };
    }
    return best;
  }

  // Reaction springs: torso and head rotations (world rotation vectors) and a body shove.
  const torsoRot = spring(55, 7, 0.75);
  const headRot = spring(120, 9, 1.1);
  const shove = spring(45, 8, 0.6);

  /**
   * Yank: how far (world units, rubber-banded) and how the body takes it, per grabbed part.
   * The head bends him over more than it moves him; the hips drag his whole body along.
   */
  const pull = new Vector3();
  const YANK: Record<Part, { move: number; bend: number; neck: number }> = {
    head: { move: 0.35, bend: 1, neck: 0.55 },
    chest: { move: 0.55, bend: 0.7, neck: 0.15 },
    gut: { move: 0.7, bend: 0.4, neck: 0 },
    groin: { move: 0.8, bend: 0.25, neck: 0 },
  };
  /**
   * Max reach of a yank; the further you drag, the harder he resists. Small enough that even a
   * full pull toward the headline keeps his head inside his own canvas (it clipped at 0.55).
   */
  const REACH = 0.3;
  const yankPart = (): Part => grab?.part ?? lastYank;
  let lastYank: Part = "chest";
  /** Tilt (world rotation vector) for a pull: bends his top toward it. */
  const bendFor = (v: Vector3, k: number, out: Vector3) => out.set(v.z * k, 0, -v.x * k);
  const _bend = new Vector3();
  /** On release, hand the pull to the reaction springs so he snaps back and wobbles. */
  function letGo() {
    const y = YANK[yankPart()];
    shove.value.addScaledVector(pull, y.move);
    torsoRot.value.add(bendFor(pull, y.bend, _bend));
    headRot.value.add(bendFor(pull, y.neck, _bend));
    lastYank = yankPart();
    pull.set(0, 0, 0);
  }
  let groinAt = -Infinity;
  /** Follow-up kicks, e.g. a dazed head shake after a head shot. */
  const queued: { at: number; target: ReturnType<typeof spring>; kick: Vector3 }[] = [];

  /**
   * World axes, seen from the camera: rotating -x tips the top away from you, +y turns his
   * front's right side away, +z tips the top to the left. The punch lands into the screen.
   */
  function punch(part: Part, dx: number, dy: number) {
    const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
    const now = performance.now();
    // Every punch knocks him part way back behind the edge; the peek spring brings him out again.
    peekVel -= { head: 2.6, chest: 2.2, gut: 1.4, groin: 1 }[part];
    if (part === "head") {
      // Snaps back (harder on the chin), turns away from the fist, torso barely moves.
      headRot.kick(v(-(7 + 5 * Math.max(0, -dy)), dx * 7, dx * 3));
      torsoRot.kick(v(-1.2, dx * 1.2, 0));
      shove.kick(v(dx * 0.2, 0, -0.5));
      // Dazed: shakes it off.
      const dir = dx >= 0 ? 1 : -1;
      queued.push({ at: now + 450, target: headRot, kick: v(0, -dir * 3, 0) });
      queued.push({ at: now + 620, target: headRot, kick: v(0, dir * 3.5, 0) });
      queued.push({ at: now + 790, target: headRot, kick: v(0, -dir * 2, 0) });
    } else if (part === "chest") {
      // Knocked back; off-centre hits (shoulders) spin him. The head lags behind: whiplash.
      torsoRot.kick(v(-(3.2 + 1.5 * Math.max(0, dy)), dx * 5, dx * 1.2));
      headRot.kick(v(3.5, -dx * 2, 0));
      shove.kick(v(dx * 0.3, 0, -0.9));
    } else if (part === "groin") {
      // A sharp flinch, then he hunches over, sags back toward the edge and winces
      // (the hold is driven by `groinAt` in pose()).
      groinAt = now;
      torsoRot.kick(v(1.4, dx * 0.8, 0));
      headRot.kick(v(1.8, 0, 0));
    } else {
      // Winded: hips shoved back, folds forward over the fist, head drops.
      torsoRot.kick(v(4.5, dx * 2, 0));
      headRot.kick(v(4, 0, 0));
      shove.kick(v(0, -0.3, -1));
      // Then straightens up with a breath.
      queued.push({ at: now + 650, target: torsoRot, kick: v(-1.5, 0, 0) });
    }
  }

  // ----- pose -----

  let peek = 0;
  let peekVel = 0;
  let lookYaw = 0;
  let lookPitch = 0;
  let hovering = "";

  const raycaster = new Raycaster();
  const lookPlane = new Plane(new Vector3(0, 0, 1), -0.8); // z = 0.8, between him and the camera
  const ndc = new Vector2();
  const forward = new Vector3();
  const side = new Vector3();
  const headPos = new Vector3();
  const target = new Vector3();
  const _dir = new Vector3();
  const _blend = new Vector3();
  const _qChest = new Quaternion();

  /** Screen point → point on the look plane. */
  function screenToWorld(x: number, y: number, rect: DOMRect, out: Vector3) {
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.ray.intersectPlane(lookPlane, out);
  }

  function pose(time: number, dt: number) {
    if (!rig) return;
    const rect = canvas.getBoundingClientRect();
    const now = performance.now();

    // How far he's out: in view while the headline sits in the middle band of the viewport.
    const headline = gaze();
    let want = 0;
    if (headline) {
      const r = headline.getBoundingClientRect();
      const t = (r.top + r.height * 0.4) / innerHeight;
      want = smoothstep(-0.1, 0.15, t) * (1 - smoothstep(0.7, 0.95, t));
    }
    // Groin shot: 0 → 1 as he hunches over, held while he winces, then back to 0.
    const sinceGroin = (now - groinAt) / 1000;
    const hurt =
      smoothstep(0, GROIN_IN, sinceGroin) *
      (1 - smoothstep(GROIN_HOLD, GROIN_HOLD + GROIN_OUT, sinceGroin));
    // Hurting, he sags part way back behind the edge.
    want *= 1 - 0.3 * hurt;
    if (reduced) {
      peek = want;
      peekVel = 0;
    } else {
      const step = Math.min(dt, 1 / 30);
      peekVel += (SPRING_K * (want - peek) - SPRING_C * peekVel) * step;
      peek += peekVel * step;
    }

    for (let i = queued.length - 1; i >= 0; i--) {
      const q = queued[i];
      if (q && q.at <= now) {
        q.target.kick(q.kick);
        queued.splice(i, 1);
      }
    }
    if (dt) {
      torsoRot.step(dt);
      headRot.step(dt);
      shove.step(dt);
    }

    // Yank: follow the held pointer, rubber-banded to REACH.
    if (grab) {
      const pxPerUnit = rect.height / (2 * CAM_DIST * Math.tan((FOV * Math.PI) / 360));
      const dx = (pointer.x - grab.x) / pxPerUnit;
      const dy = -(pointer.y - grab.y) / pxPerUnit;
      const len = Math.hypot(dx, dy);
      const k = len > 1e-6 ? (REACH * len) / (REACH + len) / len : 0;
      const follow = 1 - Math.exp(-22 * (dt || 1 / 60));
      pull.x += (dx * k - pull.x) * follow;
      pull.y += (dy * k - pull.y) * follow;
    }
    const yank = YANK[yankPart()];

    for (const [b, q] of rig.rest) b.quaternion.copy(q);
    const roll = TILT.hidden + (TILT.shown - TILT.hidden) * peek;
    root.rotation.z = roll;
    root.position.set(
      STAND.hidden + (STAND.shown - STAND.hidden) * peek + shove.value.x + pull.x * yank.move,
      shove.value.y + pull.y * yank.move,
      shove.value.z,
    );
    root.updateMatrixWorld(true);

    forward.set(Math.sin(BODY_YAW), 0, Math.cos(BODY_YAW));
    // His own pitch axis (positive = tip back), including the peek tilt.
    side.set(-1, 0, 0).applyQuaternion(root.quaternion);

    // Lean out from behind the edge, with a slow idle sway and breathing.
    const sway = reduced ? 0 : Math.sin(time * 0.9) * 0.025;
    const lean = LEAN * peek + sway * peek;
    rig.spine.forEach((b, i) => {
      rotateWorldAxis(b, forward, lean * (SPINE_WEIGHTS[i] ?? 0));
      rotateWorldVec(b, torsoRot.value, TORSO_WEIGHTS[i] ?? 0);
      if (grab) rotateWorldVec(b, bendFor(pull, yank.bend, _bend), TORSO_WEIGHTS[i] ?? 0);
    });
    if (!reduced) rotateWorldAxis(rig.spine[2] as Bone, side, Math.sin(time * 1.7) * 0.018);
    if (hurt > 0) {
      // Hunched over the hit, mostly from the chest, with a small shaky tremble.
      const tremble = Math.sin(time * 31) * 0.012 * hurt;
      rig.spine.forEach((b, i) => {
        rotateWorldAxis(b, side, -(0.42 * hurt + tremble) * (TORSO_WEIGHTS[i] ?? 0));
      });
    }

    // Hovering him counts as attention too, so he keeps eye contact while you hover.
    const over = !reduced && (!!grab || (pointer.at > 0 && hitTest(pointer.x, pointer.y) !== null));
    const cursor = grab ? "grabbing" : over ? "grab" : "";
    if (cursor !== hovering) {
      hovering = cursor;
      cursorHost.style.cursor = cursor;
    }

    // Look at the pointer while it's moving, otherwise read along the headline.
    const pointerLive = (over || now - pointer.at < POINTER_IDLE_MS) && hurt < 0.5;
    let aimed = false;
    if (pointerLive) aimed = !!screenToWorld(pointer.x, pointer.y, rect, target);
    if (!aimed && headline) {
      const r = headline.getBoundingClientRect();
      const scan = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(time * 0.45);
      aimed = !!screenToWorld(
        r.left + r.width * (0.12 + 0.4 * scan),
        r.top + r.height * 0.42,
        rect,
        target,
      );
    }

    let yawGoal = 0;
    let pitchGoal = 0;
    if (aimed) {
      rig.head.getWorldPosition(headPos);
      const d = target.sub(headPos);
      yawGoal = Math.atan2(d.x, d.z) - BODY_YAW;
      pitchGoal = Math.atan2(d.y, Math.hypot(d.x, d.z));
      yawGoal = Math.max(-MAX_YAW, Math.min(MAX_YAW, yawGoal));
      pitchGoal = Math.max(MIN_PITCH, Math.min(MAX_PITCH, pitchGoal));
    }
    const rate = pointerLive ? 9 : 3.5;
    lookYaw = dt ? damp(lookYaw, yawGoal, rate, dt) : yawGoal;
    lookPitch = dt ? damp(lookPitch, pitchGoal, rate, dt) : pitchGoal;

    // Head drops and he winces, shaking it slowly.
    // (Guarded: before the first hit sinceGroin is Infinity, and sin(Infinity) is NaN.)
    const wince = hurt > 0 ? Math.sin(sinceGroin * 7) * 0.12 * hurt : 0;
    const yaw = lookYaw * (1 - hurt) + wince;
    const pitch = lookPitch * (1 - hurt) - 0.32 * hurt;
    rotateWorldAxis(rig.spine[3], UP, yaw * 0.15);
    rotateWorldAxis(rig.neck, UP, yaw * 0.35);
    rotateWorldAxis(rig.head, UP, yaw * 0.5);
    forward.set(Math.sin(BODY_YAW + yaw), 0, Math.cos(BODY_YAW + yaw));
    side.crossVectors(forward, UP).normalize();
    rotateWorldAxis(rig.neck, side, pitch * 0.4);
    rotateWorldAxis(rig.head, side, pitch * 0.6);
    // Keep his eyes closer to level than his lean, the way people peek.
    rotateWorldAxis(rig.neck, forward, -(lean + roll) * 0.2);
    rotateWorldAxis(rig.head, forward, -(lean + roll) * 0.3);
    if (grab) rotateWorldVec(rig.neck, bendFor(pull, yank.neck, _bend), 1);
    rotateWorldVec(rig.neck, headRot.value, NECK_SHARE);
    rotateWorldVec(rig.head, headRot.value, 1 - NECK_SHARE);

    // Arms last, once the torso is placed. Directions are built in his rest frame, then turned
    // part of the way with the chest so punches and the lean carry the arms along.
    rig.spine[3]?.getWorldQuaternion(_qChest);
    _qChest.multiply(_qTmp.copy(rig.chestRest).invert());
    _qChest.slerp(_qDelta.identity(), 1 - ARM_FOLLOW);
    const outX = Math.cos(BODY_YAW);
    const outZ = -Math.sin(BODY_YAW);
    const fwdX = Math.sin(BODY_YAW);
    const fwdZ = Math.cos(BODY_YAW);
    const toWorld = (from: Vector3, to: Vector3, out: number, extra: number) => {
      _blend.lerpVectors(from, to, hurt * 0.75);
      const x = (_blend.x + extra) * out;
      return _dir
        .set(x * outX + _blend.z * fwdX, _blend.y, x * outZ + _blend.z * fwdZ)
        .normalize()
        .applyQuaternion(_qChest);
    };
    for (const arm of rig.arms) {
      const near = arm.out < 0;
      const base = near ? NEAR_ARM : FAR_ARM;
      // The lean carries the far shoulder out over his hips; swing that arm wider to clear them.
      const extra = near ? 0 : Math.max(0, lean) * 0.9 * (1 - hurt);
      aimSegment(arm.upper, arm.fore, toWorld(base.upper, COVER_ARM.upper, arm.out, extra), 1);
      const fore = toWorld(base.fore, COVER_ARM.fore, arm.out, extra);
      aimSegment(arm.fore, arm.hand, fore, 1);
      const twist = base.twist + (COVER_ARM.twist - base.twist) * hurt;
      rotateWorldAxis(arm.fore, fore, twist * arm.out);
    }
  }

  // ----- loop, only while the box is near the viewport -----

  let raf = 0;
  let last = 0;
  let start = 0;
  const frame = (t: number) => {
    raf = requestAnimationFrame(frame);
    if (!start) start = t;
    const dt = last ? Math.min((t - last) / 1000, 0.1) : 0;
    last = t;
    pose((t - start) / 1000, dt);
    renderer.render(scene, camera);
  };
  const io = new IntersectionObserver(
    ([entry]) => {
      cancelAnimationFrame(raf);
      last = 0;
      if (entry?.isIntersecting) raf = requestAnimationFrame(frame);
    },
    { rootMargin: "100px 0px" },
  );
  io.observe(box);

  const resize = () => {
    const { width, height } = box.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(box);
  resize();

  return {
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerdown", onDown);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onUp);
      removeEventListener("click", onClick);
      cursorHost.style.cursor = "";
      scene.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Material[];
        for (const m of mats) {
          for (const v of Object.values(m)) if ((v as Texture)?.isTexture) (v as Texture).dispose();
          m.dispose();
        }
      });
      renderer.dispose();
    },
  };
}
