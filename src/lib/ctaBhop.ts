import { clamp, damp, smoothstep } from "@/lib/rig";

/**
 * CS movement / bhop controller across the ContactCTA floor:
 * - Hunts and flanks the slime, repositioning for clean rifle angles or close Karambit slashes
 * - Uses crouching states (crouch-aiming, crouch-walking peeks, air-crouch bhops)
 * - Chains fast curving bhop runs, including occasionally bhopping cleanly off the left/right
 *   viewport edge and bursting back onto the page like a CS movement player.
 */

export type BhopStage = {
  lane: (x: number, z: number) => number;
  worldX: (lane: number, z: number) => number;
  /** Screen fractions where he may finish a run and stand, clear of the copy. */
  rests: readonly (readonly [number, number])[];
  /** Safe on-screen lane margin from 0 and 1 so his body & rifle never clip the edges. */
  margin: number;
  near: number;
  far: number;
};

/** Where a run ends: fixed halfway through the last hop, so landing settles smoothly. */
export type BhopLanding = { x: number; z: number; facing: number; strafe: number };

export type BhopPhase = "idle" | "walk" | "windup" | "air" | "land" | "offscreen";

export type BhopMotion = {
  /** Active locomotion state so animation clips never lag behind movement. */
  phase: BhopPhase;
  /** Instantaneous horizontal ground speed (m/s) measured from real floor displacement. */
  groundSpeed: number;
  /** 0..1: feet tucked under him in the air. */
  tuck: number;
  /** 0..1: momentary knee bend (windup, bounce compression, landing absorb). */
  crouch: number;
  /** True while holding a deliberate crouched stance (crouch-peek / crouch-walk). */
  crouching: boolean;
  /** Forward lean (radians). */
  lean: number;
  /** Roll about his forward axis (radians, + tips top to his right): into the strafe turn. */
  roll: number;
  /** 0..1 progress through the current hop; 0 on the ground and at the start of each hop. */
  air: number;
  /** Off the floor: between leaving the windup and the last touchdown. */
  airborne: boolean;
  /** 0..1: eased in while airborne, out after landing. */
  flight: number;
  /** 0..1 progress through the windup crouch; 0 otherwise. */
  windup: number;
  /** 0..1: push off the toes at end of windup / start of hop. */
  push: number;
  /** 0..1: actual measured ground speed as a share of WALK_SPEED. */
  walk: number;
  /** -1..1: signed normalized foot-shuffle turn rate while pivoting on the ground (+ = left). */
  turning: number;
  /** This hop ends the run: prepare for landing. */
  final: boolean;
  /** Event counters (each bumps once): leaving windup, a chained bounce, the last touchdown, off-screen re-entry. */
  takeoffs: number;
  bounces: number;
  landings: number;
  reentries: number;
  landing: BhopLanding;
};

type Phase = BhopPhase;

const AIR_TIME = 0.6;
const HOP_HEIGHT = 0.42;
const WINDUP = 0.36;
export const LANDING = 0.48;
const MAX_HOPS = 12;
/** Turn (rad/s) from the air strafe; steering toward the goal is added to it. */
const STRAFE_CURVE = 1.25;
const LANE_MARGIN = 0.08;
export const HOP_SPEED = (4 * HOP_HEIGHT) / AIR_TIME;

/**
 * Lane clearance past 0 or 1 at depth `z` so every vertex of the CT (body, outstretched arm,
 * weapon, stride) sits strictly outside the canvas before hiding or spawning.
 */
function offscreenClearance(stage: BhopStage, z: number, extraMetres = 0) {
  const visWidth = Math.max(1, stage.worldX(1, z) - stage.worldX(0, z));
  return clamp((1.2 + extraMetres) / visWidth, 0.16, 0.48);
}

const LINE_UP = 0.5;
const BLEED_FROM = 0.3;
const TOUCHDOWN_SPEED = 1.15;
const SLIDE = 0.25;
const LAND_TURN = 1.05;
const LAND_CROUCH = 0.72;
const BOUNCE_CROUCH = 0.3;

const WALK_SPEED = 1.2;
const CROUCH_WALK_SPEED = 0.56;
const WALK_ACCEL = 2.8;
const WALK_BRAKE = 3.4;
const WALK_TURN = 2.6;
const RUN_UP = 0.65;
const FACE_TURN = 0.5;
const FACE_AFTER = 0.16;
const PIVOT_RATE = 2.25;
const WINDUP_GLIDE = 0.5;
const WALK_TIMEOUT = 3.2;

export function makeBhop(random = Math.random) {
  const state = {
    phase: "idle" as Phase,
    age: 0,
    wait: 2.2,
    x: 0,
    z: 0,
    y: 0,
    heading: 0,
    facing: 0,
    speed: 0,
    launch: 0,
    hops: 0,
    strafe: 1,
    goalX: 0,
    goalZ: 0,
    next: "windup" as "idle" | "windup",
    walkMin: 0,
    walked: 0,
    /** Whether the current bhop run intentionally exits past the viewport edge. */
    exitingOffscreen: false,
    /** Whether he is currently flying back onto the stage from off-screen. */
    enteringOffscreen: false,
    /** Which side he exited off (-1 left, +1 right), so he can burst back onto the page. */
    offscreenSide: -1 as -1 | 1,
    /** Whether he is crouch-walking or holding a crouched stance. */
    crouching: false,
    /** Duration left to hold crouch while idle. */
    crouchTimer: 0,
  };
  const landing: BhopLanding = { x: 0, z: 0, facing: 0, strafe: 1 };
  const motion: BhopMotion = {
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
    landing,
  };
  const velocity = { x: 0, y: 0, z: 0 };
  const line = { x: 0, z: 0, p: 0, touch: 1, facing: 0, facingVel: 0, ready: false };
  let bounced = false;
  let facingVel = 0;
  let touchX = 0;
  let touchZ = 0;
  let offFor = 0;
  let pivoting = false;

  function reset(x: number, z: number, facing: number, wait = 2.2) {
    Object.assign(state, {
      phase: "idle",
      age: 0,
      wait,
      x,
      z,
      y: 0,
      facing,
      speed: 0,
      exitingOffscreen: false,
      enteringOffscreen: false,
      crouching: false,
      crouchTimer: 0,
    });
    Object.assign(motion, {
      phase: "idle",
      groundSpeed: 0,
      tuck: 0,
      crouch: 0,
      crouching: false,
      lean: 0,
      roll: 0,
      air: 0,
      flight: 0,
      airborne: false,
      windup: 0,
      push: 0,
      walk: 0,
      turning: 0,
      final: false,
    });
    Object.assign(velocity, { x: 0, y: 0, z: 0 });
    line.ready = false;
    facingVel = 0;
    offFor = 0;
    pivoting = false;
  }

  /** Shorten the idle wait (e.g., when the slime panics and flees across the page). */
  function nudge(maxRemaining = 1.1) {
    if (state.phase === "idle") {
      state.wait = Math.min(state.wait, state.age + maxRemaining);
    }
  }

  /** Toggle a temporary crouched stance while idle (crouch-peek / crouch-check). */
  function crouchFor(seconds: number) {
    if (state.phase !== "idle") return;
    state.crouching = true;
    state.crouchTimer = Math.max(state.crouchTimer, seconds);
  }

  function startWalk(next: "idle" | "windup", min: number, crouched = false) {
    state.phase = "walk";
    state.age = 0;
    state.next = next;
    state.walkMin = min;
    state.walked = 0;
    state.speed = 0;
    state.crouching = crouched;
    facingVel = 0;
  }

  function pickGoal(stage: BhopStage, slimeX: number, slimeZ: number) {
    state.exitingOffscreen = false;
    state.enteringOffscreen = false;
    const margin = Math.max(LANE_MARGIN, stage.margin);
    const curLane = stage.lane(state.x, state.z);
    const slimeLane = stage.lane(slimeX, slimeZ);
    const roll = random();

    // ~24% of runs: bhop straight off the left or right edge of the browser viewport and come back!
    if (roll < 0.24 && stage.rests.length > 1) {
      const side: -1 | 1 = curLane < 0.5 ? -1 : 1;
      // Or occasionally cross the whole screen to exit the far side.
      const exitSide: -1 | 1 = random() < 0.55 ? side : ((side * -1) as -1 | 1);
      const z = stage.far + (stage.near - stage.far) * (0.25 + random() * 0.55);
      // Aim well past full body clearance so steering never reverses back onto the canvas.
      const exitClear = offscreenClearance(stage, z, 0.65);
      const exitLane = exitSide < 0 ? -exitClear : 1 + exitClear;
      state.goalX = stage.worldX(exitLane, z);
      state.goalZ = z;
      state.exitingOffscreen = true;
      state.offscreenSide = exitSide;
      return "bhop" as const;
    }

    // ~22% of moves: sneaky crouch-walk reposition on the current side to take a fresh angle.
    const wantCrouchWalk = roll >= 0.24 && roll < 0.46;

    // Otherwise hunt / flank the slime across the stage!
    let best = { x: state.x, z: state.z, score: -Infinity };
    const wantChase = random() < 0.72;
    for (let i = 0; i < 14; i++) {
      const zone = wantCrouchWalk
        ? (stage.rests.find(([a, b]) => curLane >= a - 0.1 && curLane <= b + 0.1) ??
          stage.rests[0] ?? [margin, 1 - margin])
        : (stage.rests[Math.floor(random() * stage.rests.length)] ?? [margin, 1 - margin]);
      const [from, to] = zone;
      const z = stage.far + (stage.near - stage.far) * (0.12 + random() * 0.85);
      const targetLane = clamp(from + (to - from) * random(), margin + 0.01, 1 - margin - 0.01);
      const x = stage.worldX(targetLane, z);
      const travel = Math.hypot(x - state.x, z - state.z);
      const distToSlime = Math.hypot(x - slimeX, z - slimeZ);
      // Don't stand directly in front of the slime hiding it from the camera.
      const blocks = z > slimeZ && Math.abs(targetLane - slimeLane) < 0.14 ? 7 : 0;
      const minDist = wantCrouchWalk ? 0.55 : 1.4;
      const maxDist = wantCrouchWalk ? 1.8 : 6.0;
      if (travel < minDist || travel > maxDist) continue;
      // Hunting score prefers a crisp 1.4-3.4 m angle on the slime (close enough to shoot or slash!).
      const huntScore = wantChase ? -Math.abs(distToSlime - 2.1) * 1.6 : 0;
      const tooClose = distToSlime < 1.15 ? -5 : 0;
      const score = Math.min(travel, 4.2) * 0.7 + huntScore + tooClose - blocks;
      if (score > best.score) best = { x, z, score };
    }
    if (best.score === -Infinity) {
      // Fallback: pick a point on the opposite rest zone.
      const fallback = stage.rests[stage.rests.length - 1] ?? [0.75, 0.86];
      const z = (stage.far + stage.near) * 0.5;
      best.x = stage.worldX((fallback[0] + fallback[1]) * 0.5, z);
      best.z = z;
    }
    state.goalX = best.x;
    state.goalZ = best.z;
    return wantCrouchWalk ? ("crouch_walk" as const) : ("bhop" as const);
  }

  /** Pick a landing spot on-screen when bursting back in from off-screen. */
  function pickReentryGoal(stage: BhopStage, slimeX: number, slimeZ: number) {
    const margin = Math.max(LANE_MARGIN, stage.margin);
    const enterLeft = state.offscreenSide < 0;
    const targetZone = enterLeft
      ? (stage.rests[0] ?? [margin, 0.3])
      : (stage.rests[stage.rests.length - 1] ?? [0.7, 1 - margin]);
    // Sometimes bhop all the way across to the opposite side when re-entering!
    const zone =
      random() < 0.45 && stage.rests.length > 1
        ? (stage.rests[enterLeft ? stage.rests.length - 1 : 0] ?? targetZone)
        : targetZone;
    const targetLane = clamp(
      zone[0] + (zone[1] - zone[0]) * (0.25 + random() * 0.5),
      margin + 0.02,
      1 - margin - 0.02,
    );
    const z = clamp(slimeZ + (random() - 0.5) * 2.2, stage.far + 0.6, stage.near - 0.2);
    state.goalX = stage.worldX(targetLane, z);
    state.goalZ = z;
    // Keep clear of standing right on top of the slime.
    if (Math.hypot(state.goalX - slimeX, state.goalZ - slimeZ) < 1.35) {
      state.goalZ = clamp(slimeZ - 1.6, stage.far + 0.4, stage.near - 0.3);
    }
  }

  function speedAt(p: number) {
    if (!motion.final) return state.launch;
    return (
      state.launch + (TOUCHDOWN_SPEED - state.launch) * smoothstep(BLEED_FROM, 1, Math.min(1, p))
    );
  }

  function flown(from: number, to: number) {
    if (!motion.final) return state.launch * (to - from) * AIR_TIME;
    const span = 1 - BLEED_FROM;
    const eased = (p: number) => {
      const u = clamp((p - BLEED_FROM) / span, 0, 1);
      return (u ** 3 - u ** 4 / 2) * span;
    };
    const bled = eased(to) - eased(from);
    return (state.launch * (to - from) + (TOUCHDOWN_SPEED - state.launch) * bled) * AIR_TIME;
  }

  function lineUp(stage: BhopStage, rest: number, p: number) {
    const flight = flown(p, 1);
    const reach = flight + TOUCHDOWN_SPEED * LANDING * SLIDE * 0.5;
    let x = state.x + Math.sin(state.heading) * reach;
    const z = clamp(state.z + Math.cos(state.heading) * reach, stage.far, stage.near);
    if (!state.exitingOffscreen) {
      const margin = Math.max(LANE_MARGIN, stage.margin);
      x = stage.worldX(clamp(stage.lane(x, z), margin, 1 - margin), z);
    }
    Object.assign(line, { x: state.x, z: state.z, p, touch: flight / reach, ready: true });
    line.facing = state.facing;
    line.facingVel = facingVel;
    landing.x = x;
    landing.z = z;
    const toRest = clamp(shortestTurn(state.heading, rest), -LAND_TURN, LAND_TURN);
    landing.facing = state.facing + shortestTurn(state.facing, state.heading + toRest);
  }

  function isFinal(stage: BhopStage) {
    if (state.exitingOffscreen) {
      // Never bleed speed or pivot toward the stage while exiting off-screen; if MAX_HOPS runs out
      // while still on-screen, abort the off-screen exit and land cleanly inside the stage.
      if (state.hops + 1 >= MAX_HOPS) {
        state.exitingOffscreen = false;
        return true;
      }
      return false;
    }
    const margin = Math.max(LANE_MARGIN, stage.margin);
    const curLane = stage.lane(state.x, state.z);
    if (state.enteringOffscreen && (curLane < margin || curLane > 1 - margin)) {
      return state.hops + 1 >= MAX_HOPS;
    }
    const left = Math.hypot(state.goalX - state.x, state.goalZ - state.z);
    return state.hops + 1 >= MAX_HOPS || left - state.speed * AIR_TIME < 0.75;
  }

  function startHop(stage: BhopStage) {
    state.age = 0;
    state.launch = state.speed;
    landing.strafe = state.strafe;
    motion.final = isFinal(stage);
    line.ready = false;
  }

  function step(
    dt: number,
    stage: BhopStage,
    avoid: { x: number; z: number },
    rest: number,
    hold: boolean,
    stepping = false,
  ) {
    const fromX = state.x;
    const fromZ = state.z;
    state.age += dt;
    motion.tuck = 0;
    motion.air = 0;
    motion.airborne = state.phase === "air";
    motion.windup = 0;
    motion.push = 0;
    const flightGoal =
      state.phase === "air"
        ? 1
        : state.phase === "windup"
          ? smoothstep(0.65, 1, Math.min(1, state.age / WINDUP)) * 0.4
          : 0;
    motion.flight = damp(
      motion.flight,
      flightGoal,
      state.phase === "air" ? 7.5 : state.phase === "windup" ? 10 : 5,
      dt,
    );
    motion.lean = damp(motion.lean, 0, 8, dt);
    if (state.phase !== "air") motion.roll = damp(motion.roll, 0, 8, dt);
    motion.walk = 0;
    motion.groundSpeed = 0;
    motion.turning = 0;
    velocity.y = 0;

    switch (state.phase) {
      case "offscreen": {
        // Brief beat off-screen, then burst right back onto the page in a chained bhop!
        motion.crouch = 0;
        motion.crouching = false;
        if (state.age < state.wait) break;
        // Re-enter from either the same side or occasionally pop in from the opposite edge!
        if (random() < 0.35) state.offscreenSide = (state.offscreenSide * -1) as -1 | 1;
        const enterZ = stage.far + (stage.near - stage.far) * (0.28 + random() * 0.5);
        // Spawn strictly outside the visible frustum (full body + weapon clearance) so he glides in smoothly.
        const spawnClear = offscreenClearance(stage, enterZ, 0.18);
        const startLane = state.offscreenSide < 0 ? -spawnClear : 1 + spawnClear;
        state.x = stage.worldX(startLane, enterZ);
        state.z = enterZ;
        state.y = 0;
        state.exitingOffscreen = false;
        state.enteringOffscreen = true;
        pickReentryGoal(stage, avoid.x, avoid.z);
        state.heading = Math.atan2(state.goalX - state.x, state.goalZ - state.z);
        state.facing = state.heading;
        state.phase = "air";
        state.hops = 0;
        state.speed = 2.65;
        state.strafe = random() < 0.5 ? -1 : 1;
        bounced = false;
        motion.airborne = true;
        motion.flight = 1;
        motion.reentries++;
        motion.takeoffs++;
        startHop(stage);
        break;
      }
      case "idle": {
        motion.crouch = damp(motion.crouch, 0, 10, dt);
        if (state.crouchTimer > 0) {
          state.crouchTimer -= dt;
          if (state.crouchTimer <= 0) state.crouching = false;
        }
        motion.crouching = state.crouching;
        if (hold) {
          state.age = Math.min(state.age, state.wait - 0.6);
          offFor = 0;
          break;
        }
        // CS2-style lower-body yaw lag: upper body tracks small angles; once the slime moves past
        // ~29 deg off-axis, smoothly accelerate & settle a foot-shuffle pivot underneath.
        const off = shortestTurn(state.facing, rest);
        offFor = Math.abs(off) > FACE_TURN ? offFor + dt : 0;
        if (offFor > FACE_AFTER && state.age > 0.22) {
          offFor = 0;
          pivoting = true;
        }
        if (pivoting) {
          const desiredVel = clamp(off * 3.4, -PIVOT_RATE, PIVOT_RATE);
          facingVel = damp(facingVel, desiredVel, 8.5, dt);
          state.facing += facingVel * dt;
          motion.turning = clamp(facingVel / PIVOT_RATE, -1, 1);
          if (Math.abs(off) < 0.045 && Math.abs(facingVel) < 0.18) {
            pivoting = false;
            facingVel = 0;
          }
        } else if (Math.abs(facingVel) > 1e-3) {
          facingVel = damp(facingVel, 0, 12, dt);
          state.facing += facingVel * dt;
          motion.turning = clamp(facingVel / PIVOT_RATE, -1, 1);
        }
        if (state.age < state.wait || pivoting) break;
        const plan = pickGoal(stage, avoid.x, avoid.z);
        state.heading = Math.atan2(state.goalX - state.x, state.goalZ - state.z);
        if (plan === "crouch_walk") {
          startWalk("idle", Math.hypot(state.goalX - state.x, state.goalZ - state.z), true);
        } else {
          state.crouching = false;
          state.crouchTimer = 0;
          startWalk("windup", RUN_UP, false);
        }
        break;
      }
      case "walk": {
        motion.crouch = damp(motion.crouch, 0, 10, dt);
        motion.crouching = state.crouching;
        if (hold) state.next = "idle";
        state.heading = Math.atan2(state.goalX - state.x, state.goalZ - state.z);
        const goal = state.heading;
        const error = shortestTurn(state.facing, goal);
        const distLeft = Math.hypot(state.goalX - state.x, state.goalZ - state.z);
        const margin = Math.max(LANE_MARGIN, stage.margin);
        const curWalkLane = stage.lane(state.x, state.z);
        // When exiting off-screen from near the edge, launch into the bhop before crossing 0 / 1.
        const nearExitEdge =
          state.exitingOffscreen &&
          Math.abs(error) < 0.35 &&
          ((state.offscreenSide < 0 && curWalkLane <= margin + 0.05) ||
            (state.offscreenSide > 0 && curWalkLane >= 1 - margin - 0.05));
        const done =
          state.next === "idle"
            ? distLeft < 0.22 || state.age > WALK_TIMEOUT
            : nearExitEdge ||
              (Math.abs(error) < 0.14 && state.walked >= state.walkMin) ||
              state.age > WALK_TIMEOUT;
        const maxSpd = state.crouching ? CROUCH_WALK_SPEED : WALK_SPEED;
        const floor = state.next === "windup" && !hold ? WINDUP_GLIDE : 0;
        const goalSpeed = done ? floor : maxSpd;
        state.speed =
          goalSpeed > state.speed
            ? Math.min(goalSpeed, state.speed + WALK_ACCEL * dt)
            : Math.max(goalSpeed, state.speed - WALK_BRAKE * dt);
        const rate = WALK_TURN * (0.25 + 0.75 * Math.min(1, state.speed / maxSpd));
        facingVel = damp(facingVel, clamp(error * 3.4, -rate, rate), 10, dt);
        state.facing += facingVel * dt;
        const rawX = state.x + Math.sin(state.facing) * state.speed * dt;
        const rawZ = state.z + Math.cos(state.facing) * state.speed * dt;
        state.z = clamp(rawZ, stage.far, stage.near);
        const minLane = state.exitingOffscreen ? -0.02 : margin;
        const maxLane = state.exitingOffscreen ? 1.02 : 1 - margin;
        state.x = stage.worldX(clamp(stage.lane(rawX, state.z), minLane, maxLane), state.z);
        const stepDist = Math.hypot(state.x - fromX, state.z - fromZ);
        state.walked += stepDist;
        const realSpeed = dt > 0 ? stepDist / dt : 0;
        motion.groundSpeed = realSpeed;
        motion.walk = clamp(realSpeed / WALK_SPEED, 0, 1);
        const blocked = state.age > 0.25 && state.speed > 0.3 && realSpeed < state.speed * 0.35;
        if (
          !blocked &&
          (!done || state.speed > floor + 1e-3 || (stepping && state.age < WALK_TIMEOUT + 0.5))
        ) {
          break;
        }
        state.phase = state.next;
        state.age = 0;
        if (state.phase === "idle") {
          state.speed = 0;
          state.wait = 2.2 + random() * 2.8;
          // Stay crouched for a beat after a sneaky crouch-walk peek!
          if (state.crouching) state.crouchTimer = 1.2 + random() * 1.4;
        }
        break;
      }
      case "windup": {
        motion.crouching = false;
        const margin = Math.max(LANE_MARGIN, stage.margin);
        const t = state.age / WINDUP;
        motion.windup = Math.min(1, t);
        const turnErr = shortestTurn(state.facing, state.heading);
        facingVel = damp(facingVel, clamp(turnErr * 5.2, -3.6, 3.6), 11, dt);
        state.facing += facingVel * dt;
        state.speed = Math.max(0, state.speed - WINDUP_GLIDE * 1.5 * dt);
        const rawX = state.x + Math.sin(state.facing) * state.speed * dt;
        state.z = clamp(state.z + Math.cos(state.facing) * state.speed * dt, stage.far, stage.near);
        const minLane = state.exitingOffscreen ? -0.02 : margin;
        const maxLane = state.exitingOffscreen ? 1.02 : 1 - margin;
        state.x = stage.worldX(clamp(stage.lane(rawX, state.z), minLane, maxLane), state.z);
        const drive = clamp((t - 0.6) / 0.4, 0, 1) ** 2;
        motion.crouch = smoothstep(0.08, 0.48, t) * (1 - drive) * 1.25;
        motion.push = drive;
        motion.lean = 0.16 * smoothstep(0.08, 0.5, t) * (1 - 0.35 * drive);
        if (t < 1) break;
        state.phase = "air";
        facingVel = 0;
        state.hops = 0;
        state.speed = 2.05;
        state.strafe = random() < 0.5 ? -1 : 1;
        bounced = false;
        motion.airborne = true;
        motion.takeoffs++;
        startHop(stage);
        break;
      }
      case "air": {
        motion.crouching = false;
        const p = Math.min(1, state.age / AIR_TIME);
        motion.air = p;
        state.y = 4 * HOP_HEIGHT * p * (1 - p);
        velocity.y = HOP_SPEED * (1 - 2 * p);
        state.speed = speedAt(p);
        if (motion.final && line.ready) {
          const along = flown(line.p, p) / Math.max(1e-6, flown(line.p, 1));
          const share = Math.min(1, along) * line.touch;
          state.x = line.x + (landing.x - line.x) * share;
          state.z = line.z + (landing.z - line.z) * share;
          const span = Math.max(1e-4, 0.92 - line.p);
          const u = clamp((p - line.p) / span, 0, 1);
          const delta = shortestTurn(line.facing, landing.facing);
          const m0 = clamp(line.facingVel * span * AIR_TIME, -0.45, 0.45);
          state.facing =
            line.facing + (u * u * u - 2 * u * u + u) * m0 + (-2 * u * u * u + 3 * u * u) * delta;
          motion.roll = damp(motion.roll, 0, 8, dt);
        } else {
          const toGoal = Math.atan2(state.goalX - state.x, state.goalZ - state.z);
          let turn =
            state.strafe * STRAFE_CURVE + clamp(shortestTurn(state.heading, toGoal), -1, 1) * 2.5;
          const fromSlime = Math.hypot(state.x - avoid.x, state.z - avoid.z);
          if (fromSlime < 1.25 && !state.exitingOffscreen) {
            const away = Math.atan2(state.x - avoid.x, state.z - avoid.z);
            turn += clamp(shortestTurn(state.heading, away), -1, 1) * (1.25 - fromSlime) * 2.6;
          }
          const margin = Math.max(LANE_MARGIN, stage.margin);
          const curLane = stage.lane(state.x, state.z);
          if (state.enteringOffscreen && curLane >= margin && curLane <= 1 - margin) {
            state.enteringOffscreen = false;
          }
          const inX =
            !state.exitingOffscreen && !state.enteringOffscreen
              ? curLane < margin + 0.075
                ? (margin + 0.075 - curLane) / 0.075
                : curLane > 1 - margin - 0.075
                  ? -(curLane - (1 - margin - 0.075)) / 0.075
                  : 0
              : 0;
          const inZ =
            state.z < stage.far + 0.45
              ? (stage.far + 0.45 - state.z) / 0.45
              : state.z > stage.near - 0.45
                ? -(state.z - (stage.near - 0.45)) / 0.45
                : 0;
          if (inX !== 0 || inZ !== 0) {
            const away = Math.atan2(inX, inZ);
            turn += clamp(shortestTurn(state.heading, away), -1, 1) * Math.hypot(inX, inZ) * 6.5;
          }
          if (motion.final) turn *= 1 - smoothstep(0.2, LINE_UP, p);
          state.heading += turn * dt;
          const rawX = state.x + Math.sin(state.heading) * state.speed * dt;
          const rawZ = state.z + Math.cos(state.heading) * state.speed * dt;
          state.z = clamp(rawZ, stage.far, stage.near);
          const offClear = offscreenClearance(stage, state.z, 0.14);
          // While re-entering (or if slightly past margin), never snap him inward in a single frame.
          const minL = state.exitingOffscreen
            ? -offClear - 0.75
            : Math.min(margin, curLane - (state.enteringOffscreen ? 0.02 : 0));
          const maxL = state.exitingOffscreen
            ? 1 + offClear + 0.75
            : Math.max(1 - margin, curLane + (state.enteringOffscreen ? 0.02 : 0));
          const lane = clamp(stage.lane(rawX, state.z), minL, maxL);
          state.x = stage.worldX(lane, state.z);
          if (Math.abs(state.x - rawX) > 1e-5 || Math.abs(state.z - rawZ) > 1e-5) {
            const dx = state.x - fromX;
            const dz = state.z - fromZ;
            if (Math.hypot(dx, dz) > 1e-4) {
              state.heading +=
                shortestTurn(state.heading, Math.atan2(dx, dz)) * Math.min(1, dt * 10);
            }
          }
          const goalFacing = state.heading + state.strafe * 0.34;
          const sub = Math.max(1, Math.ceil(dt * 240));
          const h = dt / sub;
          for (let i = 0; i < sub; i++) {
            facingVel += (72 * shortestTurn(state.facing, goalFacing) - 17 * facingVel) * h;
            state.facing += facingVel * h;
          }
          const lateral = state.speed * turn;
          const roll = -clamp(0.65 * Math.atan(lateral / 9.81), -0.18, 0.18);
          motion.roll = damp(motion.roll, roll, 8, dt);
          if (motion.final && p >= LINE_UP) lineUp(stage, rest, p);
        }
        const release = motion.final ? 0.34 : 0.64;
        motion.tuck =
          smoothstep(0, 0.38, p) * (1 - smoothstep(release, motion.final ? 0.92 : 1, p));
        const since = p * AIR_TIME;
        const give = smoothstep(0, 0.07, since) * (1 - smoothstep(0.07, 0.24, since));
        motion.crouch = bounced ? give * BOUNCE_CROUCH : 0;
        motion.push = Math.max(
          1 - smoothstep(0, 0.28, p),
          motion.final ? 0 : 0.7 * smoothstep(0.75, 1, p),
        );
        motion.lean =
          (motion.final ? 0.07 + 0.05 * (1 - smoothstep(0.4, 1, p)) : 0.1) + motion.tuck * 0.08;
        // Once every part of his body & weapon is strictly past the viewport edge, pause off-screen.
        const airLane = stage.lane(state.x, state.z);
        const hideClear = offscreenClearance(stage, state.z, 0.14);
        if (
          state.exitingOffscreen &&
          ((state.offscreenSide < 0 && airLane <= -hideClear) ||
            (state.offscreenSide > 0 && airLane >= 1 + hideClear))
        ) {
          state.phase = "offscreen";
          state.exitingOffscreen = false;
          state.age = 0;
          state.y = 0;
          state.speed = 0;
          state.wait = 0.85 + random() * 0.9;
          motion.airborne = false;
          break;
        }
        if (p < 1) break;
        const over = Math.min(dt, state.age - AIR_TIME);
        state.y = 0;
        state.hops++;
        if (motion.final) {
          state.phase = "land";
          state.age = over;
          motion.airborne = false;
          touchX = state.x;
          touchZ = state.z;
          motion.landings++;
          const tl = state.age / LANDING;
          const s = 1 - (1 - Math.min(1, tl / SLIDE)) ** 2;
          state.x = touchX + (landing.x - touchX) * s;
          state.z = touchZ + (landing.z - touchZ) * s;
          state.facing += shortestTurn(state.facing, landing.facing) * Math.min(1, dt * 14);
          motion.crouch = LAND_CROUCH * smoothstep(0, 0.26, tl) * (1 - smoothstep(0.4, 1, tl));
          break;
        }
        // Straight back up on landing, strafing the other way and picking up bhop speed!
        state.strafe = -state.strafe;
        state.speed = Math.min(3.45, state.speed + 0.18);
        bounced = true;
        motion.bounces++;
        startHop(stage);
        state.age = over;
        const p2 = Math.min(1, state.age / AIR_TIME);
        motion.air = p2;
        state.y = 4 * HOP_HEIGHT * p2 * (1 - p2);
        velocity.y = HOP_SPEED * (1 - 2 * p2);
        const rel2 = motion.final ? 0.34 : 0.64;
        motion.tuck = smoothstep(0, 0.38, p2) * (1 - smoothstep(rel2, motion.final ? 0.92 : 1, p2));
        const since2 = p2 * AIR_TIME;
        motion.crouch =
          smoothstep(0, 0.07, since2) * (1 - smoothstep(0.07, 0.24, since2)) * BOUNCE_CROUCH;
        motion.push = Math.max(
          1 - smoothstep(0, 0.28, p2),
          motion.final ? 0 : 0.7 * smoothstep(0.75, 1, p2),
        );
        break;
      }
      case "land": {
        const t = state.age / LANDING;
        motion.crouch = LAND_CROUCH * smoothstep(0, 0.26, t) * (1 - smoothstep(0.4, 1, t));
        motion.crouching = false;
        const s = 1 - (1 - Math.min(1, t / SLIDE)) ** 2;
        state.x = touchX + (landing.x - touchX) * s;
        state.z = touchZ + (landing.z - touchZ) * s;
        state.facing += shortestTurn(state.facing, landing.facing) * Math.min(1, dt * 14);
        if (t < 1) break;
        state.phase = "idle";
        state.age = 0;
        state.speed = 0;
        state.wait = 2.6 + random() * 3.2;
        // ~32% of the time, land straight into a crouched peek holding an angle on the slime!
        if (random() < 0.32) {
          state.crouching = true;
          state.crouchTimer = 1.6 + random() * 1.8;
          motion.crouching = true;
        }
        break;
      }
    }
    motion.phase = state.phase;
    if (dt > 0) {
      velocity.x = (state.x - fromX) / dt;
      velocity.z = (state.z - fromZ) / dt;
      if (state.phase === "windup") {
        motion.groundSpeed = Math.hypot(velocity.x, velocity.z);
      }
    }
  }

  function clampTo(stage: BhopStage) {
    if (state.phase === "offscreen" || state.exitingOffscreen || state.enteringOffscreen) {
      return false;
    }
    const margin = Math.max(LANE_MARGIN, stage.margin);
    const clampPoint = (x: number, z: number) => {
      const nz = clamp(z, stage.far, stage.near);
      const nx = stage.worldX(clamp(stage.lane(x, nz), margin, 1 - margin), nz);
      return [nx, nz] as const;
    };
    const [nx, nz] = clampPoint(state.x, state.z);
    const dx = nx - state.x;
    const dz = nz - state.z;
    state.x = nx;
    state.z = nz;
    [state.goalX, state.goalZ] = clampPoint(state.goalX, state.goalZ);
    if (line.ready || state.phase === "land") {
      [landing.x, landing.z] = clampPoint(landing.x + dx, landing.z + dz);
      [line.x, line.z] = clampPoint(line.x + dx, line.z + dz);
      [touchX, touchZ] = clampPoint(touchX + dx, touchZ + dz);
    }
    return Math.hypot(dx, dz) > 1e-4;
  }

  return {
    state,
    motion,
    velocity,
    reset,
    step,
    clampTo,
    nudge,
    crouchFor,
    /** Standing (or crouched) between runs. */
    get resting() {
      return state.phase === "idle";
    },
    get offscreen() {
      return state.phase === "offscreen";
    },
  };
}

export function shortestTurn(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
