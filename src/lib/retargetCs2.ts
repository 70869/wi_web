import {
  AnimationClip,
  type KeyframeTrack,
  type Object3D,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
} from "three";

/**
 * Retarget CS2 worldmodel clips (`ct-anims.glb`, Source X-axis bones) onto a rig with matching
 * bone names (case-insensitive, trailing `_NN` exporter suffixes ignored) but different local
 * bone axes/lengths, such as `fbi.glb` (`pelvis_86`, `hand_r_54`, ...).
 *
 * For every bone `b`: `C_b = srcWorldRest_b^-1 * dstWorldRest_b`, then
 * `dstLocal(t) = C_parent^-1 * srcLocal(t) * C_b`.
 * Both rigs must be in their unmodified bind pose and share the same world orientation.
 */
const norm = (name: string) => name.toLowerCase();

function indexNodes(root: Object3D) {
  const map = new Map<string, Object3D>();
  root.traverse((node) => {
    if (node.name) map.set(norm(node.name), node);
  });
  return map;
}

function indexDestination(root: Object3D, src: Map<string, Object3D>) {
  const map = new Map<string, Object3D>();
  root.traverse((node) => {
    if (!node.name) return;
    const lower = norm(node.name);
    const stripped = lower.replace(/_\d+$/, "");
    const key = src.has(lower) ? lower : src.has(stripped) ? stripped : null;
    if (key && !map.has(key)) map.set(key, node);
  });
  return map;
}

const worldQuat = (node: Object3D) => node.getWorldQuaternion(new Quaternion());
const worldScale = (node: Object3D) => node.getWorldScale(new Vector3()).x;

export function retargetCs2Clips(
  srcRoot: Object3D,
  dstRoot: Object3D,
  clips: AnimationClip[],
  translatedBones: readonly string[] = ["pelvis", "wpnPivot", "wpn"],
  rootBone = "pelvis",
  refHemisphere: Map<string, Quaternion> = new Map(),
): AnimationClip[] {
  srcRoot.updateMatrixWorld(true);
  dstRoot.updateMatrixWorld(true);
  const src = indexNodes(srcRoot);
  const dst = indexDestination(dstRoot, src);

  const offset = new Map<string, Quaternion>();
  const parentOffset = new Map<string, Quaternion>();
  for (const [name, d] of dst) {
    const s = src.get(name);
    if (!s?.parent || !d.parent) continue;
    offset.set(name, worldQuat(s).invert().multiply(worldQuat(d)));
    parentOffset.set(name, worldQuat(s.parent).invert().multiply(worldQuat(d.parent)));
  }

  const rootKey = norm(rootBone);
  const moved = new Set(translatedBones.map(norm));
  const rs = src.get(rootKey);
  const rd = dst.get(rootKey);
  const tScale = rs?.parent && rd?.parent ? worldScale(rs.parent) / worldScale(rd.parent) : 1;

  // Process `idle` first so every other clip aligns its quaternion signs to the standing stance.
  const ordered = [...clips].sort((a, b) => (a.name === "idle" ? -1 : b.name === "idle" ? 1 : 0));
  const outByClip = new Map<AnimationClip, AnimationClip>();

  for (const clip of ordered) {
    const tracks: KeyframeTrack[] = [];
    for (const track of clip.tracks) {
      const dot = track.name.lastIndexOf(".");
      const bone = norm(track.name.slice(0, dot));
      const prop = track.name.slice(dot + 1);
      const c = offset.get(bone);
      const cp = parentOffset.get(bone);
      const dstNode = dst.get(bone);
      if (!c || !cp || !dstNode) continue;

      if (prop === "quaternion") {
        const values = track.values.slice();
        const q = new Quaternion();
        const prev = new Quaternion();
        const cpi = cp.clone().invert();
        const ref = refHemisphere.get(bone);
        for (let i = 0; i < values.length; i += 4) {
          q.fromArray(values, i).premultiply(cpi).multiply(c).normalize();
          if (i === 0) {
            if (ref && ref.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
            else if (!ref) refHemisphere.set(bone, q.clone());
          } else if (prev.dot(q) < 0) {
            q.set(-q.x, -q.y, -q.z, -q.w);
          }
          prev.copy(q);
          q.toArray(values, i);
        }
        tracks.push(
          new QuaternionKeyframeTrack(`${dstNode.name}.quaternion`, track.times.slice(), values),
        );
      } else if (prop === "position" && moved.has(bone)) {
        const values = track.values.slice();
        const p = new Vector3();
        const cpi = cp.clone().invert();
        for (let i = 0; i < values.length; i += 3) {
          p.fromArray(values, i).applyQuaternion(cpi).multiplyScalar(tScale).toArray(values, i);
        }
        tracks.push(
          new VectorKeyframeTrack(`${dstNode.name}.position`, track.times.slice(), values),
        );
      }
    }
    const out = new AnimationClip(clip.name, clip.duration, tracks);
    out.userData = { ...(clip.userData ?? {}) };
    outByClip.set(clip, out);
  }
  return clips.map((clip) => outByClip.get(clip) ?? clip);
}

/**
 * Mount transform for `m4a1s.glb` (metres, Y-up) parented under `fbi.glb`'s `weapon_hand_r` bone
 * (Source inches). Keeps the right hand on the grip and left hand on the handguard across all clips.
 */
export const M4_MOUNT_ON_FBI_WEAPON_HAND_R = {
  position: new Vector3(0.1996, -0.8478, -0.1236),
  quaternion: new Quaternion(0.5, -0.5, 0.5, 0.5),
  scale: 1 / 0.0254,
};

/**
 * Mount transform for `karambit.glb` (metres, Y-up) parented under `fbi.glb`'s `weapon_hand_r`
 * bone (Source inches). Places the index finger in the ring with the curved blade in CS2 reverse grip.
 */
export const KARAMBIT_MOUNT_ON_FBI_WEAPON_HAND_R = {
  position: new Vector3(1.5924, 0.758, 0.0641),
  quaternion: new Quaternion(0.1882, 0.72366, -0.10984, 0.65486),
  scale: 1 / 0.0254,
};

/** Rest local transform of `m4a1s_mag` inside `m4a1s.glb` (metres). */
export const M4_MAG_REST = {
  position: new Vector3(0.005539, 0.033785, 0.141461),
  quaternion: new Quaternion(0, 0, 0, 1),
  scale: 1,
};

/**
 * Mount transform for a fresh `m4a1s_mag` held in `fbi.glb`'s `hand_l` bone (Source inches)
 * while `reload` brings it from the vest pouch into the magwell.
 */
export const M4_MAG_IN_FBI_HAND_L = {
  position: new Vector3(-0.4742, 4.8962, 5.7024),
  quaternion: new Quaternion(-0.21549, 0.8131, 0.51232, -0.17309),
  scale: 1 / 0.0254,
};

/** Exact CS2 `reload_m4a1s` magazine keyframes (seconds at 30 fps). */
export const M4_RELOAD_TIMES = {
  drop: 0.467,
  freshInHand: 0.8,
  seat: 1.3,
} as const;
