import {
  type AnimationAction,
  AnimationClip,
  AnimationMixer,
  type Bone,
  LoopOnce,
  LoopRepeat,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";
import { type BhopMotion, HOP_SPEED, LANDING } from "@/lib/ctaBhop";
import { clamp, damp, rotateWorldAxis, rotateWorldVec, smoothstep, spring } from "@/lib/rig";

const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, 1);
const SIDE = new Vector3(1, 0, 0);

/** Ground speed thresholds (m/s) for blending walk -> run and scaling clip playback. */
const WALK_REF = 0.88;
const RUN_REF = 1.35;
const CROUCH_WALK_REF = 0.52;
/** Split point along a bhop arc (0..1) where takeoff hands off to airborne. */
const JUMP_SPLIT = 0.48;
/** Start `knife_jump_start` where the boot soles leave the floor (avoids the -20cm pre-launch toe plunge). */
const JUMP_TAKEOFF_T = 0.14;
/** Quick-draw lead-in before knife slashes so the Karambit is visibly drawn before the swing starts. */
const KNIFE_DRAW_LEAD = 0.18;
/** Post-swing holster blend back to the M4A1-S so the rifle never pops in mid-swing. */
const KNIFE_HOLSTER_OUT = 0.22;
/** Peak recoil frame in Valve's `rifle_fire` clip (0.033s at 30fps). */
const RIFLE_FIRE_PEAK_T = 0.033;
/** Gaze & rifle aim limits (rad) and follow rate (1/s). */
const GAZE_YAW = 1.25;
const GAZE_KNEE = 0.85;
const TORSO_AIM_YAW = 0.78;
const GAZE_PITCH = 0.62;
const GAZE_RATE = 9.5;
/** Lower-body bones kept from CS2 `turn_l`/`turn_r` while preserving rifle stance on the upper body. */
const LOWER_BONE = /^(pelvis|leg_upper_|leg_lower_|ankle_|ball_)/;
/** Horizontal acceleration cap (m/s²) and velocity smoothing rate (1/s) for jiggle & sway. */
const MAX_ACCEL = 14;
const VELOCITY_RATE = 14;

/** Idle acts between runs: reload M4A1-S, quick-switch Karambit, knife the ground, slash slime, or glare. */
export type CtaGesture = "reload" | "knife" | "knife_ground" | "knife_attack" | "annoyed";
export type CtaWeapon = "rifle" | "knife";
export type CtaAimMode = "slime" | "cursor" | "glare";
export type CtaHit = "head" | "chest" | "gut" | "groin" | "leg";

const STILL: BhopMotion = {
  phase: "idle",
  groundSpeed: 0,
  tuck: 0,
  crouch: 0,
  crouching: false,
  lean: 0,
  roll: 0,
  air: 0,
  airborne: false,
  flight: 0,
  windup: 0,
  push: 0,
  walk: 0,
  turning: 0,
  final: false,
  takeoffs: 0,
  bounces: 0,
  landings: 0,
  reentries: 0,
  landing: { x: 0, z: 0, facing: 0, strafe: 1 },
};

/** Pouches, the back pouch and the thigh holster are CS2 jiggle bones: they hang on springs. */
const JIGGLES = [
  { name: "jiggle_front_micropouches", gain: 0.008, flap: 0.03, max: 0.075 },
  { name: "jiggle_front_pouch_01", gain: 0.01, flap: 0.04, max: 0.085 },
  { name: "jiggle_front_pouch_02", gain: 0.01, flap: 0.04, max: 0.085 },
  { name: "jiggle_back_micropouches", gain: 0.008, flap: 0.028, max: 0.075 },
  { name: "jiggle_holster", gain: 0.003, flap: 0.015, max: 0.035 },
] as const;

type ClipKey =
  | "idle"
  | "walk"
  | "run"
  | "crouch_idle"
  | "crouch_walk"
  | "airborne"
  | "land"
  | "reload"
  | "rifle_fire"
  | "knife_idle"
  | "knife_walk"
  | "knife_run"
  | "knife_crouch_idle"
  | "knife_crouch_walk"
  | "knife_jump_start"
  | "knife_airborne"
  | "knife_land"
  | "knife_deploy"
  | "knife_slash"
  | "knife_slash_b"
  | "knife_stab"
  | "turn_l"
  | "turn_r";

const CLIP_KEYS: readonly ClipKey[] = [
  "idle",
  "walk",
  "run",
  "crouch_idle",
  "crouch_walk",
  "airborne",
  "land",
  "reload",
  "rifle_fire",
  "knife_idle",
  "knife_walk",
  "knife_run",
  "knife_crouch_idle",
  "knife_crouch_walk",
  "knife_jump_start",
  "knife_airborne",
  "knife_land",
  "knife_deploy",
  "knife_slash",
  "knife_slash_b",
  "knife_stab",
  "turn_l",
  "turn_r",
];

const KNIFE_CLIPS: readonly ClipKey[] = [
  "knife_idle",
  "knife_walk",
  "knife_run",
  "knife_crouch_idle",
  "knife_crouch_walk",
  "knife_jump_start",
  "knife_airborne",
  "knife_land",
  "knife_deploy",
  "knife_slash",
  "knife_slash_b",
  "knife_stab",
];

const SCRUBBED = new Set<ClipKey>([
  "airborne",
  "land",
  "reload",
  "rifle_fire",
  "knife_jump_start",
  "knife_airborne",
  "knife_land",
  "knife_deploy",
  "knife_slash",
  "knife_slash_b",
  "knife_stab",
]);

function makeSprings() {
  return {
    sway: spring(95, 13, 0.14),
    nod: spring(160, 15, 0.22),
    jiggles: JIGGLES.map(({ max }) => spring(170, 12, max)),
  };
}

function softLimit(value: number, knee: number, max: number) {
  const size = Math.abs(value);
  if (size <= knee) return value;
  return Math.sign(value) * (knee + (max - knee) * Math.tanh((size - knee) / (max - knee)));
}

export function makeCtaIdle(
  bone: (name: string) => Bone,
  root: Object3D,
  model: Object3D,
  clips: AnimationClip[],
) {
  const pelvis = bone("pelvis");
  const waist = bone("spine_0");
  const chest = bone("spine_2");
  const neck = bone("neck_0");
  const head = bone("head_0");

  const mixer = new AnimationMixer(model);
  const clipByName = new Map(clips.map((clip) => [clip.name, clip]));
  const idleRefClip = clipByName.get("idle");
  const actions = {} as Record<ClipKey, AnimationAction>;
  const weights = {} as Record<ClipKey, number>;
  const targets = {} as Record<ClipKey, number>;

  for (const key of CLIP_KEYS) {
    let clip = clipByName.get(key) ?? idleRefClip;
    if (!clip) throw new Error(`ctaIdle: clip ${key} not found`);
    // Splice CS2 `turn_l`/`turn_r` lower-body foot-shuffle onto `idle`'s rifle upper body so
    // turning keeps the M4A1-S locked steady while his boots shuffle naturally underneath.
    if ((key === "turn_l" || key === "turn_r") && idleRefClip && clip !== idleRefClip) {
      const lowerTracks = clip.tracks.filter((t) => LOWER_BONE.test(t.name.toLowerCase()));
      const upperTracks = idleRefClip.tracks.filter((t) => !LOWER_BONE.test(t.name.toLowerCase()));
      clip = new AnimationClip(key, clip.duration, [...lowerTracks, ...upperTracks]);
    }
    const action = mixer.clipAction(clip);
    action.setLoop(SCRUBBED.has(key) ? LoopOnce : LoopRepeat, SCRUBBED.has(key) ? 1 : Infinity);
    action.clampWhenFinished = true;
    action.enabled = true;
    action.setEffectiveWeight(key === "idle" ? 1 : 0);
    action.play();
    if (SCRUBBED.has(key)) action.paused = true;
    actions[key] = action;
    weights[key] = key === "idle" ? 1 : 0;
    targets[key] = key === "idle" ? 1 : 0;
  }

  const airStandDur = actions.airborne.getClip().duration;
  const landDur = actions.land.getClip().duration;
  const reloadDur = actions.reload.getClip().duration;
  const fireDur = actions.rifle_fire.getClip().duration;
  const knifeJumpDur = actions.knife_jump_start.getClip().duration;
  const knifeAirDur = actions.knife_airborne.getClip().duration;
  const knifeLandDur = actions.knife_land.getClip().duration;
  const knifeDeployDur = actions.knife_deploy.getClip().duration;
  const knifeSlashDur = actions.knife_slash.getClip().duration;
  const knifeSlashBDur = actions.knife_slash_b.getClip().duration;
  const knifeStabDur = actions.knife_stab.getClip().duration;

  const gestureDur: Record<CtaGesture, number> = {
    reload: reloadDur,
    knife: knifeDeployDur + 0.55,
    knife_ground: KNIFE_DRAW_LEAD + 1.38 + KNIFE_HOLSTER_OUT,
    knife_attack: KNIFE_DRAW_LEAD + knifeSlashDur * 0.72 + KNIFE_HOLSTER_OUT,
    annoyed: 1.65,
  };

  const jiggles = JIGGLES.map(({ name, gain, flap }) => ({
    joint: bone(name),
    gain,
    flap,
    last: new Vector3(),
    velocity: new Vector3(),
    primed: false,
  }));

  /**
   * Every bone modified procedurally after `mixer.update(dt)`.
   * Three.js PropertyMixer skips writing bones whose clip values did not change from the previous
   * frame, so we restore these to their last pure mixer pose before `mixer.update(dt)` and
   * re-snapshot right after.
   */
  const overlayBones: Bone[] = [waist, chest, neck, head, ...jiggles.map(({ joint }) => joint)];
  const savedMixerPose = overlayBones.map((b) => b.quaternion.clone());
  let poseSaved = false;

  const rootRotation = new Quaternion();
  const side = new Vector3();
  const forward = new Vector3();
  const target = new Vector3();
  const direction = new Vector3();
  const here = new Vector3();
  const lastRoot = new Vector3();
  const smoothed = new Vector3();
  const accel = new Vector3();
  const force = new Vector3();
  let springs = makeSprings();

  let primed = false;
  let lastFacing = root.rotation.y;
  let yawRate = 0;
  let frameTurn = 0;
  let yaw = 0;
  let pitch = 0;
  let yawVel = 0;
  let pitchVel = 0;
  let gesture: { kind: CtaGesture; at: number; useStab?: boolean; hitFired?: boolean } | undefined;
  let fireAt = -Infinity;
  let elapsedNow = 0;
  let seen: { takeoffs: number; bounces: number; landings: number; reentries: number } | undefined;
  let landAge = Infinity;
  let landWithKnife = false;
  let hopAir = false;
  let weapon: CtaWeapon = "rifle";
  let visibleWeapon: CtaWeapon = "rifle";
  let aimBlend = 1;
  let reloadElapsed = -1;
  let slashImpactPending = false;
  let rifleReadyNow = true;
  let fireKick = 0;

  function restoreMixerPose() {
    if (!poseSaved) return;
    for (let i = 0; i < overlayBones.length; i++) {
      const b = overlayBones[i];
      const q = savedMixerPose[i];
      if (b && q) b.quaternion.copy(q);
    }
  }

  function snapshotMixerPose() {
    for (let i = 0; i < overlayBones.length; i++) {
      const b = overlayBones[i];
      const q = savedMixerPose[i];
      if (b && q) q.copy(b.quaternion);
    }
    poseSaved = true;
  }

  function snapWeights(active: ClipKey) {
    for (const key of CLIP_KEYS) {
      const w = key === active ? 1 : 0;
      weights[key] = w;
      targets[key] = w;
      actions[key].setEffectiveWeight(w);
    }
  }

  function setFacing(facing: number) {
    root.rotation.y = facing;
    lastFacing = facing;
  }

  function startGesture(kind: CtaGesture, elapsed: number) {
    gesture = {
      kind,
      at: elapsed,
      useStab: kind === "knife_attack" && Math.random() < 0.35,
      hitFired: false,
    };
    if (kind === "reload") actions.reload.time = 0;
    if (kind === "knife" || kind === "knife_ground" || kind === "knife_attack") {
      actions.knife_deploy.time = 0;
    }
    if (kind === "knife_ground" || kind === "knife_attack") {
      actions.knife_slash.time = 0;
      actions.knife_slash_b.time = 0;
      actions.knife_stab.time = 0;
    }
  }

  /** Play Valve's `shoot_m4a1s` trigger-squeeze + recoil clip on the exact frame of the shot. */
  function fire(elapsed: number) {
    fireAt = elapsed;
    fireKick = 1;
    // Start directly on the recoil kick frame (0.033s) and snap clip weight so recoil never lags the flash.
    actions.rifle_fire.time = RIFLE_FIRE_PEAK_T;
    weights.rifle_fire = Math.max(weights.rifle_fire, 0.85);
    springs.sway.kick(direction.copy(side).multiplyScalar(-1.35));
    springs.nod.kick(direction.copy(side).multiplyScalar(-0.85));
  }

  function resync(keepGesture = false) {
    restoreMixerPose();
    springs = makeSprings();
    primed = false;
    seen = undefined;
    landAge = Infinity;
    landWithKnife = false;
    hopAir = false;
    weapon = "rifle";
    visibleWeapon = "rifle";
    aimBlend = 1;
    reloadElapsed = -1;
    fireAt = -Infinity;
    fireKick = 0;
    rifleReadyNow = true;
    slashImpactPending = false;
    if (!keepGesture) gesture = undefined;
    yawRate = 0;
    yawVel = 0;
    pitchVel = 0;
    for (const jiggle of jiggles) jiggle.primed = false;
    if (!keepGesture || gesture?.kind !== "reload") snapWeights("idle");
  }

  function setGround(_y: number) {
    // Clips ground the boots directly via standY measured in ctaScene.
  }

  function pose(
    elapsed: number,
    dt: number,
    lookAt: Vector3 | null,
    motion: BhopMotion = STILL,
    aimMode: CtaAimMode = "slime",
  ) {
    elapsedNow = elapsed;
    slashImpactPending = false;
    restoreMixerPose();

    root.getWorldQuaternion(rootRotation);
    side.copy(SIDE).applyQuaternion(rootRotation);
    forward.copy(FORWARD).applyQuaternion(rootRotation);
    const s = springs;

    root.getWorldPosition(here);
    accel.set(0, 0, 0);
    frameTurn = 0;
    if (dt > 0) {
      if (primed) {
        direction.subVectors(here, lastRoot).divideScalar(dt).setY(0);
        accel.copy(smoothed);
        smoothed.lerp(direction, 1 - Math.exp(-VELOCITY_RATE * dt));
        accel.subVectors(smoothed, accel).divideScalar(dt).clampLength(0, MAX_ACCEL);
        frameTurn = shortestAngle(lastFacing, root.rotation.y);
        yawRate = damp(yawRate, frameTurn / dt, 12, dt);
      } else smoothed.set(0, 0, 0);
      primed = true;
      lastRoot.copy(here);
      lastFacing = root.rotation.y;
    }

    if (!seen) {
      seen = {
        takeoffs: motion.takeoffs,
        bounces: motion.bounces,
        landings: motion.landings,
        reentries: motion.reentries,
      };
    }
    let jolt = 0;
    const reentered = motion.reentries !== seen.reentries;
    if (reentered) {
      // Off-screen re-entry teleports root to the opposite/far edge: reset velocity & springs so
      // he glides cleanly into frame already in mid-air Karambit pose (zero rifle flash or whip).
      springs = makeSprings();
      primed = false;
      smoothed.set(0, 0, 0);
      accel.set(0, 0, 0);
      lastRoot.copy(here);
      lastFacing = root.rotation.y;
      yawRate = 0;
      frameTurn = 0;
      yaw = 0;
      pitch = 0;
      yawVel = 0;
      pitchVel = 0;
      fireAt = -Infinity;
      fireKick = 0;
      reloadElapsed = -1;
      gesture = undefined;
      landAge = Infinity;
      landWithKnife = false;
      hopAir = true;
      weapon = "knife";
      visibleWeapon = "knife";
      for (const jiggle of jiggles) jiggle.primed = false;
      actions.knife_jump_start.time = JUMP_TAKEOFF_T;
      snapWeights("knife_jump_start");
    } else if (motion.takeoffs !== seen.takeoffs) {
      jolt += HOP_SPEED;
      hopAir = true;
      landAge = Infinity;
      gesture = undefined;
      actions.knife_jump_start.time = JUMP_TAKEOFF_T;
    }
    if (!reentered && motion.bounces !== seen.bounces) {
      jolt += HOP_SPEED;
      hopAir = true;
      // On bounce, knife_jump_start faded out to ~0 during the previous descent, so resetting it
      // to takeoff time here lets it cross-fade smoothly over knife_airborne with zero knee snap.
      actions.knife_jump_start.time = JUMP_TAKEOFF_T;
    }
    if (!reentered && motion.landings !== seen.landings) {
      jolt += HOP_SPEED;
      landWithKnife = hopAir;
      hopAir = false;
      landAge = 0;
      actions.land.time = 0;
      actions.knife_land.time = 0;
    }
    seen.takeoffs = motion.takeoffs;
    seen.bounces = motion.bounces;
    seen.landings = motion.landings;
    seen.reentries = motion.reentries;

    if (jolt) {
      s.nod.kick(direction.copy(side).multiplyScalar(jolt * 0.14));
      s.sway.kick(direction.copy(side).multiplyScalar(jolt * 0.06));
      for (const [i, jiggle] of jiggles.entries()) {
        s.jiggles[i]?.kick(direction.copy(side).multiplyScalar(jolt * jiggle.flap * 10));
      }
    }

    force.copy(forward).multiplyScalar(accel.dot(forward));
    force.crossVectors(force, UP).multiplyScalar(95 * 0.01 * dt);
    s.sway.kick(force);
    force.crossVectors(accel, UP).multiplyScalar(160 * 0.005 * dt);
    s.nod.kick(force);
    s.sway.step(dt);
    s.nod.step(dt);

    // Advance gesture clock: annoyed glare finishes with an M4A1-S reload.
    const activeDur = gesture
      ? gesture.kind === "knife_attack" && gesture.useStab
        ? KNIFE_DRAW_LEAD + knifeStabDur * 0.72 + KNIFE_HOLSTER_OUT
        : gestureDur[gesture.kind]
      : 0;
    const sinceGesture = gesture ? elapsed - gesture.at : 0;
    if (gesture && sinceGesture >= activeDur) {
      gesture = gesture.kind === "annoyed" ? { kind: "reload", at: elapsed } : undefined;
      if (gesture?.kind === "reload") actions.reload.time = 0;
    }
    const walking = motion.phase === "walk";
    if (walking) landAge = Infinity;
    const speed = walking || motion.phase === "windup" ? motion.groundSpeed : 0;
    if (motion.airborne || (walking && !motion.crouching) || motion.windup > 0) {
      if (gesture && gesture.kind !== "annoyed") gesture = undefined;
    }

    // Equip Karambit for bhop runs & knife gestures; M4A1-S for standing, crouch-aiming, shooting & reload.
    const activeLandDur = LANDING;
    const knifeGesture =
      gesture?.kind === "knife" ||
      gesture?.kind === "knife_ground" ||
      gesture?.kind === "knife_attack";
    const inBhopRun =
      (motion.airborne && hopAir) ||
      motion.windup > 0 ||
      (walking && !motion.crouching) ||
      (landAge < activeLandDur * 0.62 && landWithKnife);
    weapon = inBhopRun || knifeGesture ? "knife" : "rifle";

    for (const key of CLIP_KEYS) targets[key] = 0;
    const reloading = gesture?.kind === "reload" ? elapsed - gesture.at : -1;
    reloadElapsed = reloading;
    const annoyed = gesture?.kind === "annoyed" ? elapsed - gesture.at : -1;
    const knifeTime = knifeGesture && gesture ? elapsed - gesture.at : -1;
    const fireAge = elapsed - fireAt;
    fireKick = fireAge >= 0 && fireAge < 0.24 ? Math.exp(-fireAge * 18) : 0;
    const eps = 1e-4;
    let forcedWeapon: CtaWeapon | null = null;

    if (motion.airborne) {
      const p = clamp(motion.air, 0, 1);
      if (hopAir) {
        const maxJumpT = Math.max(JUMP_TAKEOFF_T + 0.01, knifeJumpDur - eps);
        const maxAirT = Math.max(0, knifeAirDur - eps);
        const handoff = smoothstep(JUMP_SPLIT - 0.14, JUMP_SPLIT + 0.14, p);
        // Only scrub each half while it is active: never rewind `knife_airborne` while it is still
        // fading out right after a bounce (prevents single-frame knee snaps).
        if (p <= JUMP_SPLIT + 0.2) {
          actions.knife_jump_start.time = clamp(
            JUMP_TAKEOFF_T + (p / JUMP_SPLIT) * (maxJumpT - JUMP_TAKEOFF_T),
            JUMP_TAKEOFF_T,
            maxJumpT,
          );
        }
        if (p >= JUMP_SPLIT - 0.14) {
          actions.knife_airborne.time = clamp(
            ((p - (JUMP_SPLIT - 0.14)) / (1 - (JUMP_SPLIT - 0.14))) * maxAirT,
            0,
            maxAirT,
          );
        }
        // Stronger mid-air crouch tuck on chained bhops (classic CS movement air-crouch!).
        const crouch = !motion.final && motion.tuck > 0 ? motion.tuck * 0.34 : 0;
        const airShare = 1 - crouch;
        targets.knife_jump_start = airShare * (1 - handoff);
        targets.knife_airborne = airShare * handoff;
        targets.knife_crouch_idle = crouch;
        forcedWeapon = "knife";
      } else {
        const u = clamp((p - 0.5) * 2, 0, 1);
        actions.airborne.time = clamp(u * (airStandDur - eps), 0, airStandDur - eps);
        targets.airborne = 1;
        forcedWeapon = "rifle";
      }
    } else if (motion.windup > 0) {
      // Keep boots planted during ground windup, then extend cleanly into takeoff on push-off.
      const pushOut = smoothstep(0.68, 1, motion.windup);
      const crouch = clamp(motion.crouch * 0.55, 0, 0.58) * (1 - pushOut * 0.65);
      const stride = smoothstep(0.06, 0.55, speed) * (1 - crouch * 0.65) * (1 - pushOut);
      if (pushOut > 0) actions.knife_jump_start.time = JUMP_TAKEOFF_T;
      targets.knife_jump_start = pushOut * 0.55;
      targets.knife_crouch_idle = crouch;
      targets.knife_walk = stride * (1 - crouch);
      targets.knife_idle = Math.max(0, 1 - targets.knife_jump_start - crouch - targets.knife_walk);
      forcedWeapon = "knife";
    } else if (landAge < activeLandDur) {
      landAge += dt;
      const landU = clamp(landAge / activeLandDur, 0, 1);
      if (landWithKnife) {
        actions.knife_land.time = clamp(landU * (knifeLandDur - eps), 0, knifeLandDur - eps);
        const landW = 1 - smoothstep(0.54, 1, landU);
        targets.knife_land = landW;
        targets[motion.crouching ? "crouch_idle" : "idle"] = 1 - landW;
        forcedWeapon = landU < 0.68 ? "knife" : "rifle";
      } else {
        actions.land.time = clamp(landU * (landDur - eps), 0, landDur - eps);
        const landW = 1 - smoothstep(0.55, 1, landU);
        targets.land = landW;
        targets.idle = 1 - landW;
        forcedWeapon = "rifle";
      }
    } else if (walking && motion.crouching) {
      // Sneaky CS crouch-walk with M4A1-S driven immediately by real floor displacement.
      const moveWeight = smoothstep(0.03, 0.2, speed);
      actions.crouch_walk.timeScale = clamp(speed / CROUCH_WALK_REF, 0.45, 1.45);
      targets.crouch_walk = moveWeight;
      targets.crouch_idle = 1 - moveWeight;
      forcedWeapon = "rifle";
    } else if (walking) {
      // Karambit run-up into bhop driven immediately from real ground displacement (zero lag).
      const runShare = smoothstep(0.65, 1.1, speed);
      const moveWeight = smoothstep(0.03, 0.24, speed);
      actions.knife_walk.timeScale = clamp(speed / WALK_REF, 0.5, 1.45);
      actions.knife_run.timeScale = clamp(speed / RUN_REF, 0.6, 1.45);
      targets.knife_walk = moveWeight * (1 - runShare);
      targets.knife_run = moveWeight * runShare;
      targets.knife_idle = 1 - moveWeight;
    } else if (gesture?.kind === "knife_ground" && knifeTime >= 0) {
      // Draw the Karambit first, then slash the floor twice, then cleanly holster back to M4A1-S.
      const holdEnd = gestureDur.knife_ground;
      const swingEnd = holdEnd - KNIFE_HOLSTER_OUT;
      if (knifeTime < KNIFE_DRAW_LEAD) {
        const u = knifeTime / KNIFE_DRAW_LEAD;
        actions.knife_deploy.time = clamp(u * 0.28, 0, knifeDeployDur - eps);
        const drawW = smoothstep(0, 0.55, u);
        targets.knife_deploy = drawW;
        targets.idle = 1 - drawW;
        forcedWeapon = u >= 0.45 ? "knife" : "rifle";
      } else if (knifeTime < swingEnd) {
        const st = knifeTime - KNIFE_DRAW_LEAD;
        const crouchShare = 0.42 * smoothstep(0, 0.14, st);
        const swap = smoothstep(0.52, 0.72, st);
        if (st < 0.76) {
          actions.knife_slash.time = clamp(st * 1.18, 0, knifeSlashDur - eps);
        }
        if (st > 0.5) {
          actions.knife_slash_b.time = clamp((st - 0.54) * 0.96, 0, knifeSlashBDur - eps);
        }
        const slashShare = 1 - crouchShare;
        targets.knife_slash = slashShare * (1 - swap);
        targets.knife_slash_b = slashShare * swap;
        targets.knife_crouch_idle = crouchShare;
        forcedWeapon = "knife";
      } else {
        const u = clamp((knifeTime - swingEnd) / KNIFE_HOLSTER_OUT, 0, 1);
        const outW = 1 - smoothstep(0, 1, u);
        targets.knife_idle = outW;
        targets.idle = 1 - outW;
        forcedWeapon = u < 0.48 ? "knife" : "rifle";
      }
    } else if (gesture?.kind === "knife_attack" && knifeTime >= 0) {
      // Quick-draw Karambit -> swing/stab with impact on exact blade apex -> clean holster back.
      const stab = Boolean(gesture.useStab);
      const swingClipDur = stab ? knifeStabDur : knifeSlashDur;
      const swingSpan = swingClipDur * 0.72;
      const swingEnd = KNIFE_DRAW_LEAD + swingSpan;
      const key = stab ? "knife_stab" : "knife_slash";
      if (knifeTime < KNIFE_DRAW_LEAD) {
        const u = knifeTime / KNIFE_DRAW_LEAD;
        actions.knife_deploy.time = clamp(u * 0.28, 0, knifeDeployDur - eps);
        const drawW = smoothstep(0, 0.55, u);
        targets.knife_deploy = drawW;
        targets.idle = 1 - drawW;
        forcedWeapon = u >= 0.45 ? "knife" : "rifle";
      } else if (knifeTime < swingEnd) {
        const st = knifeTime - KNIFE_DRAW_LEAD;
        // Exact apex from GLB keyframes: knife_slash peaks 0.07-0.17s, knife_stab peaks 0.13-0.17s.
        const hitAt = stab ? 0.15 : 0.11;
        if (!gesture.hitFired && st >= hitAt) {
          gesture.hitFired = true;
          slashImpactPending = true;
        }
        actions[key].time = clamp(st, 0, swingClipDur - eps);
        targets[key] = 1;
        forcedWeapon = "knife";
      } else {
        const u = clamp((knifeTime - swingEnd) / KNIFE_HOLSTER_OUT, 0, 1);
        const outW = 1 - smoothstep(0, 1, u);
        targets.knife_idle = outW;
        targets.idle = 1 - outW;
        forcedWeapon = u < 0.48 ? "knife" : "rifle";
      }
    } else if (gesture?.kind === "knife" && knifeTime >= 0) {
      // Quick-switch Karambit inspect: blend idle -> knife_deploy -> knife_idle -> idle.
      const holdEnd = gestureDur.knife;
      const returnStart = holdEnd - KNIFE_HOLSTER_OUT;
      if (knifeTime < knifeDeployDur) {
        actions.knife_deploy.time = clamp(knifeTime, 0, knifeDeployDur - eps);
        const inW = smoothstep(0, 0.12, knifeTime);
        const toIdle = smoothstep(knifeDeployDur - 0.18, knifeDeployDur, knifeTime);
        targets.idle = 1 - inW;
        targets.knife_deploy = inW * (1 - toIdle);
        targets.knife_idle = inW * toIdle;
        // Hand reaches the draw point around 0.12s in `knife_deploy`.
        forcedWeapon = knifeTime >= 0.12 ? "knife" : "rifle";
      } else if (knifeTime < returnStart) {
        targets.knife_idle = 1;
        forcedWeapon = "knife";
      } else {
        const u = clamp((knifeTime - returnStart) / KNIFE_HOLSTER_OUT, 0, 1);
        const outW = 1 - smoothstep(0, 1, u);
        targets.knife_idle = outW;
        targets.idle = 1 - outW;
        forcedWeapon = u < 0.48 ? "knife" : "rifle";
      }
    } else if (reloading >= 0) {
      actions.reload.time = clamp(reloading, 0, reloadDur - eps);
      const reloadW =
        smoothstep(0, 0.1, reloading) * (1 - smoothstep(reloadDur - 0.18, reloadDur, reloading));
      targets.reload = reloadW;
      targets[motion.crouching ? "crouch_idle" : "idle"] = 1 - reloadW;
      forcedWeapon = "rifle";
    } else if (fireAge >= 0 && fireAge < fireDur && weapon === "rifle") {
      // Start at peak recoil (0.033s) immediately on frame 0 with zero ramp-in delay.
      actions.rifle_fire.time = clamp(RIFLE_FIRE_PEAK_T + fireAge, 0, fireDur - eps);
      const fireW =
        (1 - smoothstep(fireDur * 0.48, fireDur, fireAge)) * (motion.crouching ? 0.55 : 1);
      targets.rifle_fire = fireW;
      targets[motion.crouching ? "crouch_idle" : "idle"] = 1 - fireW;
      forcedWeapon = "rifle";
    } else if (motion.crouching) {
      targets.crouch_idle = 1;
    } else {
      // Standing idle: blend in CS2's foot-shuffle turn_l / turn_r while pivoting on the spot!
      const turnMag = Math.abs(motion.turning);
      const turnW = smoothstep(0.1, 0.5, turnMag) * 0.85;
      if (turnW > 0.01) {
        const turnKey = motion.turning > 0 ? "turn_l" : "turn_r";
        actions[turnKey].timeScale = clamp(0.65 + turnMag * 0.85, 0.65, 1.45);
        targets[turnKey] = turnW;
        targets.idle = 1 - turnW;
      } else {
        targets.idle = 1;
      }
    }

    // Damp action weights with crisp rates so enveloped clips & transitions never lag behind motion.
    let total = 0;
    for (const key of CLIP_KEYS) {
      const rate =
        key === "rifle_fire"
          ? 42
          : key === "knife_slash" ||
              key === "knife_slash_b" ||
              key === "knife_stab" ||
              key === "knife_deploy"
            ? 26
            : key === "knife_jump_start" || key === "knife_airborne" || key === "airborne"
              ? 22
              : key === "knife_land" || key === "land" || key === "reload"
                ? 22
                : key === "turn_l" || key === "turn_r"
                  ? 16
                  : key === "knife_walk" ||
                      key === "knife_run" ||
                      key === "crouch_walk" ||
                      key === "crouch_idle" ||
                      key === "knife_crouch_idle"
                    ? 15
                    : 14;
      weights[key] = dt === 0 ? targets[key] : damp(weights[key], targets[key], rate, dt);
      total += weights[key];
    }
    let knifeWeight = 0;
    if (total > 1e-4) {
      for (const key of CLIP_KEYS) {
        const normW = weights[key] / total;
        actions[key].setEffectiveWeight(normW);
      }
      for (const key of KNIFE_CLIPS) knifeWeight += weights[key] / total;
      if (forcedWeapon !== null) {
        visibleWeapon = forcedWeapon;
      } else if (visibleWeapon === "rifle" && knifeWeight > 0.5) {
        visibleWeapon = "knife";
      } else if (visibleWeapon === "knife" && knifeWeight < 0.45) {
        visibleWeapon = "rifle";
      }
    } else {
      snapWeights("idle");
      visibleWeapon = "rifle";
    }

    mixer.update(dt);
    snapshotMixerPose();
    root.updateMatrixWorld(true);

    // Subtle breathing & weight sway when holding a steady stance.
    const calm =
      clamp(weights.idle + weights.crouch_idle, 0, 1) * (1 - clamp(weights.reload, 0, 1));
    const breath = Math.sin(elapsed * 1.35);
    const sway = Math.sin(elapsed * 0.52);
    if (calm > 0.01) {
      rotateWorldAxis(waist, forward, sway * 0.014 * calm);
      rotateWorldAxis(chest, side, -breath * 0.012 * calm);
      rotateWorldAxis(head, forward, -sway * 0.01 * calm);
    }

    // Air-strafe banking & lean into jumps.
    if (motion.roll) rotateWorldAxis(waist, forward, motion.roll);
    if (motion.lean) rotateWorldAxis(waist, side, motion.lean * 0.42);
    rotateWorldVec(waist, s.sway.value, 0.55);
    rotateWorldVec(chest, s.sway.value, 0.45);

    const shake =
      annoyed >= 0
        ? 0.22 *
          Math.sin(2 * Math.PI * 2.5 * (annoyed - 0.35)) *
          smoothstep(0.35, 0.5, annoyed) *
          (1 - smoothstep(1.15, 1.45, annoyed))
        : 0;

    let yawGoal = 0;
    let pitchGoal = 0;
    if (gesture?.kind === "knife_ground" && knifeTime >= 0) {
      // Smoothly look down at the floor as he draws the knife and lift back up as he holsters.
      const holdEnd = gestureDur.knife_ground;
      const env =
        smoothstep(KNIFE_DRAW_LEAD * 0.4, KNIFE_DRAW_LEAD + 0.16, knifeTime) *
        (1 - smoothstep(holdEnd - KNIFE_HOLSTER_OUT - 0.08, holdEnd - 0.04, knifeTime));
      yawGoal = 0.08 * Math.sin(elapsed * 4) * env;
      pitchGoal = -0.62 * env;
    } else if (lookAt) {
      chest.getWorldPosition(target).addScaledVector(UP, 0.12);
      direction.subVectors(lookAt, target);
      const across = direction.dot(side);
      const ahead = direction.dot(forward);
      const bearing = Math.atan2(across, ahead);
      const visible = 1 - smoothstep(2.0, 2.6, Math.abs(bearing));
      yawGoal = visible * softLimit(bearing, GAZE_KNEE, GAZE_YAW);
      pitchGoal =
        visible *
        GAZE_PITCH *
        Math.tanh(Math.atan2(direction.y, Math.hypot(across, ahead)) / GAZE_PITCH);
      if (Math.abs(frameTurn) < 0.8) {
        yaw -= frameTurn;
      } else {
        // Off-screen teleport / re-entry: settle smoothly from neutral instead of whipping the spine.
        yaw = 0;
        yawVel = 0;
      }
    } else if (motion.airborne) {
      yawGoal = clamp(yawRate * 0.16, -0.35, 0.35);
    }
    if (dt > 0) {
      const steps = Math.ceil(dt / (1 / 120));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        yawVel += (GAZE_RATE * GAZE_RATE * (yawGoal - yaw) - 2 * GAZE_RATE * yawVel) * h;
        pitchVel += (GAZE_RATE * GAZE_RATE * (pitchGoal - pitch) - 2 * GAZE_RATE * pitchVel) * h;
        yaw += yawVel * h;
        pitch += pitchVel * h;
      }
      yaw = clamp(yaw, -GAZE_YAW * 1.05, GAZE_YAW * 1.05);
    }

    // Smoothly damp torso aim blend so switching weapon/cursor/gesture never snaps the spine.
    const reloadMute = 1 - clamp(weights.reload, 0, 1);
    const aimBlendGoal =
      gesture?.kind === "knife_ground"
        ? 0.85
        : weapon === "rifle"
          ? (aimMode === "cursor" ? 0.45 : 1) * reloadMute
          : motion.airborne
            ? 0.18
            : 0.42;
    aimBlend = dt === 0 ? aimBlendGoal : damp(aimBlend, aimBlendGoal, 8, dt);

    const torsoYaw = clamp(yaw, -TORSO_AIM_YAW, TORSO_AIM_YAW) * aimBlend;
    const headYaw = yaw - torsoYaw;
    const torsoPitch = clamp(pitch, -0.58, 0.42) * aimBlend;
    const headPitch = pitch - torsoPitch;
    // Subtle shoulder weight lean into ground pivots so turns carry natural momentum.
    const turnLean = !motion.airborne ? clamp(-yawRate * 0.028, -0.06, 0.06) : 0;

    rotateWorldAxis(waist, UP, torsoYaw * 0.38);
    rotateWorldAxis(chest, UP, torsoYaw * 0.62);
    if (Math.abs(turnLean) > 1e-4) rotateWorldAxis(chest, forward, turnLean);
    rotateWorldAxis(neck, UP, headYaw * 0.42 + shake * 0.35);
    rotateWorldAxis(head, UP, headYaw * 0.58 + shake * 0.65);

    // Immediate crisp M4A1-S muzzle-climb recoil synced to frame 0 of the shot (Valve's 3rd-person
    // `shoot_m4a1s` clip is only ~2 deg; positive rotation around `forward x UP` pitches the barrel up).
    const recoilPitch = fireKick * 0.068;

    direction.crossVectors(forward, UP).applyAxisAngle(UP, torsoYaw);
    rotateWorldAxis(waist, direction, torsoPitch * 0.32 + recoilPitch * 0.25);
    rotateWorldAxis(chest, direction, torsoPitch * 0.68 + recoilPitch * 0.75);
    direction.crossVectors(forward, UP).applyAxisAngle(UP, yaw);
    rotateWorldAxis(neck, direction, headPitch * 0.45);
    rotateWorldAxis(head, direction, headPitch * 0.55);
    rotateWorldVec(neck, s.nod.value, 0.4);
    rotateWorldVec(head, s.nod.value, 0.6);

    rifleReadyNow =
      visibleWeapon === "rifle" &&
      weapon === "rifle" &&
      knifeWeight < 0.06 &&
      gesture === undefined &&
      motion.phase === "idle" &&
      landAge >= activeLandDur &&
      aimMode === "slime" &&
      aimBlend > 0.85 &&
      Math.abs(yawGoal - yaw) < 0.16 &&
      Math.abs(pitchGoal - pitch) < 0.16;

    // CS2 pouch & thigh-holster jiggle physics.
    for (const [i, jiggle] of jiggles.entries()) {
      const swing = s.jiggles[i];
      if (!swing) continue;
      jiggle.joint.getWorldPosition(target);
      if (dt > 0) {
        if (jiggle.primed) {
          direction.subVectors(target, jiggle.last).divideScalar(dt).setY(0);
          force.copy(jiggle.velocity);
          jiggle.velocity.lerp(direction, 1 - Math.exp(-VELOCITY_RATE * dt));
          force.subVectors(jiggle.velocity, force).divideScalar(dt).clampLength(0, 30);
          swing.kick(direction.crossVectors(UP, force).multiplyScalar(170 * jiggle.gain * dt));
        } else jiggle.velocity.set(0, 0, 0);
        jiggle.primed = true;
        jiggle.last.copy(target);
        swing.step(dt);
      }
      rotateWorldVec(jiggle.joint, swing.value, 1);
    }
  }

  pose(0, 0, null);
  return {
    pelvis,
    waist,
    chest,
    head,
    pose,
    fire,
    setFacing,
    setGround,
    resync,
    gesture: startGesture,
    get weapon() {
      return weapon;
    },
    /** Weapon mesh to show (swaps mid-blend with hysteresis so the model never pops early). */
    get visibleWeapon() {
      return visibleWeapon;
    },
    /** Seconds into the active `reload` clip, or -1 when not reloading. */
    get reloadTime() {
      return reloadElapsed;
    },
    /** True on the single frame a `knife_attack` swing reaches impact. */
    get slashImpact() {
      return slashImpactPending;
    },
    /** True when the M4A1-S is fully equipped, settled, and aimed on the slime. */
    get rifleReady() {
      return rifleReadyNow;
    },
    /** True during M4A1-S shot recoil recovery so movement doesn't cancel a shot mid-kick. */
    get firing() {
      return elapsedNow - fireAt < 0.28;
    },
    get stepping() {
      return false;
    },
    get gesturing() {
      return gesture !== undefined;
    },
    get glaring() {
      return gesture?.kind === "annoyed" && elapsedNow - gesture.at < 1.5;
    },
  };
}

function shortestAngle(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
