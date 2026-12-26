import {
  AdditiveBlending,
  type Bone,
  BoxGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  Scene,
  ShaderMaterial,
  type SkinnedMesh,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { type BhopStage, makeBhop } from "@/lib/ctaBhop";
import { type CtaAimMode, type CtaHit, type CtaWeapon, makeCtaIdle } from "@/lib/ctaIdle";
import {
  KNOCK,
  makeCtaRagdoll,
  makeDissolve,
  makeKnockout,
  PUNT,
  puntDirection,
  type RagdollStage,
  REPUNT,
} from "@/lib/ctaRagdoll";
import {
  KARAMBIT_MOUNT_ON_FBI_WEAPON_HAND_R,
  M4_MAG_IN_FBI_HAND_L,
  M4_MOUNT_ON_FBI_WEAPON_HAND_R,
  M4_RELOAD_TIMES,
  retargetCs2Clips,
} from "@/lib/retargetCs2";
import {
  aimSegment,
  clamp,
  damp,
  disposeObject,
  disposeScene,
  loopWhileVisible,
  smoothstep,
  warmUp,
} from "@/lib/rig";
import { subscribeTheme } from "@/lib/theme";

const CAMERA_DISTANCE = 4.4;
const CAMERA_HEIGHT = 0.92;
const FOOTER_OVERHANG = 28;
/** Positions along the floor in metres. The footer line is at z = 0. */
const AGENT_DEPTH = { desktop: -2.9, phone: -1.75 };
const SLIME_DEPTH = { start: -6.5, far: -8.55, near: -2.4 };
/** Gap (px) between the character and the copy's edge on desktop. */
const COPY_GAP = 44;
/** Approximate half-width of the posed character + rifle (metres). */
const AGENT_HALF_WIDTH = 0.62;
/** His measured height (metres), for sizing the stage before (or without, on phones) the model. */
const AGENT_HEIGHT = 1.98;
const UP = new Vector3(0, 1, 0);
/** Press on him and hold this long (ms), or drag this far (px), and he is grabbed, not punted. */
const GRAB_HOLD = 180;
const GRAB_MOVE = 6;
/** Between runs he fidgets like a CS player (knife-ground, quick-switch, crouch-peek, reload). */
const FIDGET_EVERY = 11;
/** Shots per M4A1-S burst cycle before he ejects the spent mag and reloads. */
const MAG_SIZE = 5;
/** How close (px) a click has to land to hit the slime; fingers need more room. */
const SLIME_REACH = { desktop: 32, phone: 46 };
/** How long (ms) after cursor movement the CT and slime keep glancing at the user's pointer. */
const POINTER_IDLE_MS = 2600;
/** Exact M4A1-S suppressor muzzle tip in `m4a1s.glb` local space (metres). */
const MUZZLE_LOCAL = new Vector3(0.002, 0.118, 0.845);
/** Number of reusable green voxel droplets in the slime hit splatter pool. */
const SPLATTER_COUNT = 10;
/** Maximum spent magazines allowed on the floor at once. */
const MAX_DROPPED_MAGS = 3;
/** Headroom for the top of a hop (metres), so his head never leaves the canvas. */
const HOP_ROOM = 0.45;
/** How far back into the stage the hop runs may go. */
const HOP_FAR = -7.4;

type WeaponSlot = {
  root: Object3D;
  mount: typeof M4_MOUNT_ON_FBI_WEAPON_HAND_R;
};

type DroppedMag = {
  mesh: Mesh;
  vel: Vector3;
  spin: Vector3;
  age: number;
  baseScale: Vector3;
};

type SplatterDrop = {
  mesh: Mesh;
  vel: Vector3;
  spin: Vector3;
  age: number;
  life: number;
  active: boolean;
};

type Agent = {
  idle: ReturnType<typeof makeCtaIdle>;
  ragdoll: ReturnType<typeof makeCtaRagdoll>;
  dissolve: ReturnType<typeof makeDissolve>;
  height: number;
  meshes: Mesh[];
  skinnedMeshes: SkinnedMesh[];
  soles: Sole[];
  weapons: Record<CtaWeapon, WeaponSlot>;
  weaponHand: Bone;
  m4Mag: Mesh | undefined;
  handMag: Mesh | undefined;
  muzzleAnchor: Object3D;
};

type Sole = { mesh: SkinnedMesh; vertices: number[]; ankle: Bone; ball: Bone };

type CtaSceneOptions = {
  box: HTMLElement;
  canvas: HTMLCanvasElement;
  section: HTMLElement;
  heading: HTMLElement;
  onReady: () => void;
};

/** Keep one outsole vertex per small patch. The mesh follows both the ankle and toe joints. */
function findSoles(
  model: Object3D,
  leftAnkle: Bone,
  rightAnkle: Bone,
  leftBall: Bone,
  rightBall: Bone,
): Sole[] {
  const point = new Vector3();
  const leftX = leftAnkle.getWorldPosition(point).x;
  const rightX = rightAnkle.getWorldPosition(point).x;
  const centre = (leftX + rightX) / 2;
  const leftIdx = Number(leftX > centre);
  const footBones =
    leftIdx === 1
      ? [
          { ankle: rightAnkle, ball: rightBall },
          { ankle: leftAnkle, ball: leftBall },
        ]
      : [
          { ankle: leftAnkle, ball: leftBall },
          { ankle: rightAnkle, ball: rightBall },
        ];
  const patches = [
    new Map<string, { vertex: number; y: number }>(),
    new Map<string, { vertex: number; y: number }>(),
  ];
  let soles: Sole[] = [];
  model.traverse((node) => {
    const mesh = node as SkinnedMesh;
    if (!mesh.isSkinnedMesh || soles.length) return;
    for (const patch of patches) patch.clear();
    for (let vertex = 0; vertex < mesh.geometry.attributes.position.count; vertex++) {
      mesh.getVertexPosition(vertex, point).applyMatrix4(mesh.matrixWorld);
      if (point.y > 0.027) continue;
      const patch = patches[Number(point.x > centre)];
      if (!patch) continue;
      const key = `${Math.floor(point.x / 0.045)}:${Math.floor(point.z / 0.045)}`;
      if (point.y < (patch.get(key)?.y ?? Infinity)) patch.set(key, { vertex, y: point.y });
    }
    if (patches.every((patch) => patch.size > 0)) {
      soles = patches.map((patch, i) => ({
        mesh,
        vertices: Array.from(patch.values(), ({ vertex }) => vertex),
        ankle: footBones[i]?.ankle ?? leftAnkle,
        ball: footBones[i]?.ball ?? leftBall,
      }));
    }
  });
  return soles;
}

/** The floor plane (metres), from the footer line (z = 0) back into the stage. */
const FLOOR = { depth: 24, width: 60 };

/**
 * The ground the characters share, all in one shader: a soft pool of light across the stage, a
 * brighter spot under each character, and their contact shadows. No pattern, so nothing to
 * alias or read as lines; nothing draws in front of the footer line (z > 0).
 *
 * Shadow slots in `blobs`: 0 and 1 the boots, 2 the slime, 3 his body when it lies on the floor.
 * Each is (x, z, radius x, radius z), with its opacity in the same component of `blobOpacity`.
 */
function makeFloor() {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      /** --ink: light on the dark stage, dark on the light one. */
      color: { value: new Color("#f7f7f2") },
      /** Stage centre (x) and half width (metres), for the side fade. */
      centre: { value: 0 },
      halfWidth: { value: 3 },
      strength: { value: 1 },
      /** Floor points under the agent and the slime: (x, z, weight). Weight 0 hides that spot. */
      focusA: { value: new Vector3() },
      focusB: { value: new Vector3() },
      blobs: { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] },
      // Spelled out: a Vector4's w defaults to 1, which would show the body shadow.
      blobOpacity: { value: new Vector4(0, 0, 0, 0) },
      /** (cos, sin) of each boot shadow's yaw about y so it aligns with the actual foot direction. */
      bootAxes: { value: [new Vector2(1, 0), new Vector2(1, 0)] },
      /** Soft ambient ground shadow under the CT's stance / mid-air jump: (x, z, radius, opacity). */
      agentAmbient: { value: new Vector4(0, 0, 0.5, 0) },
      /** (cos, sin) of the body shadow's turn about y. */
      bodyAxis: { value: new Vector2(1, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform float centre;
      uniform float halfWidth;
      uniform float strength;
      uniform vec3 focusA;
      uniform vec3 focusB;
      uniform vec4 blobs[4];
      uniform vec4 blobOpacity;
      uniform vec2 bootAxes[2];
      uniform vec4 agentAmbient;
      uniform vec2 bodyAxis;
      varying vec3 vWorld;

      // Dave Hoskins' hash without sine: stable on mobile GPUs.
      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      // Across the screen rather than the floor: -1..1 at the canvas edges at any depth, since
      // the off-axis frustum widens with distance. A fade in world x draws a dome on phones.
      float lane(float x, float depth) {
        return x / (halfWidth * (cameraPosition.z + depth) / cameraPosition.z);
      }

      // A soft spot of light around f.xy, r metres across (a little longer in depth).
      float spot(vec2 w, vec3 f, float r) {
        vec2 d = (w - f.xy) / vec2(r, r * 1.2);
        return f.z * exp(-dot(d, d));
      }

      // Soft contact shadow profile for the slime and ragdoll body.
      float shade(vec2 d, float opacity) {
        float t = length(d);
        float profile = t < 0.592
          ? mix(1.0, 0.46, clamp((t - 0.094) / 0.498, 0.0, 1.0))
          : mix(0.46, 0.0, clamp((t - 0.592) / 0.408, 0.0, 1.0));
        return 1.0 - opacity * profile;
      }

      // Smooth oriented Gaussian contact shadow for each CT boot (no piecewise creases).
      float bootShade(vec2 w, vec4 blob, vec2 axis, float opacity) {
        vec2 r = w - blob.xy;
        vec2 local = vec2(dot(r, vec2(axis.x, -axis.y)), dot(r, axis.yx))
          / max(blob.zw, vec2(1e-3));
        return opacity * exp(-2.7 * dot(local, local));
      }

      void main() {
        vec2 w = vWorld.xz;
        float depth = -w.y;
        float l = lane(w.x - centre, depth);
        // Into the depth the pool rises over the first 1.6 m, then decays exponentially, so it
        // has no far edge however hard perspective squeezes it.
        float broad = exp(-1.1 * l * l) * smoothstep(0.0, 1.6, depth)
          * exp(-max(depth - 2.5, 0.0) / 3.2);
        // Dark stage (light ink): keep the ambient lift whisper-subtle so the floor blends into
        // #0a0a0a instead of reading as a grey slab, with wide, soft pools under each character
        // just bright enough for their contact shadows to ground them. On the light stage, paper
        // can't get any brighter, so a faint grey plane without spots lets the shadows ground them.
        bool dark = dot(color, vec3(0.2126, 0.7152, 0.0722)) > 0.5;
        float darkLit = broad * 0.02 + (spot(w, focusA, 1.25) + spot(w, focusB, 0.95)) * 0.032;
        float ink = dark ? min(darkLit, 0.055) : broad * 0.06;
        float sides = dark
          ? 1.0 - smoothstep(0.55, 1.05, abs(l))
          : 1.0 - smoothstep(0.8, 1.15, abs(l));
        float front = dark ? smoothstep(0.0, 1.8, depth) : smoothstep(0.0, 0.5, depth);
        float a = ink * sides * front * (1.0 - smoothstep(7.0, 16.0, depth)) * strength;

        // Soft-union the two oriented boot shadows so overlapping feet never double-darken into
        // a harsh smudge, then blend gently with the diffused ambient stance/jump shadow.
        float b0 = bootShade(w, blobs[0], bootAxes[0], blobOpacity.x);
        float b1 = bootShade(w, blobs[1], bootAxes[1], blobOpacity.y);
        float boots = min(max(b0, b1) + 0.16 * min(b0, b1), 0.9);
        vec2 da = (w - agentAmbient.xy) / max(agentAmbient.z, 1e-3);
        float amb = agentAmbient.w * exp(-2.1 * dot(da, da));
        float light = (1.0 - boots) * (1.0 - amb);
        light *= shade((w - blobs[2].xy) / max(blobs[2].zw, vec2(1e-3)), blobOpacity.z);
        vec2 r = w - blobs[3].xy;
        vec2 body = vec2(dot(r, vec2(bodyAxis.x, -bodyAxis.y)), dot(r, bodyAxis.yx));
        light *= shade(body / max(blobs[3].zw, vec2(1e-3)), blobOpacity.w);
        // Black shadow over the ink.
        float s = 1.0 - light;
        float alpha = s + a * (1.0 - s);
        if (alpha < 0.0005) discard;
        // Static grain of about one 8-bit step: a faint gradient over near-black bands without.
        // It fades in below the first 8-bit step (alpha 0.002), so that step is dithered too and
        // neither it nor the grain switching on leaves a contour.
        float grain = (hash12(gl_FragCoord.xy) - 0.5) * (1.6 / 255.0) * smoothstep(0.0005, 0.002, alpha);
        // Blending happens on encoded values, so encode the ink alone: encoding after dividing
        // by alpha lifts the dim ink a shadow leaves, and the shadow would brighten the floor.
        vec3 tint = linearToOutputTexel(vec4(color, 1.0)).rgb;
        gl_FragColor = vec4(tint * a * (1.0 - s) / alpha, alpha + grain);
      }
    `,
  });
  const floor = new Mesh(new PlaneGeometry(FLOOR.width, FLOOR.depth), material);
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -FLOOR.depth / 2;
  // Drawn before the characters.
  floor.renderOrder = -1;
  return floor;
}

export function mountCtaScene({ box, canvas, section, heading, onReady }: CtaSceneOptions) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    stencil: false,
    powerPreference: "low-power",
  });
  renderer.outputColorSpace = SRGBColorSpace;
  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 0.1, 30);

  scene.add(new HemisphereLight(0xffffff, 0x3a3a36, 1.6));
  const key = new DirectionalLight(0xffffff, 2.3);
  key.position.set(-2.5, 3, 4);
  const rim = new DirectionalLight(0x00ff88, 1.8);
  rim.position.set(3, 2.5, -2);
  scene.add(key, rim);

  const agentRoot = new Group();
  const slimeRoot = new Group();
  const floor = makeFloor();
  scene.add(floor, agentRoot, slimeRoot);
  const floorUniforms = floor.material.uniforms;
  const bootContacts = [new Vector3(), new Vector3()];
  const bootAnklePos = new Vector3();
  const bootBallPos = new Vector3();
  /** The agent's floor spot follows agentRoot unless `held` (see setAgentFocus). */
  const agentFocus = { x: 0, z: 0, weight: 1, held: false };

  let disposed = false;
  let ready = false;
  let warming = false;
  let agent: Agent | undefined;
  let slimeLoaded = false;
  let agentLoading = false;
  let agentFailed = false;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // One measurement for the breakpoint everywhere: clientWidth rounds, the rect doesn't, and
  // at a fractional width just under 768 the two would disagree about whether he exists.
  const isPhone = () => section.getBoundingClientRect().width < 768;
  let phone = isPhone();
  let laidOut = false;
  let pixelsPerMetre = 250;
  let stageWidth = 1;
  let viewHeight = 1;
  let shadowStrength = 0.55;
  /** Left end of the slime's lane on desktop: right of the copy, so it never hops behind it. */
  let slimeMinX = 0.48;
  /** How much of his shadow is the lying body's (setBodyBlob) rather than the boots'. */
  let bodyWeight = 0;
  /**
   * How fast his boot shadows fade as he rises. On the dark stage a shadow only shows as a hole
   * in the pool of light, so it has to keep its weight in the air or it leaves a bright streak.
   */
  let airFade = 8;
  const point = new Vector3();
  const screen = new Vector3();
  const raycaster = new Raycaster();
  const ndc = new Vector2();
  const slimeLookTarget = new Vector3();
  const muzzlePos = new Vector3();
  const hitDir = new Vector3();
  const cursorWorld = new Vector3();
  const magAxis = new Vector3();
  const magQuat = new Quaternion();
  const magFlat = new Quaternion();
  const magScale = new Vector3();
  let elapsed = 0;

  // Reusable combat & hit-reaction FX meshes (zero per-shot allocation).
  const muzzleMat = new MeshBasicMaterial({
    color: 0xfff0b8,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const muzzleFlash = new Mesh(new SphereGeometry(0.052, 8, 6), muzzleMat);
  muzzleFlash.visible = false;
  muzzleFlash.scale.set(0.9, 0.9, 1.9);
  scene.add(muzzleFlash);

  const tracerMat = new MeshBasicMaterial({
    color: 0xffe69a,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const tracer = new Mesh(new BoxGeometry(0.011, 0.011, 1), tracerMat);
  tracer.visible = false;
  scene.add(tracer);

  const splatterGeo = new BoxGeometry(0.054, 0.054, 0.054);
  const splatterMat = new MeshLambertMaterial({
    color: 0x5be36b,
    emissive: 0x165920,
    transparent: true,
    opacity: 0.92,
  });
  const splatterPool: SplatterDrop[] = Array.from({ length: SPLATTER_COUNT }, () => {
    const mesh = new Mesh(splatterGeo, splatterMat);
    mesh.visible = false;
    scene.add(mesh);
    return {
      mesh,
      vel: new Vector3(),
      spin: new Vector3(),
      age: 0,
      life: 0.6,
      active: false,
    };
  });

  const fx = {
    muzzleAge: 1,
    muzzleLife: 0.055,
    tracerAge: 1,
    tracerLife: 0.095,
  };
  const droppedMags: DroppedMag[] = [];
  const reloadMag = { active: false, dropped: false, seated: false };
  const combat = {
    ammo: MAG_SIZE,
    nextShotAt: 1.9,
    reloadQueuedAt: -1,
    nextActionAt: 1.4,
  };
  const slimeMats: MeshStandardMaterial[] = [];

  /** Global pointer state so both the CT and the slime feel aware of the visitor on the page. */
  const pointer = {
    x: 0,
    y: 0,
    lastMove: -1e9,
    inside: false,
    onControl: false,
    active: false,
    mouse: false,
  };
  /**
   * A press on him: a quick click punts (see click), holding on grabs him with the cursor like
   * a phys gun. `depth` is how far along the cursor's ray the held point stays.
   */
  let press:
    | {
        pointer: number;
        x: number;
        y: number;
        at: number;
        hit: Vector3;
        held: boolean;
        depth: number;
      }
    | undefined;
  const cursor = { x: 0, y: 0 };
  const grabGoal = new Vector3();
  const dropped = {
    active: false,
    slot: null as WeaponSlot | null,
    vel: new Vector3(),
    spin: new Vector3(),
    spinQuat: new Quaternion(),
    axis: new Vector3(),
    flat: new Quaternion(),
  };
  const bhop = makeBhop();
  /** Click → ragdoll → lie there → dissolve → drop back in at home (see ctaRagdoll). */
  const knock = makeKnockout();
  /** Where he stands when the scene starts, and where he respawns. */
  const home = { x: 0, z: AGENT_DEPTH.desktop };
  /** Top of the canvas at the footer line (metres above the floor), for the ragdoll's ceiling. */
  let viewTop = 2.5;
  /** The dissolve's burning edge: the theme accent. */
  const burn = new Color("#00ff88");
  /** The ragdoll's box: the visible floor, from just behind the footer line to the far wall. */
  const ragStage: RagdollStage = {
    minX: (z) => stage.worldX(0.02, z),
    maxX: (z) => stage.worldX(0.98, z),
    near: -0.3,
    far: -8.6,
    ceiling: (z) =>
      CAMERA_HEIGHT + ((viewTop - CAMERA_HEIGHT) * (CAMERA_DISTANCE - z)) / CAMERA_DISTANCE - 0.02,
  };
  /** Root height that puts his boots on the floor while standing. */
  let standY = 0;
  const depthRatio = (z: number) => (CAMERA_DISTANCE - z) / CAMERA_DISTANCE;
  const stage: BhopStage = {
    lane: (x, z) => 0.5 + (x / stageWidth - 0.5) / depthRatio(z),
    worldX: (lane, z) => stageWidth * (0.5 + (lane - 0.5) * depthRatio(z)),
    rests: [[0.1, 0.9]],
    margin: 0.1,
    near: AGENT_DEPTH.desktop,
    far: HOP_FAR,
  };
  let suppressClick = false;
  const previousTouchAction = section.style.touchAction;
  const previousCursor = section.style.cursor;

  const slime = {
    x: phone ? 0.5 : 0.76,
    z: SLIME_DEPTH.start,
    y: 0,
    yaw: -0.48,
    age: 0,
    wait: 0.65,
    duration: 0.62,
    hopping: false,
    fromX: 0,
    fromZ: 0,
    toX: 0,
    toZ: 0,
    height: 0,
    direction: -1,
    squash: { value: 0, velocity: 0 },
    /** Minecraft-style red hurt flash timer (seconds). */
    hurt: 0,
    /** Panic flee timer (seconds): rapid hops away after being shot, slashed, or poked. */
    panic: 0,
    /** Cooldown before cursor proximity can startle it again. */
    pokeCooldown: 0,
  };

  function layout() {
    const sectionRect = section.getBoundingClientRect();
    const headingRect = heading.getBoundingClientRect();
    if (sectionRect.width === 0) return;
    const width = sectionRect.width;
    const nextPhone = width < 768;
    // Phones show the slime alone and never fetch him; the first desktop layout does.
    if (!nextPhone) loadAgent();
    if (!ready) {
      reveal();
      return;
    }
    const standing = agent?.height ?? AGENT_HEIGHT;
    const resetFacing = !laidOut || nextPhone !== phone;
    if (phone !== nextPhone) {
      phone = nextPhone;
      slime.x = phone ? 0.5 : 0.76;
      slime.y = 0;
      slime.age = 0;
      slime.hopping = false;
    }
    const copyEdge = headingRect.left - sectionRect.left;
    const titleHeight = sectionRect.bottom - headingRect.top;
    pixelsPerMetre = phone
      ? clamp(width * 0.3, 83, 164)
      : Math.min((copyEdge - 32 - width * 0.023) / 1.1, (titleHeight + 47) / standing) * 1.28;
    agentRoot.visible = !phone && !bhop.offscreen;
    const depth = phone ? AGENT_DEPTH.phone : AGENT_DEPTH.desktop;
    /** How much smaller he looks for standing back: screen size scales by this. */
    const shrink = CAMERA_DISTANCE / (CAMERA_DISTANCE - depth);
    const nearest = CAMERA_DISTANCE / (CAMERA_DISTANCE - depth - 0.3);
    const neededHeight = Math.ceil(
      (CAMERA_HEIGHT +
        (standing + Math.max(HOP_ROOM, KNOCK.DROP_HEIGHT) - CAMERA_HEIGHT) * nearest) *
        pixelsPerMetre +
        56,
    );
    // Cover at least the whole section height (never cut the canvas partway down `#contact`), and
    // allow up to 120 px of upward headroom on short viewports so jumps & drops never slice his head.
    const height = Math.min(
      Math.ceil(sectionRect.height) + 120,
      Math.max(Math.ceil(sectionRect.height), neededHeight),
    );
    viewHeight = height + FOOTER_OVERHANG;
    box.style.top = `${sectionRect.height - height}px`;
    box.style.bottom = `${-FOOTER_OVERHANG}px`;
    stageWidth = width / pixelsPerMetre;
    floor.position.x = stageWidth / 2;
    floor.material.uniforms.centre.value = stageWidth / 2;
    floor.material.uniforms.halfWidth.value = stageWidth / 2;
    // Where his centre should land on screen, then back through the perspective to the floor.
    const halfPx = AGENT_HALF_WIDTH * pixelsPerMetre * shrink;
    const safeMargin = clamp(halfPx / width + 0.02, 0.08, 0.22);
    // Phones: in from the right edge, with room for his shoulder and the turn of his body.
    const screenX = phone
      ? width - 22 - halfPx * 1.35
      : Math.max(halfPx + 8, copyEdge - COPY_GAP - halfPx);
    const centre = stageWidth / 2;
    const homeX = centre + (screenX / pixelsPerMetre - centre) / shrink;
    home.x = homeX;
    home.z = depth;
    viewTop = height / pixelsPerMetre;
    stage.near = depth;
    stage.margin = safeMargin;
    // He may finish a run left or right of the copy (desktop), anywhere across a phone.
    const copyRight = (headingRect.right - sectionRect.left + 40) / width;
    // The heading's box runs wider than its words; the slime only has to clear the words (and
    // the buttons under them, which are narrower).
    const words = document.createRange();
    words.selectNodeContents(heading);
    const wordsRight = (words.getBoundingClientRect().right - sectionRect.left + 40) / width;
    slimeMinX = Math.max(0.48, Math.min(0.84, wordsRight));
    stage.rests = phone
      ? [[0.12, 0.88]]
      : [
          [safeMargin, Math.max(safeMargin + 0.02, (copyEdge - COPY_GAP) / width - 0.03)],
          [Math.min(1 - safeMargin - 0.02, copyRight), 1 - safeMargin],
        ];
    // A knockout only survives a resize: switching layouts brings him straight back.
    if (resetFacing && knock.phase !== "live") endKnockout();
    if (resetFacing) {
      if (!phone) slime.x = Math.max(slime.x, slimeMinX);
      agentRoot.position.set(homeX, standY, depth);
      stepSlime(0);
      bhop.reset(homeX, depth, slimeBearing());
      // A teleport: forget the springs, plants and velocity that followed the old spot.
      agent?.idle.resync();
      agent?.idle.setFacing(bhop.state.facing);
      // The live motion, so the pose doesn't read its hop and landing counters as new events.
      agent?.idle.pose(elapsed, 0, null, bhop.motion);
      laidOut = true;
    } else if (knock.phase === "live") {
      // Keep him (and any active landing line) inside the resized stage. (A ragdoll lives in
      // world space and keeps to the new walls itself.)
      if (bhop.clampTo(stage)) agent?.idle.resync();
      const { state } = bhop;
      agentRoot.position.set(state.x, standY + state.y, state.z);
    }

    // An off-axis perspective frustum puts the y=0 foreground on the footer line. The eye is
    // above that floor, so objects into the depth of the scene rise toward the horizon.
    camera.position.set(stageWidth / 2, CAMERA_HEIGHT, CAMERA_DISTANCE);
    const nearScale = camera.near / CAMERA_DISTANCE;
    const halfWidth = stageWidth / 2;
    camera.projectionMatrix.makePerspective(
      -halfWidth * nearScale,
      halfWidth * nearScale,
      (height / pixelsPerMetre - CAMERA_HEIGHT) * nearScale,
      (-FOOTER_OVERHANG / pixelsPerMetre - CAMERA_HEIGHT) * nearScale,
      camera.near,
      camera.far,
    );
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld(true);
    renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 1.6));
    renderer.setSize(width, viewHeight, false);
    if (agent && bhop.resting && !agent.idle.stepping && knock.phase === "live") {
      agentRoot.position.y = standY;
      // Stand him fresh on this floor before measuring where his soles are (mid-gesture too).
      agent.idle.resync(true);
      agent.idle.pose(elapsed, 0, null, bhop.motion);
      groundBoots("align");
      standY = agentRoot.position.y;
    }
    // Planted boots are held in world space, at this floor height.
    agent?.idle.setGround(standY);
    if (ready) draw(0);
  }

  function groundBoots(mode: "shadow" | "align" | "clamp" = "shadow") {
    const ambient = floorUniforms.agentAmbient.value as Vector4;
    if (!agent?.soles.length) {
      ambient.w = 0;
      return;
    }
    agentRoot.updateMatrixWorld(true);
    let lowest = Infinity;
    for (const [index, sole] of agent.soles.entries()) {
      const contact = bootContacts[index];
      if (!contact) continue;
      let minY = Infinity;
      let sumX = 0;
      let sumZ = 0;
      const count = sole.vertices.length || 1;
      for (const vertex of sole.vertices) {
        sole.mesh.getVertexPosition(vertex, point).applyMatrix4(sole.mesh.matrixWorld);
        if (point.y < minY) minY = point.y;
        sumX += point.x;
        sumZ += point.z;
      }
      // Center each boot shadow on the true sole centroid (never jumps from heel to toe) while
      // using the exact lowest sole vertex for floor height & anti-clipping.
      contact.set(sumX / count, minY, sumZ / count);
      lowest = Math.min(lowest, minY);
    }
    let lift = 0;
    if (mode === "align") {
      lift = -lowest;
    } else if (mode === "clamp") {
      // Never allow either boot sole to clip below the floor plane (y = 0).
      if (lowest < 0) {
        lift = -lowest;
      } else if (
        !bhop.motion.airborne &&
        knock.phase === "live" &&
        bhop.state.phase !== "walk" &&
        lowest < 0.08
      ) {
        // Keep planted boots flush on the ground during idle, crouch, turns, windup, and landing.
        lift = -lowest;
      }
    }
    if (lift !== 0) {
      agentRoot.position.y += lift;
      agentRoot.updateMatrixWorld(true);
    }
    const agentLane = stage.lane(agentRoot.position.x, agentRoot.position.z);
    const edgeFade = 1 - smoothstep(0.46, 0.56, Math.abs(agentLane - 0.5));
    const visibleFactor =
      phone || !agentRoot.visible || bhop.offscreen ? 0 : (1 - bodyWeight) * edgeFade;
    const bootAxes = floorUniforms.bootAxes.value as Vector2[];
    let midX = 0;
    let midZ = 0;
    let minHeight = Infinity;
    for (const [index, sole] of agent.soles.entries()) {
      const contact = bootContacts[index];
      if (!contact) continue;
      const height = Math.max(0, contact.y + lift);
      minHeight = Math.min(minHeight, height);
      // Slight shadow projection shift along the key light (-2.5, 3, 4) as a boot rises.
      const sx = contact.x + height * 0.16;
      const sz = contact.z - height * 0.2;
      midX += sx;
      midZ += sz;
      // Rotate each boot shadow to match the actual foot direction (ankle -> ball in XZ).
      sole.ankle.getWorldPosition(bootAnklePos);
      sole.ball.getWorldPosition(bootBallPos);
      const fx = bootBallPos.x - bootAnklePos.x;
      const fz = bootBallPos.z - bootAnklePos.z;
      const fLen = Math.hypot(fx, fz);
      if (fLen > 0.025) {
        bootAxes[index]?.set(fz / fLen, fx / fLen);
      } else {
        bootAxes[index]?.set(Math.cos(agentRoot.rotation.y), Math.sin(agentRoot.rotation.y));
      }
      // Boot-sized contact shadow (actual FBI boot: ~19cm wide x 34cm long) that softens & fades
      // rapidly as the foot lifts so airborne hops never leave two sharp floating ovals.
      const spread = Math.min(0.28, height) * 0.65;
      const opacity = (shadowStrength * 0.78 * visibleFactor) / (1 + height * (airFade * 1.35 + 4));
      setBlob(index, sx, sz, 0.12 + spread * 0.65, 0.215 + spread * 0.75, opacity);
    }
    const n = agent.soles.length || 1;
    const stanceHeight = Number.isFinite(minHeight) ? minHeight : 0;
    // Soft ambient shadow under his body: subtly grounds his stance and carries smoothly through hops.
    const ambRadius = 0.44 + Math.min(0.45, stanceHeight) * 0.6;
    const ambOpacity = (shadowStrength * 0.24 * visibleFactor) / (1 + stanceHeight * 2.2);
    ambient.set(midX / n + 0.04, midZ / n - 0.06, ambRadius, ambOpacity);
  }

  /** Contact shadow `slot` of the floor (see makeFloor): centre and radii in metres. */
  function setBlob(slot: number, x: number, z: number, rx: number, rz: number, opacity: number) {
    (floorUniforms.blobs.value as Vector4[])[slot]?.set(x, z, rx, rz);
    (floorUniforms.blobOpacity.value as Vector4).setComponent(slot, opacity);
  }

  /**
   * The shadow of his body lying on the floor, for the ragdoll: an ellipse centred on (x, z)
   * with radius `across` and `along` (metres), turned `angle` about y like rotation.y, so the
   * long side runs along (sin angle, cos angle): for a body from p to q pass
   * atan2(q.x - p.x, q.z - p.z). `weight` (0..1) scales the theme's shadow strength; 0 hides it.
   */
  function setBodyBlob(
    x: number,
    z: number,
    across: number,
    along: number,
    angle: number,
    weight: number,
  ) {
    bodyWeight = clamp(weight, 0, 1);
    setBlob(3, x, z, across, along, shadowStrength * bodyWeight);
    (floorUniforms.bodyAxis.value as Vector2).set(Math.cos(angle), Math.sin(angle));
  }

  /**
   * Hands the agent's floor spot to something else while it owns his body (the ragdoll passes
   * its pelvis every frame, with weight 0..1); null goes back to following agentRoot. The spot
   * stays off whenever he is hidden.
   */
  function setAgentFocus(focus: { x: number; z: number; weight?: number } | null) {
    agentFocus.held = focus !== null;
    if (!focus) return;
    agentFocus.x = focus.x;
    agentFocus.z = focus.z;
    agentFocus.weight = clamp(focus.weight ?? 1, 0, 1);
  }

  /** The spots under both characters, from where they are this frame. */
  function lightFloor() {
    const focusA = floorUniforms.focusA.value as Vector3;
    if (!agent || !agentRoot.visible || bhop.offscreen) focusA.z = 0;
    else if (agentFocus.held) focusA.set(agentFocus.x, agentFocus.z, agentFocus.weight);
    else {
      const lift = Math.max(0, agentRoot.position.y - standY);
      const laneA = stage.lane(agentRoot.position.x, agentRoot.position.z);
      const onStageA = 1 - smoothstep(0.46, 0.56, Math.abs(laneA - 0.5));
      focusA.set(agentRoot.position.x, agentRoot.position.z, onStageA / (1 + lift * 3));
    }
    const focusB = floorUniforms.focusB.value as Vector3;
    const onStageB = 1 - smoothstep(0.47, 0.57, Math.abs(slime.x - 0.5));
    focusB.set(slimeRoot.position.x, slimeRoot.position.z, onStageB / (1 + slime.y * 3));
  }

  function castFrom(x: number, y: number, bounds: DOMRect) {
    ndc.set(((x - bounds.left) / bounds.width) * 2 - 1, 1 - ((y - bounds.top) / bounds.height) * 2);
    raycaster.setFromCamera(ndc, camera);
  }

  function slimeBearing() {
    return Math.atan2(
      slimeRoot.position.x - agentRoot.position.x,
      slimeRoot.position.z - agentRoot.position.z,
    );
  }

  function clearDroppedMags() {
    for (const mag of droppedMags) mag.mesh.removeFromParent();
    droppedMags.length = 0;
  }

  /** Eject a physical copy of the spent M4A1-S magazine onto the floor during `reload`. */
  function spawnDroppedMag(agent: Agent) {
    if (!agent.m4Mag) return;
    agentRoot.updateMatrixWorld(true);
    const mesh = agent.m4Mag.clone();
    mesh.visible = true;
    mesh.frustumCulled = false;
    agent.m4Mag.getWorldPosition(mesh.position);
    agent.m4Mag.getWorldQuaternion(mesh.quaternion);
    agent.m4Mag.getWorldScale(magScale);
    mesh.scale.copy(magScale);
    scene.add(mesh);
    // Slight sideways + downward ejection out of the magwell.
    const side = Math.sin(agentRoot.rotation.y + Math.PI / 2);
    const sideZ = Math.cos(agentRoot.rotation.y + Math.PI / 2);
    const vel = new Vector3(
      side * (0.28 + Math.random() * 0.18) + (Math.random() - 0.5) * 0.18,
      -0.35,
      sideZ * (0.28 + Math.random() * 0.18) + (Math.random() - 0.5) * 0.18,
    );
    const spin = new Vector3(
      (Math.random() < 0.5 ? -1 : 1) * (4.5 + Math.random() * 3),
      (Math.random() - 0.5) * 3.5,
      (Math.random() - 0.5) * 5.5,
    );
    droppedMags.push({ mesh, vel, spin, age: 0, baseScale: magScale.clone() });
    while (droppedMags.length > MAX_DROPPED_MAGS) {
      const oldest = droppedMags.shift();
      oldest?.mesh.removeFromParent();
    }
  }

  function syncReloadMag(agent: Agent) {
    const t = agent.idle.reloadTime;
    if (t < 0 || dropped.active) {
      if (reloadMag.active) {
        if (agent.m4Mag) agent.m4Mag.visible = true;
        if (agent.handMag) agent.handMag.visible = false;
        reloadMag.active = false;
        reloadMag.dropped = false;
        reloadMag.seated = false;
      }
      return;
    }
    reloadMag.active = true;
    if (!reloadMag.dropped && t >= M4_RELOAD_TIMES.drop) {
      reloadMag.dropped = true;
      if (agent.m4Mag) agent.m4Mag.visible = false;
      spawnDroppedMag(agent);
    }
    if (agent.handMag) {
      agent.handMag.visible = t >= M4_RELOAD_TIMES.freshInHand && t < M4_RELOAD_TIMES.seat;
    }
    if (!reloadMag.seated && t >= M4_RELOAD_TIMES.seat) {
      reloadMag.seated = true;
      if (agent.m4Mag) agent.m4Mag.visible = true;
      combat.ammo = MAG_SIZE;
    }
  }

  function stepDroppedMags(dt: number) {
    if (!dt || !droppedMags.length) return;
    const floorY = 0.022;
    for (let i = droppedMags.length - 1; i >= 0; i--) {
      const mag = droppedMags[i];
      if (!mag) continue;
      mag.age += dt;
      if (mag.age >= 5.6) {
        mag.mesh.removeFromParent();
        droppedMags.splice(i, 1);
        continue;
      }
      mag.vel.y -= 13.5 * dt;
      mag.mesh.position.addScaledVector(mag.vel, dt);
      if (mag.mesh.position.y <= floorY) {
        mag.mesh.position.y = floorY;
        if (mag.vel.y < -0.55) {
          mag.vel.y = -mag.vel.y * 0.26;
          mag.vel.x *= 0.65;
          mag.vel.z *= 0.65;
        } else {
          mag.vel.y = 0;
        }
        const slide = Math.exp(-9 * dt);
        mag.vel.x *= slide;
        mag.vel.z *= slide;
        mag.spin.multiplyScalar(Math.exp(-11 * dt));
        // Settle the curved STANAG magazine flat on its side on the floor.
        const fwd = point.set(0, 0, 1).applyQuaternion(mag.mesh.quaternion);
        const yaw = Math.atan2(fwd.x, fwd.z);
        magFlat
          .setFromAxisAngle(UP, yaw)
          .multiply(magQuat.setFromAxisAngle(magAxis.set(0, 0, 1), Math.PI / 2));
        mag.mesh.quaternion.slerp(magFlat, 1 - Math.exp(-9 * dt));
      }
      const spinSpeed = mag.spin.length();
      if (spinSpeed > 1e-3) {
        magAxis.copy(mag.spin).divideScalar(spinSpeed);
        magQuat.setFromAxisAngle(magAxis, spinSpeed * dt);
        mag.mesh.quaternion.premultiply(magQuat);
      }
      // Smooth shrink-out over the last 0.8s so spent mags never pile up forever.
      if (mag.age > 4.8) {
        const s = 1 - smoothstep(4.8, 5.6, mag.age);
        mag.mesh.scale.copy(mag.baseScale).multiplyScalar(Math.max(0.001, s));
      }
    }
  }

  function triggerShotFx(agent: Agent, targetPos: Vector3) {
    agentRoot.updateMatrixWorld(true);
    agent.muzzleAnchor.getWorldPosition(muzzlePos);
    muzzleFlash.position.copy(muzzlePos);
    muzzleFlash.lookAt(targetPos);
    muzzleFlash.rotateZ(Math.random() * Math.PI * 2);
    muzzleFlash.scale.set(0.85 + Math.random() * 0.35, 0.85 + Math.random() * 0.35, 1.8);
    muzzleFlash.visible = true;
    muzzleMat.opacity = 0.92;
    fx.muzzleAge = 0;

    const dist = muzzlePos.distanceTo(targetPos);
    if (dist > 0.15) {
      tracer.position.lerpVectors(muzzlePos, targetPos, 0.5);
      tracer.lookAt(targetPos);
      tracer.scale.set(1, 1, dist);
      tracer.visible = true;
      tracerMat.opacity = 0.72;
      fx.tracerAge = 0;
    }
  }

  function burstSplatter(origin: Vector3, awayDir: Vector3) {
    for (const drop of splatterPool) {
      drop.active = true;
      drop.age = 0;
      drop.life = 0.48 + Math.random() * 0.24;
      drop.mesh.visible = true;
      drop.mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.22,
        origin.y + (Math.random() - 0.5) * 0.18,
        origin.z + (Math.random() - 0.5) * 0.22,
      );
      drop.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const s = 0.7 + Math.random() * 0.75;
      drop.mesh.scale.setScalar(s);
      drop.vel.set(
        awayDir.x * (1.2 + Math.random() * 1.5) + (Math.random() - 0.5) * 1.9,
        1.5 + Math.random() * 1.9,
        awayDir.z * (1.2 + Math.random() * 1.5) + (Math.random() - 0.5) * 1.9,
      );
      drop.spin.set(
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12,
      );
    }
  }

  function stepFx(dt: number) {
    if (!dt) return;
    if (fx.muzzleAge < fx.muzzleLife) {
      fx.muzzleAge += dt;
      const t = clamp(fx.muzzleAge / fx.muzzleLife, 0, 1);
      muzzleMat.opacity = (1 - t) * 0.92;
      if (t >= 1) muzzleFlash.visible = false;
    }
    if (fx.tracerAge < fx.tracerLife) {
      fx.tracerAge += dt;
      const t = clamp(fx.tracerAge / fx.tracerLife, 0, 1);
      tracerMat.opacity = (1 - t) * 0.72;
      if (t >= 1) tracer.visible = false;
    }
    for (const drop of splatterPool) {
      if (!drop.active) continue;
      drop.age += dt;
      if (drop.age >= drop.life) {
        drop.active = false;
        drop.mesh.visible = false;
        continue;
      }
      drop.vel.y -= 12.5 * dt;
      drop.mesh.position.addScaledVector(drop.vel, dt);
      if (drop.mesh.position.y < 0.028) {
        drop.mesh.position.y = 0.028;
        drop.vel.y = Math.abs(drop.vel.y) * 0.3;
        drop.vel.x *= 0.65;
        drop.vel.z *= 0.65;
      }
      drop.mesh.rotation.x += drop.spin.x * dt;
      drop.mesh.rotation.y += drop.spin.y * dt;
      drop.mesh.rotation.z += drop.spin.z * dt;
      const fade = 1 - smoothstep(drop.life * 0.45, drop.life, drop.age);
      drop.mesh.scale.setScalar(Math.max(0.001, fade));
    }
  }

  /** Slime hit reaction: Minecraft red hurt flash, green voxel splatter, knockback panic flee. */
  function hitSlime(fromPos: Vector3, kind: "shot" | "slash" | "poke") {
    slime.hurt = 0.3;
    slime.panic = kind === "poke" ? 1.8 : 2.6 + Math.random() * 1.2;
    slime.squash.velocity -= kind === "slash" ? 8.5 : 6.8;
    hitDir.subVectors(slimeRoot.position, fromPos).setY(0);
    if (hitDir.lengthSq() < 1e-4) hitDir.set(1, 0, -0.4);
    else hitDir.normalize();
    point.copy(slimeRoot.position).addScaledVector(UP, 0.24);
    burstSplatter(point, hitDir);
    hop(kind === "slash", fromPos);
    // Keep the CT hunting after the fleeing slime rather than idling for 5 seconds.
    if (kind !== "poke") bhop.nudge(1.15);
  }

  /** Project the active page pointer into world space so CT and slime can react to the visitor. */
  function projectPointer(): boolean {
    if (!pointer.active || performance.now() - pointer.lastMove > POINTER_IDLE_MS) return false;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return false;
    castFrom(pointer.x, pointer.y, bounds);
    // Intersect the ray with the vertical plane near the CT/buttons depth (z = -2.4).
    const dz = raycaster.ray.direction.z;
    if (Math.abs(dz) < 1e-4) return false;
    const t = (-2.4 - raycaster.ray.origin.z) / dz;
    if (t <= 0 || t > 18) return false;
    raycaster.ray.at(t, cursorWorld);
    cursorWorld.y = clamp(cursorWorld.y, 0.15, 2.35);
    return true;
  }

  function poseAgent(dt: number) {
    if (!agent || !dt || reduced || phone) return;
    elapsed += dt;
    slimeLookTarget.copy(slimeRoot.position).addScaledVector(UP, 0.23);
    // Held, he never settles or dissolves in the hand; a long press picks him up.
    if (press?.held) holdAt(agent);
    else if (press && performance.now() - press.at > GRAB_HOLD) grab(agent);
    if (knock.phase !== "live" && poseKnockout(agent, dt)) return;
    const { idle } = agent;
    const slimeDist = Math.hypot(
      slimeRoot.position.x - agentRoot.position.x,
      slimeRoot.position.z - agentRoot.position.z,
    );
    const slimeOnScreen = slime.x >= 0.04 && slime.x <= 0.96;

    let fireThisFrame = false;
    if (bhop.resting && !bhop.offscreen && !idle.gesturing) {
      if (combat.reloadQueuedAt > 0 && elapsed >= combat.reloadQueuedAt && !idle.firing) {
        combat.reloadQueuedAt = -1;
        idle.gesture("reload", elapsed);
      } else if (
        slimeDist < 1.85 &&
        slimeOnScreen &&
        slime.panic <= 0.25 &&
        elapsed >= combat.nextActionAt &&
        !idle.firing
      ) {
        const toX = slimeRoot.position.x - agentRoot.position.x;
        const toZ = slimeRoot.position.z - agentRoot.position.z;
        const len = Math.hypot(toX, toZ) || 1;
        const facingDot =
          (Math.sin(bhop.state.facing) * toX + Math.cos(bhop.state.facing) * toZ) / len;
        if (facingDot > 0.6) {
          // Close quarters: quick-draw the Karambit and slash the slime!
          idle.gesture("knife_attack", elapsed);
          combat.nextActionAt = elapsed + 2.4 + Math.random() * 1.6;
        }
      } else if (
        idle.rifleReady &&
        combat.ammo > 0 &&
        slimeOnScreen &&
        slime.panic <= 0.25 &&
        elapsed >= combat.nextShotAt &&
        !idle.glaring &&
        !idle.firing
      ) {
        // Check facing alignment in XZ before pulling the trigger.
        const toX = slimeRoot.position.x - agentRoot.position.x;
        const toZ = slimeRoot.position.z - agentRoot.position.z;
        const len = Math.hypot(toX, toZ) || 1;
        const facingDot =
          (Math.sin(bhop.state.facing) * toX + Math.cos(bhop.state.facing) * toZ) / len;
        if (facingDot > 0.72) {
          fireThisFrame = true;
          idle.fire(elapsed);
          combat.ammo--;
          if (combat.ammo <= 0) {
            combat.reloadQueuedAt = elapsed + 0.45;
            combat.nextShotAt = elapsed + 4.4;
          } else {
            combat.nextShotAt = elapsed + 1.9 + Math.random() * 2.1;
          }
        }
      } else if (
        idle.rifleReady &&
        bhop.state.age > 1.2 &&
        combat.reloadQueuedAt < 0 &&
        !idle.firing &&
        Math.random() < dt / FIDGET_EVERY
      ) {
        // CS movement player fidgets between bhops: knife the floor, quick-switch, crouch-peek, reload.
        const roll = Math.random();
        if (roll < 0.34) idle.gesture("knife_ground", elapsed);
        else if (roll < 0.62) idle.gesture("knife", elapsed);
        else if (roll < 0.82) bhop.crouchFor(1.6 + Math.random() * 1.8);
        else idle.gesture("reload", elapsed);
      }
    }

    bhop.step(
      dt,
      stage,
      slimeRoot.position,
      slimeBearing(),
      idle.gesturing || idle.firing,
      idle.stepping,
    );
    const { state, motion } = bhop;
    agentRoot.visible = !phone && !bhop.offscreen;
    agentRoot.position.set(state.x, standY + state.y, state.z);
    agentRoot.rotation.y = state.facing;

    if (bhop.offscreen) {
      setBlob(0, 0, 0, 0.1, 0.1, 0);
      setBlob(1, 0, 0, 0.1, 0.1, 0);
      (floorUniforms.agentAmbient.value as Vector4).w = 0;
      return;
    }

    // Page-aware gaze: glare at attacker after knockout, glance curiously at the visitor's cursor
    // when hovering buttons/section between shots, otherwise track and aim at the slime.
    let lookTarget: Vector3 = slimeLookTarget;
    let aimMode: CtaAimMode = "slime";
    if (idle.glaring) {
      lookTarget = camera.position;
      aimMode = "glare";
    } else if (
      bhop.resting &&
      !bhop.offscreen &&
      !idle.gesturing &&
      !idle.firing &&
      !fireThisFrame &&
      pointer.inside &&
      (pointer.onControl || elapsed < combat.nextShotAt - 0.55) &&
      projectPointer()
    ) {
      lookTarget = cursorWorld;
      aimMode = "cursor";
    }

    idle.pose(elapsed, dt, lookTarget, motion, aimMode);
    syncWeaponVisibility(agent);
    syncReloadMag(agent);
    groundBoots("clamp");

    // Fire muzzle flash, bullet tracer, and slime hit AFTER pose + grounding so the flash spawns
    // at the exact posed suppressor muzzle tip on the exact recoil frame.
    if (fireThisFrame) {
      triggerShotFx(agent, slimeLookTarget);
      hitSlime(agentRoot.position, "shot");
    }
    if (idle.slashImpact && slimeDist < 2.25 && slimeOnScreen) {
      hitSlime(agentRoot.position, "slash");
    }
  }

  function syncWeaponVisibility(agent: Agent) {
    if (dropped.active) return;
    const eq = agent.idle.visibleWeapon;
    agent.weapons.rifle.root.visible = eq === "rifle";
    agent.weapons.knife.root.visible = eq === "knife";
  }

  /**
   * A frame of the knockout: physics while he is down, then the drop back in. False once he is
   * standing again, so the hop controller takes over that same frame.
   */
  function poseKnockout(agent: Agent, dt: number) {
    const ended = knock.step(dt, agent.ragdoll.calm);
    agent.dissolve.set(knock.out.dissolve);
    if (ended === "vanish") respawn(agent);
    const { motion, state } = bhop;
    if (ended === "drop") {
      motion.final = false;
      // Back on his feet, he glares at whoever did that, then reloads his M4A1-S.
      agent.idle.gesture("annoyed", elapsed);
    }
    if (knock.phase === "live") return false;
    if (knock.phase === "drop") {
      // Falling in at home: the hop's own landing (reach for the floor, plant, absorb) brings
      // him down, so his feet land the same way they do after a run.
      const { dropY, tuck, crouch } = knock.out;
      const falling = dropY > 0;
      if (motion.airborne && !falling) motion.landings++;
      motion.airborne = falling;
      motion.final = true;
      motion.tuck = tuck;
      motion.crouch = crouch;
      // The second half of a hop: from the top of the arc down to the floor.
      motion.air = falling ? 0.5 + 0.5 * Math.sqrt(1 - dropY / KNOCK.DROP_HEIGHT) : 0;
      motion.flight = damp(motion.flight, falling ? 1 : 0, falling ? 9 : 5, dt);
      Object.assign(motion.landing, { x: home.x, z: home.z, facing: state.facing, strafe: 1 });
      agentRoot.position.set(home.x, standY + dropY, home.z);
      agentRoot.rotation.y = state.facing;
      agent.idle.pose(elapsed, dt, camera.position, motion);
      syncWeaponVisibility(agent);
      groundBoots("clamp");
      return true;
    }
    const { ragdoll } = agent;
    ragdoll.step(dt, ragStage, knock.out.gravity);
    ragdoll.apply();
    syncReloadMag(agent);
    stepDroppedWeapon(agent, dt, knock.out.gravity);
    // His torso's shadow on the floor; the boots' blobs fade as it takes over.
    const { pelvis: hips, upperChest: top } = ragdoll;
    const lift = Math.max(0, Math.min(hips.y, top.y) - 0.15);
    const solid = 1 - knock.out.dissolve;
    const x = (hips.x + top.x) / 2;
    const z = (hips.z + top.z) / 2;
    const length = Math.hypot(top.x - hips.x, top.z - hips.z);
    const angle = Math.atan2(top.x - hips.x, top.z - hips.z);
    setBodyBlob(x, z, 0.24, 0.35 + length / 2, angle, solid / (1 + lift * 4));
    setAgentFocus({ x, z, weight: solid / (1 + lift * 2) });
    groundBoots();
    return true;
  }

  /** Detach the active weapon into world space on knockout so it tumbles onto the floor like CS2. */
  function dropWeapon(agent: Agent, carry: Vector3, push?: Vector3) {
    if (dropped.active) return;
    const slot = agent.weapons[agent.idle.visibleWeapon];
    agent.weapons.rifle.root.visible = slot === agent.weapons.rifle;
    agent.weapons.knife.root.visible = slot === agent.weapons.knife;
    agentRoot.updateMatrixWorld(true);
    scene.attach(slot.root);
    dropped.active = true;
    dropped.slot = slot;
    dropped.vel.copy(carry).multiplyScalar(0.5);
    if (push) dropped.vel.addScaledVector(push, 1.4);
    dropped.vel.y = Math.max(dropped.vel.y, 0) + 1.4;
    dropped.spin.set(
      (Math.random() - 0.5) * 7,
      (Math.random() - 0.5) * 6,
      (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 3),
    );
  }

  /** Re-mount whichever weapon was dropped back into weapon_hand_r on respawn or layout reset. */
  function reattachWeapon(agent: Agent) {
    if (!dropped.active || !dropped.slot) return;
    const { root, mount } = dropped.slot;
    dropped.active = false;
    dropped.slot = null;
    agent.weaponHand.add(root);
    root.position.copy(mount.position);
    root.quaternion.copy(mount.quaternion);
    root.scale.setScalar(mount.scale);
    syncWeaponVisibility(agent);
  }

  function stepDroppedWeapon(_agent: Agent, dt: number, gravityScale: number) {
    if (!dropped.active || !dropped.slot || !dt) return;
    const w = dropped.slot.root;
    const floorY = 0.045;
    dropped.vel.y -= 13 * gravityScale * dt;
    w.position.addScaledVector(dropped.vel, dt);
    const minX = ragStage.minX(w.position.z);
    const maxX = ragStage.maxX(w.position.z);
    if (w.position.x < minX) {
      w.position.x = minX;
      dropped.vel.x = Math.abs(dropped.vel.x) * 0.35;
    } else if (w.position.x > maxX) {
      w.position.x = maxX;
      dropped.vel.x = -Math.abs(dropped.vel.x) * 0.35;
    }
    if (w.position.z > ragStage.near) {
      w.position.z = ragStage.near;
      dropped.vel.z = -Math.abs(dropped.vel.z) * 0.35;
    } else if (w.position.z < ragStage.far) {
      w.position.z = ragStage.far;
      dropped.vel.z = Math.abs(dropped.vel.z) * 0.35;
    }
    if (w.position.y <= floorY) {
      w.position.y = floorY;
      if (dropped.vel.y < -0.5) dropped.vel.y = -dropped.vel.y * 0.28;
      else dropped.vel.y = 0;
      const dampXZ = Math.exp(-8 * dt);
      dropped.vel.x *= dampXZ;
      dropped.vel.z *= dampXZ;
      dropped.spin.multiplyScalar(Math.exp(-10 * dt));
      // Gently lay the rifle flat on its side once settled on the floor.
      const barrel = point.set(0, 0, 1).applyQuaternion(w.quaternion);
      const yaw = Math.atan2(barrel.x, barrel.z);
      dropped.flat
        .setFromAxisAngle(UP, yaw)
        .multiply(dropped.spinQuat.setFromAxisAngle(dropped.axis.set(0, 0, 1), Math.PI / 2));
      w.quaternion.slerp(dropped.flat, 1 - Math.exp(-8 * dt));
    }
    const speed = dropped.spin.length();
    if (speed > 1e-3) {
      dropped.axis.copy(dropped.spin).divideScalar(speed);
      dropped.spinQuat.setFromAxisAngle(dropped.axis, speed * dt);
      w.quaternion.premultiply(dropped.spinQuat);
    }
  }

  /** After the dissolve: back at home, just above the floor, facing whoever knocked him down. */
  function respawn(agent: Agent) {
    dropPress();
    reattachWeapon(agent);
    agent.ragdoll.release();
    setBodyBlob(0, 0, 0, 0, 0, 0);
    setAgentFocus(null);
    const facing = Math.atan2(camera.position.x - home.x, camera.position.z - home.z);
    agentRoot.position.set(home.x, standY + KNOCK.DROP_HEIGHT, home.z);
    bhop.reset(home.x, home.z, facing, 3);
    bhop.motion.airborne = true;
    agent.idle.setFacing(facing);
    agent.idle.resync();
  }

  /** Straight back to live, for a layout change in the middle of a knockout. */
  function endKnockout() {
    dropPress();
    knock.reset();
    if (agent) reattachWeapon(agent);
    agent?.ragdoll.release();
    agent?.dissolve.set(0);
    setBodyBlob(0, 0, 0, 0, 0, 0);
    setAgentFocus(null);
  }

  function hop(big = false, fleeFrom?: Vector3) {
    const panicking = slime.panic > 0 || fleeFrom !== undefined;
    const minX = phone ? 0.12 : slimeMinX;
    // Panicked slimes can bolt briefly past the right edge of the viewport, then peek back in once calm.
    const maxX = phone ? 0.88 : panicking ? 1.12 : 0.91;
    if (!panicking && slime.x > 0.93) {
      // Cautiously hop back onto the page after fleeing off-screen.
      slime.direction = -1;
      slime.fromX = slime.x;
      slime.fromZ = slime.z;
      slime.toX = clamp(0.76 + Math.random() * 0.1, minX, 0.88);
      slime.toZ = clamp(slime.z + (Math.random() - 0.5) * 1.6, SLIME_DEPTH.far, SLIME_DEPTH.near);
      slime.height = 0.24 + Math.random() * 0.12;
      slime.duration = 0.62 + Math.random() * 0.14;
      slime.hopping = true;
      slime.age = 0;
      return;
    }
    if (slime.x < minX + 0.045) slime.direction = 1;
    else if (slime.x > maxX - 0.045) slime.direction = -1;
    // Hop away from the attacker, the agent, or where he is about to land.
    const landingSoon = bhop.motion.final && bhop.state.phase === "air" && bhop.motion.air >= 0.5;
    const curDist = Math.hypot(
      agentRoot.position.x - slimeRoot.position.x,
      agentRoot.position.z - slimeRoot.position.z,
    );
    const landDist = landingSoon
      ? Math.hypot(
          bhop.motion.landing.x - slimeRoot.position.x,
          bhop.motion.landing.z - slimeRoot.position.z,
        )
      : Infinity;
    const useLanding = !fleeFrom && landDist < curDist;
    const avoidX = fleeFrom
      ? fleeFrom.x
      : useLanding
        ? bhop.motion.landing.x
        : agentRoot.position.x;
    const avoidZ = fleeFrom
      ? fleeFrom.z
      : useLanding
        ? bhop.motion.landing.z
        : agentRoot.position.z;
    const crowd = fleeFrom ? 0 : Math.min(curDist, landDist);
    const lane = stage.lane(avoidX, avoidZ);
    // Also step out from behind him, so he never hides it.
    const hidden =
      avoidZ > slimeRoot.position.z &&
      Math.abs(lane - stage.lane(slimeRoot.position.x, slimeRoot.position.z)) < 0.16;
    if ((!phone && (crowd < 1.8 || hidden)) || panicking) {
      if (slime.x > minX + 0.05 && slime.x < maxX - 0.05) slime.direction = slime.x < lane ? -1 : 1;
    }
    slime.fromX = slime.x;
    slime.fromZ = slime.z;
    const reach = panicking ? 0.11 + Math.random() * 0.08 : 0.055 + Math.random() * 0.045;
    slime.toX = clamp(slime.x + slime.direction * reach, minX, maxX);
    if (big && !panicking) slime.toX = slime.x + (slime.toX - slime.x) * 0.5;
    const back =
      (!phone && crowd < 1.8) || panicking
        ? Math.sign(slime.z - avoidZ || -1) * (panicking ? 1.8 : 1.3)
        : 0;
    slime.toZ = clamp(
      slime.z + back + (Math.random() - 0.5) * (panicking ? 1.8 : 2.3),
      SLIME_DEPTH.far,
      SLIME_DEPTH.near,
    );
    slime.height = big
      ? 0.72
      : panicking
        ? 0.36 + Math.random() * 0.16
        : 0.2 + Math.random() * 0.14;
    slime.duration = panicking
      ? 0.34 + Math.random() * 0.1
      : big
        ? 0.85
        : 0.62 + Math.random() * 0.2;
    slime.hopping = true;
    slime.age = 0;
  }

  function stepSlime(dt: number) {
    const size = phone ? 0.5 : 0.46;
    if (!reduced && dt) {
      slime.age += dt;
      slime.hurt = Math.max(0, slime.hurt - dt);
      slime.panic = Math.max(0, slime.panic - dt);
      slime.pokeCooldown = Math.max(0, slime.pokeCooldown - dt);
      if (!slime.hopping && slime.age >= slime.wait) hop();
      let squashGoal = 0;
      if (slime.hopping) {
        // Anticipation: snappy when panicking, deliberate crouch when calm.
        const antic = slime.panic > 0 ? 0.06 : 0.13;
        const progress = clamp((slime.age - antic) / slime.duration, 0, 1);
        slime.x = slime.fromX + (slime.toX - slime.fromX) * progress;
        slime.z = slime.fromZ + (slime.toZ - slime.fromZ) * progress;
        slime.y = 4 * slime.height * progress * (1 - progress);
        squashGoal = progress > 0 ? 0.13 * (1 - 2 * progress) : -0.22;
        slime.yaw = damp(slime.yaw, slime.direction * 0.68, slime.panic > 0 ? 16 : 10, dt);
        if (progress === 1) {
          // Landing: an impulse into the spring, so it squashes and wobbles back.
          slime.squash.velocity -= 2.6 + slime.height * 2.2;
          slime.hopping = false;
          slime.age = 0;
          slime.wait = slime.panic > 0 ? 0.06 + Math.random() * 0.1 : 0.6 + Math.random() * 1.1;
        }
      }
      const s = slime.squash;
      const n = Math.max(1, Math.ceil(dt * 240));
      for (let i = 0; i < n; i++) {
        s.velocity += (260 * (squashGoal - s.value) - 11 * s.velocity) * (dt / n);
        s.value += s.velocity * (dt / n);
      }
      s.value = clamp(s.value, -0.34, 0.28);
    }
    // Minecraft-style red hurt flash across all slime materials.
    const hurtFlash = clamp(slime.hurt / 0.3, 0, 1);
    for (const mat of slimeMats) {
      if (hurtFlash > 0) {
        mat.emissive.setHex(0xff2020);
        mat.emissiveIntensity = hurtFlash * 0.92;
      } else if (mat.emissiveIntensity !== 0) {
        mat.emissiveIntensity = 0;
      }
    }
    // Convert the lane to world space at each depth, keeping hops within the visible stage.
    const depthRatio = (CAMERA_DISTANCE - slime.z) / CAMERA_DISTANCE;
    const x = stageWidth * (0.5 + (slime.x - 0.5) * depthRatio);
    slimeRoot.position.set(x, slime.y, slime.z);
    const viewYaw = Math.atan2(stageWidth / 2 - x, CAMERA_DISTANCE - slime.z);
    // Page & CT awareness while resting: eye the visitor's cursor when close, or watch the CT nervously.
    if (!reduced && dt && !slime.hopping && slime.panic <= 0) {
      let desiredYaw = slime.yaw;
      let watchedCursor = false;
      if (pointer.active && performance.now() - pointer.lastMove < POINTER_IDLE_MS) {
        const bounds = canvas.getBoundingClientRect();
        if (bounds.width > 0 && bounds.height > 0) {
          point.copy(slimeRoot.position).addScaledVector(UP, 0.22).project(camera);
          const sx = bounds.left + ((point.x + 1) * bounds.width) / 2;
          const sy = bounds.top + ((1 - point.y) * bounds.height) / 2;
          const distPx = Math.hypot(pointer.x - sx, pointer.y - sy);
          if (distPx < 48 && slime.pokeCooldown <= 0 && slime.x <= 0.96) {
            // Cursor got right in its face: startled hop away!
            slime.pokeCooldown = 1.4;
            if (projectPointer()) hop(false, cursorWorld);
          } else if (distPx < 185 && projectPointer()) {
            const toCursor = Math.atan2(cursorWorld.x - x, cursorWorld.z - slime.z);
            desiredYaw = clamp(
              Math.atan2(Math.sin(toCursor - viewYaw), Math.cos(toCursor - viewYaw)),
              -0.9,
              0.9,
            );
            watchedCursor = true;
          }
        }
      }
      if (!watchedCursor && !phone && agent && !bhop.offscreen) {
        const toCt = Math.atan2(agentRoot.position.x - x, agentRoot.position.z - slime.z);
        desiredYaw = clamp(
          Math.atan2(Math.sin(toCt - viewYaw), Math.cos(toCt - viewYaw)),
          -0.95,
          0.95,
        );
      }
      slime.yaw = damp(slime.yaw, desiredYaw, 6, dt);
    }
    slimeRoot.rotation.y = viewYaw + slime.yaw;
    const sq = slime.squash.value;
    const side = (size / 1.6) * (1 - sq * 0.45);
    slimeRoot.scale.set(side, (size / 1.6) * (1 + sq), side);
    const spread = (size * (1.7 + slime.y * 1.5)) / 2;
    const slimeEdgeFade = 1 - smoothstep(0.47, 0.57, Math.abs(slime.x - 0.5));
    setBlob(2, x, slime.z, spread, spread, (shadowStrength * slimeEdgeFade) / (1 + slime.y * 5));
  }

  function draw(dt: number) {
    if (!ready) return;
    stepSlime(dt);
    poseAgent(dt);
    stepDroppedMags(dt);
    stepFx(dt);
    lightFloor();
    if (dt && !reduced) syncCursor();
    renderer.render(scene, camera);
  }

  function pickAgent(agent: Agent, x: number, y: number, bounds: DOMRect) {
    if (phone || bhop.offscreen || !agentRoot.visible) return;
    if (x < bounds.left || x >= bounds.right || y < bounds.top || y >= bounds.bottom) return;
    castFrom(x, y, bounds);
    agentRoot.updateMatrixWorld(true);
    for (const mesh of agent.skinnedMeshes) mesh.computeBoundingSphere();
    return raycaster.intersectObjects(agent.meshes, false)[0];
  }

  /** A press on him with the mouse: wait to see whether it is a click or a hold. */
  function startPress(event: PointerEvent) {
    suppressClick = false;
    if (!agent || !ready || press || !event.isPrimary || event.button !== 0 || isControl(event))
      return;
    // Touch and pen scroll the page (pan-y); only a mouse can pick him up. A tap still punts.
    if (event.pointerType !== "mouse") return;
    if (knock.phase === "vanish" || knock.phase === "drop") return;
    const impact = pickAgent(agent, event.clientX, event.clientY, canvas.getBoundingClientRect());
    if (!impact) return;
    event.preventDefault();
    press = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      at: performance.now(),
      hit: impact.point.clone(),
      held: false,
      depth: impact.distance,
    };
    cursor.x = event.clientX;
    cursor.y = event.clientY;
  }

  /** Pick him up where the press landed: limp from whatever he was doing, held by that spot. */
  function grab(agent: Agent) {
    if (!press) return;
    if (knock.phase === "vanish" || knock.phase === "drop") {
      // He burned away under the press: it no longer holds anything.
      press = undefined;
      return;
    }
    press.held = true;
    // He may have hopped on since the press: take hold of whatever is under the cursor now.
    const now = pickAgent(agent, cursor.x, cursor.y, canvas.getBoundingClientRect());
    if (now) {
      press.hit.copy(now.point);
      press.depth = now.distance;
    }
    if (knock.phase === "live") {
      const { x: vx, y: vy, z: vz } = bhop.velocity;
      agent.ragdoll.start(point.set(vx, vy, vz));
      dropWeapon(agent, point);
    }
    knock.hit();
    agent.ragdoll.grab(press.hit);
    section.setPointerCapture(press.pointer);
    section.style.cursor = "grabbing";
    holdAt(agent);
    if (!slime.hopping) hop(true);
  }

  /** Keep the held point under the cursor, at the depth it was picked up at. */
  function holdAt(agent: Agent) {
    if (!press?.held) return;
    castFrom(cursor.x, cursor.y, canvas.getBoundingClientRect());
    raycaster.ray.at(press.depth, grabGoal);
    agent.ragdoll.drag(grabGoal);
    knock.hit();
  }

  function movePress(event: PointerEvent) {
    if (!press || press.pointer !== event.pointerId || !agent) return;
    // The button came up somewhere we never heard about (a context menu, another window).
    if ((event.buttons & 1) === 0) {
      endPress(event);
      return;
    }
    cursor.x = event.clientX;
    cursor.y = event.clientY;
    if (!press.held && Math.hypot(event.clientX - press.x, event.clientY - press.y) > GRAB_MOVE) {
      grab(agent);
    }
    holdAt(agent);
  }

  function endPress(event: PointerEvent) {
    if (!press || press.pointer !== event.pointerId) return;
    if (event.type === "lostpointercapture" && event.target !== section) return;
    if (press.held) {
      // Let go: he flies on with whatever speed the cursor gave him. No punt on this release.
      agent?.ragdoll.letGo();
      suppressClick = event.type === "pointerup";
      section.style.cursor = previousCursor;
    }
    press = undefined;
  }

  /** End a press without a pointerup: the knockout ended under it, or the window lost focus. */
  function dropPress() {
    if (!press) return;
    const { pointer, held } = press;
    // Cleared first, so the lostpointercapture this causes finds nothing to end.
    press = undefined;
    if (!held) return;
    agent?.ragdoll.letGo();
    section.style.cursor = previousCursor;
    suppressClick = true;
    if (section.hasPointerCapture(pointer)) section.releasePointerCapture(pointer);
  }

  const slimeReach = () => (phone ? SLIME_REACH.phone : SLIME_REACH.desktop);

  /**
   * The cursor says what can be played with: a hand over him, a pointer over the slime. Screen
   * boxes rather than a raycast, since this runs every frame the mouse has moved.
   */
  function syncCursor() {
    if (press?.held) return;
    let next = previousCursor;
    if (pointer.inside && !pointer.onControl && pointer.mouse) {
      const bounds = canvas.getBoundingClientRect();
      const toX = (v: Vector3) => bounds.left + ((v.x + 1) * bounds.width) / 2;
      const toY = (v: Vector3) => bounds.top + ((1 - v.y) * bounds.height) / 2;
      point.copy(slimeRoot.position).addScaledVector(UP, 0.21).project(camera);
      if (Math.hypot(pointer.x - toX(point), pointer.y - toY(point)) < slimeReach()) {
        next = "pointer";
      } else if (agent && agentRoot.visible && !bhop.offscreen && !phone) {
        if (knock.phase === "live") {
          const scale = pixelsPerMetre / depthRatio(agentRoot.position.z);
          point.copy(agentRoot.position).project(camera);
          const dx = Math.abs(pointer.x - toX(point));
          const up = toY(point) - pointer.y;
          if (dx < 0.3 * scale && up > 0 && up < agent.height * scale) next = "grab";
        } else if (knock.phase !== "vanish" && knock.phase !== "drop") {
          const { pelvis, upperChest } = agent.ragdoll;
          point.addVectors(pelvis, upperChest).multiplyScalar(0.5);
          const scale = pixelsPerMetre / depthRatio(point.z);
          point.project(camera);
          if (Math.hypot(pointer.x - toX(point), pointer.y - toY(point)) < 0.42 * scale) {
            next = "grab";
          }
        }
      }
    }
    if (section.style.cursor !== next) section.style.cursor = next;
  }

  function click(event: MouseEvent) {
    if (suppressClick) {
      suppressClick = false;
      event.preventDefault();
      return;
    }
    // No agent on phones (or before he loads): clicks only reach the slime.
    if (!ready || reduced || isControl(event)) return;
    const bounds = canvas.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    if (x < bounds.left || x >= bounds.right || y < bounds.top || y >= bounds.bottom) return;
    const impact = agent && pickAgent(agent, x, y, bounds);
    if (agent && impact) {
      // Dissolving or dropping back in: he can't be hit.
      if (knock.phase === "vanish" || knock.phase === "drop") return;
      const { head, chest, waist, pelvis } = agent.idle;
      const height = impact.point.y;
      const hipHeight = pelvis.getWorldPosition(point).y;
      let part: CtaHit = "leg";
      let centre = pelvis;
      if (height >= head.getWorldPosition(point).y - 0.04) {
        part = "head";
        centre = head;
      } else if (height >= chest.getWorldPosition(point).y - 0.055) {
        part = "chest";
        centre = chest;
      } else if (height >= hipHeight - 0.09) {
        part = "gut";
        centre = waist;
      } else if (height >= hipHeight - 0.27) {
        part = "groin";
      }
      centre.getWorldPosition(point);
      const width = part === "head" ? 0.14 : 0.32;
      screen.copy(point);
      screen.x += width;
      screen.project(camera);
      point.project(camera);
      const across = clamp((ndc.x - point.x) / (screen.x - point.x), -1, 1);
      // A phys-gun punt: he goes limp from the pose he is in, carrying any hop speed. A body
      // already down just gets knocked about again.
      const live = knock.phase === "live";
      const direction = puntDirection(raycaster.ray.direction, across, screen);
      if (live) {
        const { x: vx, y: vy, z: vz } = bhop.velocity;
        agent.ragdoll.start(point.set(vx, vy, vz));
        dropWeapon(agent, point, direction);
      }
      knock.hit();
      agent.ragdoll.punt(impact.point, direction, live ? PUNT[part] : REPUNT);
      // The slime startles.
      if (!slime.hopping) hop(true);
      return;
    }
    point.copy(slimeRoot.position).addScaledVector(UP, 0.21).project(camera);
    const distance = Math.hypot(
      x - bounds.left - ((point.x + 1) * bounds.width) / 2,
      y - bounds.top - ((1 - point.y) * bounds.height) / 2,
    );
    if (distance < slimeReach()) hitSlime(camera.position, "poke");
  }

  function trackPointer(event: PointerEvent) {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.lastMove = performance.now();
    pointer.active = true;
    pointer.mouse = event.pointerType === "mouse";
    const rect = section.getBoundingClientRect();
    pointer.inside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;
    pointer.onControl =
      event.target instanceof Element && event.target.closest("a, button") !== null;
  }

  const syncPalette = () => {
    const style = getComputedStyle(section);
    const ink = new Color(style.getPropertyValue("--ink").trim() || "#0a0a0a");
    // Dark ink on the light stage reads heavier than light ink on dark: ease it off. Shadows
    // need more weight inside the lit pool of the dark stage to show at all.
    (floorUniforms.color.value as Color).copy(ink);
    floorUniforms.strength.value = ink.getHex() > 0x888888 ? 1 : 0.8;
    shadowStrength = ink.getHex() > 0x888888 ? 0.85 : 0.55;
    airFade = ink.getHex() > 0x888888 ? 3 : 8;
    const accent = style.getPropertyValue("--accent-ink").trim() || "#00ff88";
    rim.color.set(accent);
    burn.set(accent);
    groundBoots();
    draw(0);
  };
  syncPalette();
  const stopPalette = subscribeTheme(syncPalette);
  const observer = new ResizeObserver(layout);
  observer.observe(section);
  observer.observe(heading);
  const stopLoop = reduced ? () => {} : loopWhileVisible(box, (_time, dt) => draw(dt), "0px");
  section.addEventListener("click", click);
  if (!reduced) {
    section.style.touchAction = "pan-y pinch-zoom";
    section.addEventListener("pointerdown", startPress);
    section.addEventListener("lostpointercapture", endPress);
    window.addEventListener("pointermove", trackPointer, { passive: true });
    window.addEventListener("pointermove", movePress);
    window.addEventListener("pointerup", endPress);
    window.addEventListener("pointercancel", endPress);
    window.addEventListener("blur", dropPress);
  }

  /** Show the canvas once the slime is in, and on desktop once he is too, so he never pops in. */
  function reveal() {
    if (ready || disposed || !slimeLoaded) return;
    if (!agent && !agentFailed && !isPhone()) {
      // Desktop waits for him; make sure he is on his way.
      loadAgent();
      return;
    }
    if (warming) return;
    warming = true;
    warmUp(renderer, scene, camera, () => disposed)
      .catch(() => {})
      .then(() => {
        if (disposed) return;
        ready = true;
        layout();
        onReady();
      });
  }

  function loadAgent() {
    if (agentLoading) return;
    agentLoading = true;
    Promise.all([
      loader.loadAsync("/assets/models/fbi.glb"),
      loader.loadAsync("/assets/models/ct-anims.glb"),
      loader.loadAsync("/assets/models/ct-knife-anims.glb"),
      loader.loadAsync("/assets/models/ct-extra-anims.glb"),
      loader.loadAsync("/assets/models/m4a1s.glb"),
      loader.loadAsync("/assets/models/karambit.glb"),
    ])
      .then(
        ([
          agentAsset,
          rifleAnimsAsset,
          knifeAnimsAsset,
          extraAnimsAsset,
          m4Asset,
          karambitAsset,
        ]) => {
          if (disposed) {
            disposeObject(agentAsset.scene);
            disposeObject(m4Asset.scene);
            disposeObject(karambitAsset.scene);
            return;
          }
          const bones = new Map<string, Bone>();
          const skinnedMeshes: SkinnedMesh[] = [];
          const meshes: Mesh[] = [];
          agentRoot.position.set(0, 0, 0);
          agentRoot.rotation.set(0, 0, 0);
          agentRoot.add(agentAsset.scene);
          agentAsset.scene.traverse((node) => {
            if ((node as Bone).isBone) bones.set(node.name.replace(/_\d+$/, ""), node as Bone);
            if ((node as SkinnedMesh).isSkinnedMesh) skinnedMeshes.push(node as SkinnedMesh);
            const mesh = node as Mesh;
            if (mesh.isMesh) {
              meshes.push(mesh);
              mesh.frustumCulled = false;
              const material = mesh.material as MeshStandardMaterial;
              material.roughness = 0.8;
              material.metalness = 0;
            }
          });
          agentRoot.updateMatrixWorld(true);
          const bone = (name: string) => {
            const node = bones.get(name);
            if (!node) throw new Error(`ctaScene: bone ${name} not found`);
            return node;
          };
          // Retarget all 3 CS2 clip packs on a shared quaternion hemisphere while in bind pose.
          const refHemisphere = new Map<string, Quaternion>();
          const rifleClips = retargetCs2Clips(
            rifleAnimsAsset.scene,
            agentAsset.scene,
            rifleAnimsAsset.animations,
            undefined,
            undefined,
            refHemisphere,
          );
          const knifeClips = retargetCs2Clips(
            knifeAnimsAsset.scene,
            agentAsset.scene,
            knifeAnimsAsset.animations,
            undefined,
            undefined,
            refHemisphere,
          );
          const extraClips = retargetCs2Clips(
            extraAnimsAsset.scene,
            agentAsset.scene,
            extraAnimsAsset.animations,
            undefined,
            undefined,
            refHemisphere,
          );
          const clips = [...rifleClips, ...knifeClips, ...extraClips];
          const soles = findSoles(
            agentAsset.scene,
            bone("ankle_l"),
            bone("ankle_r"),
            bone("ball_l"),
            bone("ball_r"),
          );

          // Capture ragdoll joint limits with arms hanging neutrally, then restore bind pose.
          const armBones = (["l", "r"] as const).flatMap((s) => [
            bone(`arm_upper_${s}`),
            bone(`arm_lower_${s}`),
          ]);
          const armBind = armBones.map((b) => b.quaternion.clone());
          const downL = new Vector3(0.32, -1, 0.06).normalize();
          const downR = new Vector3(-0.32, -1, 0.06).normalize();
          const foreL = new Vector3(0.08, -1, 0.2).normalize();
          const foreR = new Vector3(-0.08, -1, 0.2).normalize();
          aimSegment(bone("arm_upper_l"), bone("arm_lower_l"), downL);
          aimSegment(bone("arm_lower_l"), bone("hand_l"), foreL);
          aimSegment(bone("arm_upper_r"), bone("arm_lower_r"), downR);
          aimSegment(bone("arm_lower_r"), bone("hand_r"), foreR);
          agentRoot.updateMatrixWorld(true);
          const ragdoll = makeCtaRagdoll(bone);
          ragdoll.neutral();
          armBones.forEach((b, i) => {
            const q = armBind[i];
            if (q) b.quaternion.copy(q);
          });
          agentRoot.updateMatrixWorld(true);

          // Mount both the M4A1-S and Karambit onto weapon_hand_r so switching is instant and zero-alloc.
          const weaponHand = bone("weapon_hand_r");
          const setupWeapon = (
            root: Object3D,
            mount: typeof M4_MOUNT_ON_FBI_WEAPON_HAND_R,
            metalness: number,
          ): WeaponSlot => {
            root.position.copy(mount.position);
            root.quaternion.copy(mount.quaternion);
            root.scale.setScalar(mount.scale);
            root.traverse((node) => {
              const mesh = node as Mesh;
              if (!mesh.isMesh) return;
              meshes.push(mesh);
              mesh.frustumCulled = false;
              const material = mesh.material as MeshStandardMaterial;
              // No scene envMap: ease metalness so gunmetal/steel keeps diffuse fill alongside speculars.
              material.metalness = metalness;
            });
            weaponHand.add(root);
            return { root, mount };
          };
          const weapons: Record<CtaWeapon, WeaponSlot> = {
            rifle: setupWeapon(m4Asset.scene, M4_MOUNT_ON_FBI_WEAPON_HAND_R, 0.45),
            knife: setupWeapon(karambitAsset.scene, KARAMBIT_MOUNT_ON_FBI_WEAPON_HAND_R, 0.5),
          };
          weapons.knife.root.visible = false;

          // Detachable M4A1-S magazine + fresh magazine held in hand_l during reload.
          const m4MagNode = m4Asset.scene.getObjectByName("m4a1s_mag");
          const m4Mag = m4MagNode && (m4MagNode as Mesh).isMesh ? (m4MagNode as Mesh) : undefined;
          let handMag: Mesh | undefined;
          if (m4Mag) {
            handMag = m4Mag.clone();
            handMag.position.copy(M4_MAG_IN_FBI_HAND_L.position);
            handMag.quaternion.copy(M4_MAG_IN_FBI_HAND_L.quaternion);
            handMag.scale.setScalar(M4_MAG_IN_FBI_HAND_L.scale);
            handMag.visible = false;
            handMag.frustumCulled = false;
            bone("hand_l").add(handMag);
            meshes.push(handMag);
          }

          // Suppressor muzzle anchor for muzzle flash & bullet tracer origin.
          const muzzleAnchor = new Object3D();
          muzzleAnchor.position.copy(MUZZLE_LOCAL);
          m4Asset.scene.add(muzzleAnchor);

          const idlePose = makeCtaIdle(bone, agentRoot, agentAsset.scene, clips);
          const dissolve = makeDissolve(meshes, agentRoot, burn);
          agent = {
            ragdoll,
            dissolve,
            meshes,
            skinnedMeshes,
            soles,
            weapons,
            weaponHand,
            m4Mag,
            handMag,
            muzzleAnchor,
            height: idlePose.head.getWorldPosition(point).y + 0.19,
            idle: idlePose,
          };
          syncWeaponVisibility(agent);
          // Place him from scratch: the stage may already be running without him.
          laidOut = false;
          if (ready) layout();
          else reveal();
        },
        dropAgent,
      )
      .catch((error: unknown) => {
        // A bug in setting him up, not a missing model: carry on all the same, but loudly.
        dropAgent();
        throw error;
      });
  }

  /** He is decorative: carry on with the slime alone, freeing whatever of him got in. */
  function dropAgent() {
    clearDroppedMags();
    if (dropped.active && dropped.slot) {
      disposeObject(dropped.slot.root);
      dropped.slot.root.removeFromParent();
      dropped.active = false;
      dropped.slot = null;
    }
    agent = undefined;
    disposeObject(agentRoot);
    agentRoot.clear();
    agentFailed = true;
    reveal();
  }

  loader
    .loadAsync("/assets/models/slime.glb")
    .then((slimeAsset) => {
      if (disposed) {
        disposeObject(slimeAsset.scene);
        return;
      }
      const model = slimeAsset.scene;
      model.position.y = 0.8;
      model.rotation.y = -Math.PI / 2;
      slimeRoot.add(model);
      // All five parts share one translucent material. The shell gets its own copy that writes
      // no depth and draws first; then the core, then the eyes and mouth on top, so sorting
      // can never flip them behind the core as it hops and turns.
      const seenMats = new Set<MeshStandardMaterial>();
      model.traverse((node) => {
        const mesh = node as Mesh;
        if (!mesh.isMesh) return;
        if (mesh.name.includes("Slime")) {
          const shell = (mesh.material as Material).clone() as MeshStandardMaterial;
          shell.depthWrite = false;
          mesh.material = shell;
          mesh.renderOrder = 0;
          seenMats.add(shell);
        } else {
          mesh.renderOrder = mesh.name.includes("Body") ? 1 : 2;
          seenMats.add(mesh.material as MeshStandardMaterial);
        }
      });
      slimeMats.push(...seenMats);
      slimeLoaded = true;
      reveal();
    })
    .catch(() => {
      // The scene is decorative. Keep the contact links available if a model fails to load.
    });
  if (!phone) loadAgent();

  return {
    dispose() {
      disposed = true;
      clearDroppedMags();
      stopLoop();
      stopPalette();
      observer.disconnect();
      section.removeEventListener("click", click);
      section.removeEventListener("pointerdown", startPress);
      section.removeEventListener("lostpointercapture", endPress);
      window.removeEventListener("pointermove", trackPointer);
      window.removeEventListener("pointermove", movePress);
      window.removeEventListener("pointerup", endPress);
      window.removeEventListener("pointercancel", endPress);
      window.removeEventListener("blur", dropPress);
      section.style.touchAction = previousTouchAction;
      section.style.cursor = previousCursor;
      disposeScene(scene, renderer);
    },
  };
}

function isControl(event: MouseEvent) {
  return event.target instanceof Element && event.target.closest("a, button") !== null;
}
