import * as THREE from 'three';

const CLIP_ALIASES = {
  idle: ['idle', 'stand', 'breath', 'wait'],
  walk: ['walk', 'patrol', 'march'],
  run: ['run', 'sprint', 'charge'],
  aim: ['aim', 'ads', 'ready'],
  fire: ['fire', 'shoot', 'attack', 'slash', 'swing'],
  reload: ['reload'],
  hit: ['hit', 'hurt', 'flinch', 'damage', 'impact'],
  death: ['death', 'die', 'dying', 'fall'],
  equip: ['equip', 'draw']
};

export function hasSkeleton(root) {
  let found = false;
  root?.traverse(o => { if (o.isSkinnedMesh) found = true; });
  return found;
}

export function hasRiggedAnimations(root, animations) {
  return Array.isArray(animations) && animations.length > 0 && hasSkeleton(root);
}

export function findBone(root, namePattern) {
  if (!root || !namePattern) return null;
  const pat = String(namePattern).toLowerCase();
  let match = null;
  root.traverse(o => {
    if (match) return;
    if ((o.isBone || o.type === 'Bone') && (o.name || '').toLowerCase().includes(pat)) {
      match = o;
    }
  });
  return match;
}

export function attachToBone(root, boneName, child, pos = [0, 0, 0], rot = [0, 0, 0]) {
  if (!root || !child) return null;
  const bone = findBone(root, boneName);
  if (!bone) return null;
  root.updateMatrixWorld(true);
  const qRoot = root.getWorldQuaternion(new THREE.Quaternion());
  const qBone = bone.getWorldQuaternion(new THREE.Quaternion());
  const qComp = qRoot.clone().invert().multiply(qBone).invert();
  const qTarget = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0));
  // Compensate for root fitModel uniform scale so world-sized weapons stay 1:1
  const invScale = root.scale && root.scale.x > 0.001 ? 1 / root.scale.x : 1;
  child.scale.multiplyScalar(invScale);
  child.position.set(pos[0] * invScale, pos[1] * invScale, pos[2] * invScale).applyQuaternion(qComp);
  child.quaternion.copy(qComp).multiply(qTarget);
  bone.add(child);
  return bone;
}

/**
 * Clona un modelo glTF preservando jerarquías de huesos y Skeletons independientes
 * (equivalente ligero a SkeletonUtils.clone sin dependencias externas).
 */
export function cloneSkinnedModel(source) {
  if (!hasSkeleton(source)) return source.clone(true);

  const sourceLookup = new Map();
  const cloneLookup = new Map();

  const clone = source.clone(true);

  // Emparejar nodos por recorrido paralelo en profundidad
  const srcNodes = [];
  const dstNodes = [];
  source.traverse(n => srcNodes.push(n));
  clone.traverse(n => dstNodes.push(n));

  for (let i = 0; i < srcNodes.length && i < dstNodes.length; i++) {
    sourceLookup.set(srcNodes[i], dstNodes[i]);
    cloneLookup.set(dstNodes[i], srcNodes[i]);
  }

  clone.updateMatrixWorld(true);

  clone.traverse(node => {
    if (!node.isSkinnedMesh) return;
    const srcMesh = cloneLookup.get(node);
    if (!srcMesh || !srcMesh.skeleton) return;

    const srcBones = srcMesh.skeleton.bones;
    const clonedBones = srcBones.map(b => sourceLookup.get(b) || b);
    const inverses = srcMesh.skeleton.boneInverses.map(m => m.clone());
    const newSkeleton = new THREE.Skeleton(clonedBones, inverses);
    node.bind(newSkeleton, srcMesh.bindMatrix.clone());
    newSkeleton.update();
  });

  return clone;
}

function matchClipKey(clipName) {
  const lower = (clipName || '').toLowerCase();
  for (const [key, aliases] of Object.entries(CLIP_ALIASES)) {
    if (aliases.some(a => lower.includes(a))) return key;
  }
  return lower;
}

export function createAnimController(model, animations) {
  if (!model || !Array.isArray(animations) || animations.length === 0) return null;

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  const clips = {};

  for (const clip of animations) {
    const key = matchClipKey(clip.name);
    if (!clips[key]) {
      clips[key] = clip;
      actions[key] = mixer.clipAction(clip);
    }
    // También registrar por nombre exacto en minúsculas
    const exact = (clip.name || '').toLowerCase();
    if (exact && !actions[exact]) {
      clips[exact] = clip;
      actions[exact] = mixer.clipAction(clip);
    }
  }

  let activeAction = null;
  let activeKey = null;
  let onceTimer = 0;

  function resolve(name) {
    if (actions[name]) return { key: name, act: actions[name] };
    if (name === 'run' && actions.walk) return { key: 'walk', act: actions.walk };
    if (name === 'aim' && actions.idle) return { key: 'idle', act: actions.idle };
    return null;
  }

  function fadeTo(name, fade = 0.16, loop = true) {
    if (onceTimer > 0 && name !== 'death') return false;
    const resolved = resolve(name);
    if (!resolved) return false;
    const { key, act } = resolved;
    if (activeKey === key && act.isRunning()) return true;

    act.enabled = true;
    act.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    act.clampWhenFinished = !loop;

    if (activeAction && activeAction !== act) {
      act.reset();
      act.play();
      activeAction.crossFadeTo(act, fade, true);
    } else {
      act.reset();
      act.fadeIn(fade);
      act.play();
    }
    activeAction = act;
    activeKey = key;
    return true;
  }

  function playOnce(name, fade = 0.06, lockDuration = 0) {
    const resolved = resolve(name);
    if (!resolved) return false;
    const { key, act } = resolved;
    act.enabled = true;
    act.setLoop(THREE.LoopOnce, 1);
    act.clampWhenFinished = true;
    act.reset();
    if (activeAction && activeAction !== act) {
      act.play();
      activeAction.crossFadeTo(act, fade, true);
    } else {
      act.play();
    }
    activeAction = act;
    activeKey = key;
    onceTimer = lockDuration > 0 ? lockDuration : Math.max(0.15, (act.getClip()?.duration || 0.4) * 0.85);
    return true;
  }

  function update(dt) {
    if (onceTimer > 0) onceTimer = Math.max(0, onceTimer - dt);
    mixer.update(dt);
  }

  function dispose() {
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
  }

  // Iniciar en idle si existe
  fadeTo('idle', 0.05, true);

  return {
    mixer,
    actions,
    clips,
    get current() { return activeKey; },
    has: (name) => !!resolve(name),
    fadeTo,
    playOnce,
    update,
    dispose
  };
}
