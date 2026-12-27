import type { Bone, Camera, Material, Mesh, Object3D, Texture, WebGLRenderer } from "three";
import { Quaternion, Vector3 } from "three";

/**
 * Shared bits for the hand-posed 3D scenes (the story agent, the contact agent, the creeper):
 * springs, easing, world-space bone rotation, and a render loop that only runs while its box is
 * near the viewport.
 */

/** Critically-ish damped 3D spring around zero; `value` is a rotation vector or an offset. */
export function spring(k: number, c: number, max: number) {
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
export type Spring = ReturnType<typeof spring>;

export const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const damp = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Idle gaze: rests on a spot for a moment, then flicks to another, the way eyes do. Every other
 * glance or so comes back to centre. Feed `goal` to a damped look; it only picks targets.
 */
export function makeWander(yaw: number, pitch: number) {
  const goal = { yaw: 0, pitch: 0 };
  let until = 0;
  return (t: number) => {
    if (t >= until) {
      const home = Math.random() < 0.45;
      goal.yaw = home ? 0 : (Math.random() * 2 - 1) * yaw;
      goal.pitch = home ? 0 : (Math.random() * 2 - 1) * pitch;
      until = t + (home ? 1.4 : 0.7) + Math.random() * 1.6;
    }
    return goal;
  };
}

const _qParent = new Quaternion();
const _axis = new Vector3();
const _qDelta = new Quaternion();
const _qTmp = new Quaternion();

/** Rotate a bone by `delta`, expressed in world space: local' = P⁻¹ · delta · P · local. */
export function rotateWorld(bone: Object3D, delta: Quaternion) {
  if (bone.parent) bone.parent.getWorldQuaternion(_qParent);
  else _qParent.identity();
  _qTmp.copy(_qParent).invert().multiply(delta).multiply(_qParent);
  bone.quaternion.premultiply(_qTmp);
  bone.updateMatrixWorld(true);
}
export function rotateWorldAxis(bone: Object3D, axis: Vector3, angle: number) {
  if (angle === 0) return;
  rotateWorld(bone, _qDelta.setFromAxisAngle(axis, angle));
}
/** Apply a share of a world rotation vector (axis × angle). */
export function rotateWorldVec(bone: Object3D, rot: Vector3, share: number) {
  const angle = rot.length();
  if (angle < 1e-5) return;
  rotateWorldAxis(bone, _axis.copy(rot).divideScalar(angle), angle * share);
}

const _a = new Vector3();
const _b = new Vector3();
const _want = new Vector3();
const _qAim = new Quaternion();
const _qId = new Quaternion();
/** Turn `bone` so the segment to `child` points along `dir` (world, unit), by `amount` of the way. */
export function aimSegment(bone: Bone, child: Bone, dir: Vector3, amount = 1) {
  bone.getWorldPosition(_a);
  child.getWorldPosition(_b);
  const cur = _b.sub(_a).normalize();
  _qAim.setFromUnitVectors(cur, _want.copy(dir));
  if (amount < 1) _qAim.slerp(_qId, 1 - amount);
  rotateWorld(bone, _qAim);
}

/**
 * Runs `frame` on every animation frame while `box` is within `rootMargin` of the viewport
 * and the tab is visible, and not at all otherwise. `t` is seconds since the loop first ran,
 * `dt` is capped at 0.1s.
 */
export function loopWhileVisible(
  box: Element,
  frame: (t: number, dt: number) => void,
  rootMargin = "100px 0px",
  onVisibilityChange?: (visible: boolean) => void,
) {
  let raf = 0;
  let last = 0;
  let start = 0;
  let inView = false;
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (!start) start = now;
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    frame((now - start) / 1000, dt);
  };
  const sync = () => {
    const active = inView && !document.hidden;
    onVisibilityChange?.(active);
    cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
    if (active) raf = requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver(
    ([entry]) => {
      inView = !!entry?.isIntersecting;
      sync();
    },
    { rootMargin },
  );
  io.observe(box);
  document.addEventListener("visibilitychange", sync);
  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
    document.removeEventListener("visibilitychange", sync);
  };
}

export const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * Gets a scene ready for its first draw without a hitch: shaders compile off the main thread
 * where the browser can (KHR_parallel_shader_compile), then textures upload one per frame.
 * Drawing cold does all of it in one long task, right as the visitor is scrolling. Covers
 * hidden objects too, so showing one later doesn't stall either. Stops as soon as `cancelled`
 * says so: uploading after the scene is disposed would leak what it just freed.
 */
export async function warmUp(
  renderer: WebGLRenderer,
  scene: Object3D,
  camera: Camera,
  cancelled: () => boolean,
) {
  await renderer.compileAsync(scene, camera);
  const textures = new Set<Texture>();
  scene.traverse((o) => {
    const { material } = o as Mesh;
    if (!material) return;
    for (const m of Array.isArray(material) ? material : [material]) {
      for (const v of Object.values(m)) if ((v as Texture)?.isTexture) textures.add(v as Texture);
    }
  });
  for (const texture of textures) {
    if (cancelled()) return;
    renderer.initTexture(texture);
    await nextFrame();
  }
}

/** Frees every geometry, material and texture under `root`. */
export function disposeObject(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Material[];
    for (const m of mats) {
      for (const v of Object.values(m)) if ((v as Texture)?.isTexture) (v as Texture).dispose();
      m.dispose();
    }
  });
}

/** Frees every geometry, material and texture under `root`, then the renderer. */
export function disposeScene(root: Object3D, renderer: WebGLRenderer) {
  disposeObject(root);
  renderer.dispose();
}
