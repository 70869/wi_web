import {
  BoxGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  type MeshStandardMaterial,
  type Object3D,
  OrthographicCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  clamp,
  damp,
  disposeObject,
  disposeScene,
  loopWhileVisible,
  makeWander,
  smoothstep,
  warmUp,
} from "@/lib/rig";

/**
 * A creeper standing behind the Minecraft server card, head and shoulders over its top edge.
 * It rises into view with the card, follows the pointer with its head the way mobs do (its body
 * catches up after), perks up on hover, and clicking (or tapping) lights its fuse: it smoothly
 * glows and swells before bursting into 3D voxel smoke and creeper chunks that bounce off the
 * card, then rises back behind it. As in the game, backing the mouse away in time defuses it.
 *
 * World units are the model's own pixels (it's 26 tall); the orthographic camera maps them
 * evenly onto the box, so the box's CSS size sets how big it is.
 */

const MODEL_URL = "/assets/models/creeper.glb";
/** Model height plus explosion headroom, in model pixels: the box's height maps onto this. */
const VIEW_H = 44;
/** Bottom of the head (the neck pivot) and its top. */
const NECK = 18;
const HEAD_TOP = 26;
/** Turned a little toward the middle of the page. */
const BODY_YAW = -0.32;
/** Looking down on it a touch, so the top of its head shows. */
const CAM_PITCH = 0.2;

const FUSE_S = 1.15;
const EXPLODE_S = 1.35;
const HIDE_S = 1.0;
/** Past this share of the fuse there is no backing out. */
const FUSE_COMMIT = 0.7;
/** Backing the mouse this many head-widths away before then defuses it. */
const DEFUSE_DISTANCE = 3.2;
/** How far it looks to either side of the camera (radians). */
const MAX_TURN = 0.95;
/** How far the body turns after the head (radians either side of BODY_YAW). */
const BODY_FOLLOW = 0.5;
const POINTER_IDLE_MS = 2500;

const SPARK_COLORS = [0xd4d4cc, 0x9a9a92, 0xa6ff00, 0x78c850] as const;
const SMOKE_COLORS = [0xecece6, 0xc9c9c2, 0x91918b, 0x555551] as const;
const DEBRIS_COLORS = [0x54b948, 0x3a8e32, 0x256220, 0x8bd97c, 0x1c1c1c, 0x00ff88] as const;

type CreeperState = "idle" | "fuse" | "explode" | "hidden";

type Particle = {
  mesh: Mesh;
  mat?: MeshLambertMaterial;
  active: boolean;
  age: number;
  life: number;
  size: number;
  vx: number;
  vy: number;
  vz: number;
  rvx: number;
  rvy: number;
  rvz: number;
  /** Debris only: whether it has already bounced off the card. */
  bounced?: boolean;
};

export type CreeperSceneOptions = {
  box: HTMLElement;
  canvas: HTMLCanvasElement;
  /** The card it hides behind: it rises once this is in view, and only shows above its top. */
  cover: HTMLElement;
  onReady: () => void;
};

export function mountCreeperScene({ box, canvas, cover, onReady }: CreeperSceneOptions) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cursorHost = (cover.closest("section") as HTMLElement | null) ?? cover;
  let disposed = false;

  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    stencil: false,
    powerPreference: "low-power",
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 200);
  // Sun from above-left like the game's flat shading: tops brightest, sides a step darker.
  scene.add(new HemisphereLight(0xffffff, 0x5a5a5a, 2.2));
  const sun = new DirectionalLight(0xffffff, 1.6);
  sun.position.set(-3, 6, 4);
  scene.add(sun);

  // rise (peek offset) > turn (body yaw) > model
  const rise = new Group();
  const turn = new Group();
  turn.rotation.y = BODY_YAW;
  rise.add(turn);
  scene.add(rise);

  // Separate world-space particle pool for fuse sparks, smoke puffs, and debris chunks.
  const particlesGroup = new Group();
  scene.add(particlesGroup);
  const cubeGeo = new BoxGeometry(1, 1, 1);

  const sparks: Particle[] = Array.from({ length: 12 }, (_, i) => {
    const mat = new MeshLambertMaterial({
      color: SPARK_COLORS[i % SPARK_COLORS.length],
      transparent: true,
      opacity: 0,
    });
    const mesh = new Mesh(cubeGeo, mat);
    mesh.visible = false;
    particlesGroup.add(mesh);
    return {
      mesh,
      mat,
      active: false,
      age: 0,
      life: 0.5,
      size: 1,
      vx: 0,
      vy: 0,
      vz: 0,
      rvx: 0,
      rvy: 0,
      rvz: 0,
    };
  });

  const smokes: Particle[] = Array.from({ length: 16 }, (_, i) => {
    const mat = new MeshLambertMaterial({
      color: SMOKE_COLORS[i % SMOKE_COLORS.length],
      transparent: true,
      opacity: 0,
    });
    const mesh = new Mesh(cubeGeo, mat);
    mesh.visible = false;
    particlesGroup.add(mesh);
    return {
      mesh,
      mat,
      active: false,
      age: 0,
      life: 1,
      size: 4,
      vx: 0,
      vy: 0,
      vz: 0,
      rvx: 0,
      rvy: 0,
      rvz: 0,
    };
  });

  const debrisMaterials = DEBRIS_COLORS.map((color) => new MeshLambertMaterial({ color }));
  const debris: Particle[] = Array.from({ length: 18 }, (_, i) => {
    // Two accent green chunks out of the 18; the rest cycle through creeper body colors.
    const mat = i < 2 ? debrisMaterials[5] : debrisMaterials[(i - 2) % 5];
    const mesh = new Mesh(cubeGeo, mat);
    mesh.visible = false;
    particlesGroup.add(mesh);
    return {
      mesh,
      active: false,
      age: 0,
      life: 1,
      size: 1.5,
      vx: 0,
      vy: 0,
      vz: 0,
      rvx: 0,
      rvy: 0,
      rvz: 0,
    };
  });

  let head: Object3D | null = null;
  let legs: Object3D[] = [];
  const materials: MeshLambertMaterial[] = [];

  /** Nothing draws until the shaders and textures are in (see warmUp). */
  let warm = false;
  const wander = makeWander(0.75, 0.16);

  /** px per model pixel. */
  let s = 7;
  /** The card's top edge, in world units above the creeper's feet. */
  let coverTop = 14;

  function layout() {
    const rect = box.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    s = rect.height / VIEW_H;
    coverTop = (rect.bottom - cover.getBoundingClientRect().top) / s;
    const w = rect.width / s;
    renderer.setSize(rect.width, rect.height, false);
    camera.left = -w / 2;
    camera.right = w / 2;
    camera.top = VIEW_H / 2;
    camera.bottom = -VIEW_H / 2;
    camera.updateProjectionMatrix();
    const mid = VIEW_H / 2;
    camera.position.set(0, mid + Math.sin(CAM_PITCH) * 100, Math.cos(CAM_PITCH) * 100);
    camera.lookAt(0, mid, 0);
  }

  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(
    MODEL_URL,
    (gltf) => {
      if (disposed) {
        disposeObject(gltf.scene);
        return;
      }
      const model = gltf.scene;
      // It faces -z; turn it to the camera.
      model.rotation.y = Math.PI;
      turn.add(model);
      model.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        const src = mesh.material as MeshStandardMaterial;
        // Lambert: cheaper, and supports a gentle monotonic glow without a harsh flash.
        const mat = new MeshLambertMaterial({
          map: src.map,
          alphaTest: 0.2,
          side: DoubleSide,
          emissive: 0xdcffec,
          emissiveIntensity: 0,
        });
        src.dispose();
        mesh.material = mat;
        materials.push(mat);
      });
      head = model.getObjectByName("head") ?? null;
      legs = ["leg0", "leg1", "leg2", "leg3"].flatMap((n) => model.getObjectByName(n) ?? []);
      layout();
      rise.position.y = hiddenY();
      warmUp(renderer, scene, camera, () => disposed)
        .catch(() => {})
        .then(() => {
          if (disposed) return;
          warm = true;
          frame(0, 0);
          onReady();
        });
    },
    undefined,
    () => {},
  );

  // ----- input -----

  let visible = false;
  const pointer = { x: -1, y: -1, at: -Infinity };
  const onMove = (e: PointerEvent) => {
    if (!visible) return;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.at = performance.now();
  };
  const onClick = (e: MouseEvent) => {
    if (visible && !reduced && state === "idle" && overHead(e.clientX, e.clientY)) {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      // Only a mouse can back away: a tap leaves no pointer behind to follow.
      ignite((e as PointerEvent).pointerType === "mouse");
    }
  };
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("click", onClick);

  const _p = new Vector3();
  /** Head centre in client px, and its half size. */
  function headOnScreen(rect = box.getBoundingClientRect()) {
    if (!head) return null;
    head.getWorldPosition(_p);
    _p.y += (HEAD_TOP - NECK) / 2;
    _p.project(camera);
    return {
      x: rect.left + ((_p.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - _p.y) / 2) * rect.height,
      r: 5 * s,
    };
  }
  /** Over the part of its head that shows above the card. */
  function overHead(
    x: number,
    y: number,
    boxRect?: DOMRect,
    coverTopPx = cover.getBoundingClientRect().top,
  ) {
    const h = headOnScreen(boxRect);
    if (!h || peek < 0.6) return false;
    return Math.abs(x - h.x) < h.r && Math.abs(y - h.y) < h.r && y < coverTopPx;
  }

  // ----- particles -----

  function emitFuseSpark(sparkY: number) {
    const p = sparks.find((item) => !item.active);
    if (!p) return;
    p.active = true;
    p.age = 0;
    p.life = 0.45 + Math.random() * 0.2;
    p.size = 0.8 + Math.random() * 0.5;
    p.vx = (Math.random() - 0.5) * 5;
    p.vy = 7 + Math.random() * 6;
    p.vz = (Math.random() - 0.5) * 5;
    p.rvx = (Math.random() - 0.5) * 5;
    p.rvy = (Math.random() - 0.5) * 5;
    p.rvz = (Math.random() - 0.5) * 5;
    p.mesh.position.set((Math.random() - 0.5) * 4.5, sparkY, (Math.random() - 0.5) * 4.5);
    p.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    p.mesh.scale.setScalar(p.size);
    if (p.mat) p.mat.opacity = 0.85;
    p.mesh.visible = true;
  }

  function triggerExplosion(originY: number) {
    smokes.forEach((p, i) => {
      const angle = (i / smokes.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const speedH = 14 + Math.random() * 22;
      p.active = true;
      p.age = 0;
      p.life = 0.65 + Math.random() * 0.6;
      p.size = 3.0 + Math.random() * 2.2;
      p.vx = Math.cos(angle) * speedH;
      p.vy = 4 + Math.random() * 28;
      p.vz = Math.sin(angle) * speedH * 0.7;
      p.rvx = (Math.random() - 0.5) * 2.4;
      p.rvy = (Math.random() - 0.5) * 2.4;
      p.rvz = (Math.random() - 0.5) * 2.4;
      p.mesh.position.set(
        Math.cos(angle) * (0.5 + Math.random() * 1.5),
        originY + (Math.random() - 0.35) * 4,
        Math.sin(angle) * (0.5 + Math.random() * 1.5),
      );
      p.mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI,
      );
      p.mesh.scale.setScalar(0.01);
      if (p.mat) p.mat.opacity = 0.88;
      p.mesh.visible = true;
    });

    debris.forEach((p, i) => {
      const angle = (i / debris.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const speedH = 8 + Math.random() * 14;
      p.active = true;
      p.bounced = false;
      p.age = 0;
      p.life = 0.85 + Math.random() * 0.45;
      p.size = 1.1 + Math.random() * 0.9;
      p.vx = Math.cos(angle) * speedH;
      p.vy = 22 + Math.random() * 20;
      p.vz = Math.sin(angle) * (6 + Math.random() * 6);
      p.rvx = (Math.random() - 0.5) * 10;
      p.rvy = (Math.random() - 0.5) * 10;
      p.rvz = (Math.random() - 0.5) * 10;
      p.mesh.position.set(
        (Math.random() - 0.5) * 4,
        originY + (Math.random() - 0.5) * 5,
        (Math.random() - 0.5) * 4,
      );
      p.mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI,
      );
      p.mesh.scale.setScalar(p.size);
      p.mesh.visible = true;
    });
  }

  function hideAllParticles() {
    for (const p of sparks) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const p of smokes) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const p of debris) {
      p.active = false;
      p.mesh.visible = false;
    }
  }

  function stepParticles(dt: number) {
    const sparkDrag = Math.exp(-2 * dt);
    for (const p of sparks) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vx *= sparkDrag;
      p.vz *= sparkDrag;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rvx * dt;
      p.mesh.rotation.y += p.rvy * dt;
      p.mesh.rotation.z += p.rvz * dt;
      const u = p.age / p.life;
      p.mesh.scale.setScalar(p.size * (1 - smoothstep(0.25, 1, u)));
      if (p.mat) p.mat.opacity = 0.85 * (1 - smoothstep(0.3, 1, u));
    }

    const smokeDrag = Math.exp(-4.2 * dt);
    for (const p of smokes) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vx *= smokeDrag;
      p.vy *= smokeDrag;
      p.vz *= smokeDrag;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += (p.vy + 5) * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rvx * dt;
      p.mesh.rotation.y += p.rvy * dt;
      p.mesh.rotation.z += p.rvz * dt;
      const u = p.age / p.life;
      const pop = smoothstep(0, 0.1, p.age);
      const shrink = 1 - smoothstep(0.45, 1, u);
      p.mesh.scale.setScalar(p.size * pop * shrink);
      if (p.mat) p.mat.opacity = 0.88 * (1 - smoothstep(0.35, 1, u));
    }

    for (const p of debris) {
      if (!p.active) continue;
      p.age += dt;
      p.vy -= 82 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      // The card's top edge is solid the first time a chunk comes down on it.
      const rest = coverTop + p.size / 2;
      if (!p.bounced && p.vy < 0 && p.mesh.position.y < rest) {
        p.bounced = true;
        p.mesh.position.y = rest;
        p.vy *= -0.38;
        p.vx *= 0.6;
        p.rvx *= -0.5;
        p.rvz *= -0.5;
      }
      if (p.age >= p.life || (p.vy < 0 && p.mesh.position.y < coverTop - 4)) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.rotation.x += p.rvx * dt;
      p.mesh.rotation.y += p.rvy * dt;
      p.mesh.rotation.z += p.rvz * dt;
      const u = p.age / p.life;
      const fadeEnd = 1 - smoothstep(0.7, 1, u);
      const fadeCard = p.vy < 0 ? smoothstep(coverTop - 4, coverTop - 1.5, p.mesh.position.y) : 1;
      p.mesh.scale.setScalar(p.size * fadeEnd * fadeCard);
    }
  }

  // ----- state -----

  let state: CreeperState = "idle";
  let peek = 0;
  let peekVel = 0;
  let fuseAge = 0;
  let canDefuse = false;
  let defusing = false;
  let bodyYaw = BODY_YAW;
  let explodeAge = 0;
  let hiddenAge = 0;
  let sparkTimer = 0;
  let hoverPerk = 0;
  let pointerCursor = false;
  let lookYaw = 0;
  let lookPitch = 0;

  const hiddenY = () => coverTop - HEAD_TOP - 1;

  function setPointerCursor(active: boolean) {
    if (active === pointerCursor) return;
    pointerCursor = active;
    cursorHost.style.cursor = active ? "pointer" : "";
  }

  /** The blast knocks the card. `translate` is its own property, so Motion's transform is safe. */
  function bumpCard() {
    cover.animate(
      { translate: ["0 0", "0 9px", "0 -4px", "0 1.5px", "0 0"] },
      { duration: 520, easing: "ease-out" },
    );
  }

  function ignite(mouse: boolean) {
    if (state !== "idle") return;
    state = "fuse";
    canDefuse = mouse;
    defusing = false;
    fuseAge = 0;
    sparkTimer = 0;
    setPointerCursor(false);
  }

  function frame(t: number, dt: number) {
    if (!head || !warm) return;
    const now = performance.now();
    const boxRect = box.getBoundingClientRect();
    const card = cover.getBoundingClientRect();

    const hovering =
      !reduced && state === "idle" && overHead(pointer.x, pointer.y, boxRect, card.top);
    setPointerCursor(hovering);

    // Rise once the card is well into view; stay down while exploding or hidden.
    let want = smoothstep(0.95, 0.7, card.top / innerHeight) * (card.bottom > 0 ? 1 : 0);
    if (state === "explode" || state === "hidden") want = 0;
    if (reduced || !dt) {
      peek = want;
      peekVel = 0;
    } else if (state === "idle" || state === "fuse") {
      // Sub-stepped slow rise spring.
      const k = 70;
      const c = 1.8 * Math.sqrt(k);
      const n = Math.ceil(dt * 240);
      for (let i = 0; i < n; i++) {
        peekVel += (k * (want - peek) - c * peekVel) * (dt / n);
        peek += peekVel * (dt / n);
      }
    }

    let swell = 0;
    let glow = 0;
    let anticipation = 0;
    if (dt) {
      if (state === "fuse") {
        if (canDefuse && !defusing && fuseAge < FUSE_S * FUSE_COMMIT) {
          const h = headOnScreen(boxRect);
          defusing =
            !!h && Math.hypot(pointer.x - h.x, pointer.y - h.y) > h.r * 2 * DEFUSE_DISTANCE;
        }
        // Defusing runs the fuse back down, a little faster than it burned.
        fuseAge += defusing ? -1.6 * dt : dt;
        sparkTimer -= dt;
        if (defusing) {
          if (fuseAge <= 0) {
            state = "idle";
            fuseAge = 0;
          }
        } else if (sparkTimer <= 0) {
          sparkTimer += 0.11;
          emitFuseSpark(rise.position.y + HEAD_TOP + 0.5);
        }
        if (fuseAge >= FUSE_S) {
          state = "explode";
          explodeAge = 0;
          turn.visible = false;
          turn.scale.set(1, 1, 1);
          for (const m of materials) m.emissiveIntensity = 0;
          triggerExplosion(rise.position.y + 21.5);
          bumpCard();
        } else {
          const p = fuseAge / FUSE_S;
          swell = p * p;
          glow = smoothstep(0, 1, p) * 0.36;
          anticipation = smoothstep(0.82, 1, p);
        }
      } else if (state === "explode") {
        explodeAge += dt;
        if (explodeAge >= EXPLODE_S) {
          state = "hidden";
          hiddenAge = 0;
          hideAllParticles();
        }
      } else if (state === "hidden") {
        hiddenAge += dt;
        if (hiddenAge >= HIDE_S) {
          state = "idle";
          turn.visible = true;
          turn.scale.set(1, 1, 1);
          for (const m of materials) m.emissiveIntensity = 0;
          peek = 0;
          peekVel = 0;
          hoverPerk = 0;
          rise.position.y = hiddenY();
        }
      }

      stepParticles(dt);
    }

    hoverPerk = dt ? damp(hoverPerk, hovering ? 0.8 : 0, 10, dt) : hovering ? 0.8 : 0;

    if (turn.visible) {
      for (const m of materials) m.emissiveIntensity = glow;
      turn.scale.set(
        1 + 0.32 * swell + 0.06 * anticipation,
        1 + 0.14 * swell - 0.12 * anticipation,
        1 + 0.32 * swell + 0.06 * anticipation,
      );

      rise.position.y =
        hiddenY() * (1 - peek) + hoverPerk + (reduced ? 0 : Math.sin(t * 1.3) * 0.15);

      // Head: follows the pointer while it moves; otherwise looks around now and then.
      let yawGoal = 0;
      let pitchGoal = 0;
      const h = headOnScreen(boxRect);
      if (h && !reduced && now - pointer.at < POINTER_IDLE_MS && pointer.x >= 0) {
        // As if the pointer were on the glass, a few heads in front of it.
        const depth = 9 * s;
        yawGoal = Math.atan2(pointer.x - h.x, depth);
        pitchGoal = Math.atan2(pointer.y - h.y, depth);
      } else if (!reduced) {
        // Mostly at you, glancing either way now and then.
        const glance = wander(t);
        yawGoal = glance.yaw;
        pitchGoal = glance.pitch;
      } else {
        yawGoal = BODY_YAW;
      }
      // Its face stays in view, and it tips its head less the further it turns: a full nod in
      // profile reads as a broken neck.
      yawGoal = clamp(yawGoal, -MAX_TURN, MAX_TURN);
      pitchGoal = clamp(pitchGoal, -0.5, 0.7) * Math.cos(yawGoal) ** 2;
      // The head leads and the body shuffles round after it.
      const bodyGoal = BODY_YAW + clamp((yawGoal - BODY_YAW) * 0.55, -BODY_FOLLOW, BODY_FOLLOW);
      bodyYaw = dt ? damp(bodyYaw, bodyGoal, 2.4, dt) : bodyGoal;
      turn.rotation.y = bodyYaw;
      yawGoal -= bodyYaw;
      pitchGoal -= 0.25 * swell;
      lookYaw = dt ? damp(lookYaw, yawGoal, 9, dt) : yawGoal;
      lookPitch = dt ? damp(lookPitch, pitchGoal, 9, dt) : pitchGoal;
      // The model is turned to face +z, so its own axes are flipped.
      head.rotation.set(-lookPitch, lookYaw, 0, "YXZ");
      // Shuffles its feet gently while the fuse builds.
      const shuffle = swell * Math.sin(t * 14) * 0.22;
      legs.forEach((leg, i) => {
        leg.rotation.x = i % 2 ? shuffle : -shuffle;
      });
    }

    renderer.render(scene, camera);
  }

  const stopLoop = loopWhileVisible(box, frame, "100px 0px", (next) => {
    visible = next;
  });
  const ro = new ResizeObserver(layout);
  ro.observe(box);
  ro.observe(cover);

  return {
    dispose() {
      disposed = true;
      stopLoop();
      ro.disconnect();
      removeEventListener("pointermove", onMove);
      removeEventListener("click", onClick);
      setPointerCursor(false);
      disposeScene(scene, renderer);
    },
  };
}
