import * as THREE from 'three';
import { DECK_TOP } from './config.js';
import { S } from './state.js';

const DEBRIS_GEO = new THREE.BoxGeometry(0.16, 0.1, 0.14);
const DEBRIS_MATS = {};

function getDebrisMat(colorHex) {
  if (!DEBRIS_MATS[colorHex]) {
    DEBRIS_MATS[colorHex] = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.9, metalness: 0.1 });
  }
  return DEBRIS_MATS[colorHex];
}

function getFloorHeightAt(x, z, curY) {
  let floorY = DECK_TOP;
  if (S.floorZones && S.floorZones.length > 0) {
    for (const fz of S.floorZones) {
      if (x >= fz.minX && x <= fz.maxX && z >= fz.minZ && z <= fz.maxZ) {
        if (fz.y <= curY + 0.65 && fz.y > floorY) floorY = fz.y;
      }
    }
  }
  return floorY;
}

export function spawnRigidBody(mesh, opts = {}) {
  if (!mesh || !S.scene) return null;
  if (!mesh.parent) S.scene.add(mesh);

  const body = {
    mesh,
    vel: (opts.vel ? opts.vel.clone() : new THREE.Vector3()),
    angVel: (opts.angVel ? opts.angVel.clone() : new THREE.Vector3(
      (Math.random() - 0.5) * 9,
      (Math.random() - 0.5) * 9,
      (Math.random() - 0.5) * 9
    )),
    gravity: opts.gravity ?? -18.5,
    restitution: opts.restitution ?? 0.36,
    friction: opts.friction ?? 0.76,
    radius: opts.radius ?? 0.14,
    life: opts.life ?? 9.0,
    maxLife: opts.life ?? 9.0,
    sleeping: false,
    sharedGeo: !!opts.sharedGeo,
    sharedMat: !!opts.sharedMat
  };
  S.physicsBodies.push(body);
  // Limitar cuerpos activos simultáneos para sostener 60 FPS
  if (S.physicsBodies.length > 64) {
    const old = S.physicsBodies.shift();
    disposeRigidBody(old);
  }
  return body;
}

export function spawnDebrisBurst(origin, count = 7, colorHex = 0x5c5346, speed = 8.5) {
  if (S.gfxLevel === 'low') count = Math.min(count, 3);
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(DEBRIS_GEO, getDebrisMat(colorHex));
    m.position.copy(origin);
    m.scale.set(0.6 + Math.random() * 0.9, 0.5 + Math.random() * 0.8, 0.6 + Math.random() * 0.9);
    const ang = Math.random() * Math.PI * 2;
    const spd = (0.35 + Math.random() * 0.8) * speed;
    spawnRigidBody(m, {
      vel: new THREE.Vector3(Math.cos(ang) * spd, 2.5 + Math.random() * speed * 0.85, Math.sin(ang) * spd),
      radius: 0.09,
      restitution: 0.32,
      life: 4.5 + Math.random() * 2.5,
      sharedGeo: true,
      sharedMat: true
    });
  }
}

export function triggerBoneRagdoll(model, impulseDir) {
  if (!model) return;
  const bones = [];
  model.traverse(o => {
    if (!o.isBone) return;
    const n = (o.name || '').toLowerCase();
    if (n.includes('spine') || n.includes('head') || n.includes('arm') || n.includes('leg') || n.includes('thigh')) {
      bones.push({
        bone: o,
        rx: (Math.random() - 0.5) * 1.4 + (impulseDir ? -impulseDir.z * 0.5 : 0),
        ry: (Math.random() - 0.5) * 0.9,
        rz: (Math.random() - 0.5) * 1.4 + (impulseDir ? impulseDir.x * 0.5 : 0),
        t: 0
      });
    }
  });
  if (bones.length > 0) {
    S.boneRagdolls.push({ bones, life: 0.55 });
  }
}

function disposeRigidBody(b) {
  if (!b || !b.mesh) return;
  S.scene?.remove(b.mesh);
  if (!b.sharedGeo && b.mesh.geometry) b.mesh.geometry.dispose();
  if (!b.sharedMat && b.mesh.material) {
    if (Array.isArray(b.mesh.material)) b.mesh.material.forEach(m => m.dispose());
    else b.mesh.material.dispose();
  }
}

export function updatePhysics(dt) {
  // 1. Cuerpos rígidos en escena
  for (let i = S.physicsBodies.length - 1; i >= 0; i--) {
    const b = S.physicsBodies[i];
    b.life -= dt;
    if (b.life <= 0) {
      disposeRigidBody(b);
      S.physicsBodies.splice(i, 1);
      continue;
    }

    if (!b.sleeping) {
      b.vel.y += b.gravity * dt;
      const nx = b.mesh.position.x + b.vel.x * dt;
      const ny = b.mesh.position.y + b.vel.y * dt;
      const nz = b.mesh.position.z + b.vel.z * dt;

      // Rebote horizontal básico contra colisionadores sólidos del mapa
      let hitWall = false;
      for (const box of S.playerBoxes) {
        if (box.broken || box.isDefender) continue;
        const top = box.topY !== undefined ? box.topY : Infinity;
        if (ny > top) continue;
        if (nx + b.radius > box.minX && nx - b.radius < box.maxX && nz + b.radius > box.minZ && nz - b.radius < box.maxZ) {
          hitWall = true;
          break;
        }
      }
      if (hitWall) {
        b.vel.x *= -b.restitution;
        b.vel.z *= -b.restitution;
      } else {
        b.mesh.position.x = nx;
        b.mesh.position.z = nz;
      }

      const floorY = getFloorHeightAt(b.mesh.position.x, b.mesh.position.z, b.mesh.position.y) + b.radius;
      if (ny <= floorY) {
        b.mesh.position.y = floorY;
        if (Math.abs(b.vel.y) > 1.2) {
          b.vel.y = -b.vel.y * b.restitution;
          b.vel.x *= b.friction;
          b.vel.z *= b.friction;
          b.angVel.multiplyScalar(0.65);
        } else {
          b.vel.y = 0;
          b.vel.x *= Math.pow(0.15, dt * 6);
          b.vel.z *= Math.pow(0.15, dt * 6);
          b.angVel.multiplyScalar(Math.pow(0.1, dt * 6));
          if (b.vel.lengthSq() < 0.02) b.sleeping = true;
        }
      } else {
        b.mesh.position.y = ny;
      }

      b.mesh.rotation.x += b.angVel.x * dt;
      b.mesh.rotation.y += b.angVel.y * dt;
      b.mesh.rotation.z += b.angVel.z * dt;
    }

    // Encoger suavemente en el último segundo antes de desaparecer
    if (b.life < 0.8) {
      const s = Math.max(0.05, b.life / 0.8);
      b.mesh.scale.setScalar(s);
    }
  }

  // 2. Articulaciones ragdoll de huesos
  for (let i = S.boneRagdolls.length - 1; i >= 0; i--) {
    const rag = S.boneRagdolls[i];
    rag.life -= dt;
    const w = Math.max(0, Math.min(1, dt * 7));
    for (const item of rag.bones) {
      item.bone.rotation.x += item.rx * w;
      item.bone.rotation.y += item.ry * w;
      item.bone.rotation.z += item.rz * w;
    }
    if (rag.life <= 0) S.boneRagdolls.splice(i, 1);
  }
}

export function clearPhysicsBodies() {
  for (const b of S.physicsBodies) disposeRigidBody(b);
  S.physicsBodies.length = 0;
  S.boneRagdolls.length = 0;
}
