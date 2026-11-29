import * as THREE from 'three';
import { CHAPTER_ATMOSPHERE, DECK_TOP, WANPING_TOP } from './config.js';
import { S } from './state.js';
import { createBattlefieldEnvMap, createPBRTextures, makeBannerMaterial, makeMoonSurfaceTexture, makeRadialGlowTexture, makeROCFlagMaterial } from './textures.js';
import { createPostFX } from './postfx.js';
import { initPools, spawnFireParticle, spawnPooledImpact } from './pools.js';
import { cloneSkinnedModel } from './anim.js';
import { spawnDebrisBurst } from './physics.js';

export const mat = (color, rough = 0.95, metal = 0.02) => {
  const k = `${color}_${rough}_${metal}`;
  let m = S.MAT_CACHE.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    S.MAT_CACHE.set(k, m);
  }
  return m;
};

export function box(w, h, d, colorOrMat, x, y, z, parent = S.scene, opts = {}) {
  const mtrl = (typeof colorOrMat === 'object' && colorOrMat.isMaterial)
    ? colorOrMat
    : mat(colorOrMat, opts.rough, opts.metal);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mtrl);
  m.position.set(x, y, z);
  if (opts.cast) m.castShadow = true;
  if (opts.receive) m.receiveShadow = true;
  parent.add(m);
  return m;
}

function computeRestBox(root) {
  let hasSkinned = false;
  root.traverse(o => { if (o.isSkinnedMesh) hasSkinned = true; });
  if (!hasSkinned) return new THREE.Box3().setFromObject(root);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  root.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    box.union(tmp);
  });
  return box.isEmpty() ? new THREE.Box3().setFromObject(root) : box;
}

export function fitModel(src, targetLongest, opt = {}) {
  const m = cloneSkinnedModel(src);
  m.updateMatrixWorld(true);
  const bb0 = computeRestBox(m);
  const size = bb0.getSize(new THREE.Vector3());
  const longest = Math.max(size.x, size.y, size.z) || 1;
  m.scale.setScalar(targetLongest / longest);
  m.rotation.set(opt.rotX || 0, opt.rotY || 0, opt.rotZ || 0);
  m.updateMatrixWorld(true);
  const bb = computeRestBox(m);
  const c = bb.getCenter(new THREE.Vector3());
  m.position.set(-c.x + (opt.dx || 0), (opt.bottom ? -bb.min.y : -c.y) + (opt.dy || 0), -c.z + (opt.dz || 0));
  m.traverse(o => {
    if (o.isMesh) {
      o.castShadow = !opt.noCastShadow;
      o.receiveShadow = true;
      if (o.isSkinnedMesh) o.frustumCulled = false;
      if (o.material) {
        o.material = o.material.clone();
        if (opt.tint) o.material.color.lerp(new THREE.Color(opt.tint), 0.65);
        if (typeof o.material.roughness === 'number') {
          o.material.roughness = Math.min(0.86, Math.max(0.28, o.material.roughness || 0.72));
        }
        o.material.envMapIntensity = 0.88;
        if (opt.clothMicroNormal && !o.material.normalMap && S.pbr?.clothNormal) {
          o.material.normalMap = S.pbr.clothNormal;
          if (o.material.normalScale) o.material.normalScale.set(0.38, 0.38);
        }
        o.material.needsUpdate = true;
      }
    }
  });
  m.userData.baseY = m.position.y;
  m.userData.baseScale = m.scale.clone();
  m.userData.baseScaleY = m.scale.y;
  return m;
}

function prepareLivingGeometry(geo) {
  if (geo.userData.livingBounds) return geo.userData.livingBounds;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const size = bb.getSize(new THREE.Vector3());
  const botY = bb.min.y;
  const hipY = botY + Math.max(0.05, size.y * 0.45);
  const shoulderY = hipY + Math.max(0.05, size.y * 0.27);
  const bounds = {
    botY,
    hipY,
    shoulderY,
    cx: (bb.min.x + bb.max.x) * 0.5,
    spanX: Math.max(size.x, 0.01)
  };
  geo.userData.livingBounds = bounds;
  return bounds;
}

// Smooth C1-continuous GPU character deformation + Fresnel rim lighting (v4: full stride, twist, recoil, crouch, run, jump)
export function makeLiving(model, opt = {}) {
  const uniforms = [];
  const materials = [];
  const rimCol = new THREE.Color(opt.rimColor ?? 0x9cb8ee);
  const rimPower = opt.rimPower ?? 2.65;
  const rimInt = opt.rimInt ?? 0.38;

  model.traverse(o => {
    if (!o.isMesh || !o.geometry.attributes.position) return;
    const { botY, hipY, shoulderY, cx, spanX } = prepareLivingGeometry(o.geometry);
    o.material = o.material.clone();
    materials.push(o.material);
    const u = {
      uTime: { value: 0 }, uWalk: { value: 0 }, uAim: { value: 0 }, uHit: { value: 0 }, uDeath: { value: 0 },
      uFire: { value: 0 }, uCrouch: { value: 0 }, uRun: { value: 0 }, uJump: { value: 0 },
      uBot: { value: botY }, uHip: { value: hipY }, uShoulder: { value: shoulderY }, uCx: { value: cx }, uSpanX: { value: spanX },
      uRimColor: { value: rimCol.clone() }, uRimPower: { value: rimPower }, uRimInt: { value: rimInt }
    };
    o.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float uTime, uWalk, uAim, uHit, uDeath, uFire, uCrouch, uRun, uJump;
          uniform float uBot, uHip, uShoulder, uCx, uSpanX;
          vec2 rot2(vec2 v, float a){ float s=sin(a), c=cos(a); return vec2(c*v.x - s*v.y, s*v.x + c*v.y); }
        `)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float legW = 1.0 - smoothstep(uBot, uHip, position.y);
          float sideW = clamp((position.x - uCx) / (0.16 * uSpanX), -1.0, 1.0);
          float stride = sin(uTime * 9.0);
          float legAng = stride * uWalk * 0.56 * sideW * legW;
          vec2 legD = rot2(vec2(position.y - uHip, position.z), legAng);
          transformed.y = mix(transformed.y, uHip + legD.x, legW);
          transformed.z = mix(transformed.z, legD.y, legW);
          transformed.y += abs(stride) * 0.045 * uWalk * (1.0 - legW * 0.4) + uJump * 0.14 * legW;

          float upperW = smoothstep(uHip, uShoulder, position.y);
          float armW = smoothstep(0.22 * uSpanX, 0.46 * uSpanX, abs(position.x - uCx)) * upperW;
          vec2 twist = rot2(vec2(transformed.x - uCx, transformed.z), stride * 0.13 * uWalk * upperW);
          transformed.x = mix(transformed.x, uCx + twist.x, upperW);
          transformed.z = mix(transformed.z, twist.y, upperW);
          transformed.z -= stride * 0.12 * uWalk * sideW * armW;

          float breath = sin(uTime * 2.4) * 0.014 * upperW;
          transformed.y += breath - uCrouch * 0.22 * upperW - uDeath * 0.16 * upperW;
          transformed.z += (uAim * 0.065 + uRun * 0.11 - uFire * 0.10 - uDeath * 0.06 - uHit * 0.08) * upperW;
          transformed.x += sin(uTime * 58.0) * uHit * 0.075 * upperW;
        `);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform vec3 uRimColor;
          uniform float uRimPower, uRimInt, uHit;
        `)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float fresnelRim = pow(clamp(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), uRimPower);
          totalEmissiveRadiance += mix(uRimColor, vec3(1.0, 0.28, 0.14), clamp(uHit * 1.4, 0.0, 1.0)) * fresnelRim * (uRimInt + uHit * 0.65);
        `);
    };
    o.material.customProgramCacheKey = () => 'living-v4-full';
    uniforms.push(u);
  });
  return {
    time: (t) => { for (const u of uniforms) u.uTime.value = t; },
    set: (walk, aim, hit, death, extra = null) => {
      const fire = extra?.fire || 0;
      const crouch = extra?.crouch || 0;
      const run = extra?.run || 0;
      const jump = extra?.jump || 0;
      for (const u of uniforms) {
        u.uWalk.value = walk; u.uAim.value = aim; u.uHit.value = hit; u.uDeath.value = death;
        u.uFire.value = fire; u.uCrouch.value = crouch; u.uRun.value = run; u.uJump.value = jump;
      }
    },
    setRim: (hex) => { for (const u of uniforms) u.uRimColor.value.setHex(hex); },
    dispose: () => { for (const m of materials) m.dispose(); }
  };
}

let LION_PARTS = null;
function makeStoneLion() {
  if (!LION_PARTS) {
    LION_PARTS = {
      base: new THREE.BoxGeometry(0.9, 0.28, 0.9),
      body: new THREE.SphereGeometry(0.34, 10, 8),
      chest: new THREE.SphereGeometry(0.26, 10, 8),
      head: new THREE.SphereGeometry(0.25, 10, 8),
      mane: new THREE.TorusGeometry(0.24, 0.085, 6, 10),
      ear: new THREE.ConeGeometry(0.075, 0.17, 5),
      eye: new THREE.SphereGeometry(0.035, 6, 6),
      nose: new THREE.SphereGeometry(0.06, 6, 6),
      tail: new THREE.CylinderGeometry(0.05, 0.07, 0.42, 6),
      leg: new THREE.CylinderGeometry(0.075, 0.09, 0.36, 6)
    };
  }
  const g = new THREE.Group();
  const stone = mat(0x9b9587, 1), dark = mat(0x6d685e, 1);
  const M = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o;
  };
  M(LION_PARTS.base, dark, 0, 0.14, 0);
  const body = M(LION_PARTS.body, stone, 0, 0.62, 0); body.scale.set(1.35, 0.95, 0.95);
  M(LION_PARTS.chest, stone, 0, 0.8, 0.22);
  M(LION_PARTS.head, stone, 0, 1.03, 0.3);
  M(LION_PARTS.mane, dark, 0, 1.03, 0.27);
  for (const s of [-1, 1]) {
    M(LION_PARTS.ear, stone, s * 0.15, 1.27, 0.3);
    M(LION_PARTS.eye, dark, s * 0.1, 1.06, 0.52);
  }
  M(LION_PARTS.nose, dark, 0, 0.98, 0.55);
  M(LION_PARTS.tail, stone, 0, 0.72, -0.45, 0.9);
  for (const [x, z] of [[-0.22, 0.24], [0.22, 0.24], [-0.22, -0.2], [0.22, -0.2]]) {
    M(LION_PARTS.leg, stone, x, 0.38, z);
  }
  return g;
}

function makeTheaterCtx(id) {
  const root = new THREE.Group();
  root.visible = false;
  S.scene.add(root);
  return {
    id,
    root,
    worldColliders: [],
    playerBoxes: [],
    floorZones: [],
    sandbagClusters: [],
    explosiveBarrels: [],
    lanterns: [],
    shootableLanterns: [],
    fireLights: [],
    animProps: [],
    supplyCrate: null,
    supplyPos: { x: 32, z: 3.2 },
    mgEmplacement: null,
    mgHead: null,
    mgFlash: null,
    mgPos: { x: 24.5, z: -2.0 },
    flagMesh: null
  };
}

function addSandbagClusterTo(ctx, x, z, rotY = 0, baseY = DECK_TOP) {
  const cluster = { x, z, baseY, hp: 120, maxHp: 120, stage: 0, broken: false, meshes: [], colBox: null };
  const sMat = S.pbr.sandMat;
  const g = new THREE.Group();
  g.position.set(x, baseY, z);
  g.rotation.y = rotY;

  const offsets = [
    [0, 0.20, -0.28, 1.35, 0.52, 0.82],
    [0, 0.20, 0.28, 1.35, 0.52, 0.82],
    [0, 0.68, 0.00, 1.28, 0.54, 0.85]
  ];
  for (let i = 0; i < offsets.length; i++) {
    const [ox, oy, oz, sx, sy, sz] = offsets[i];
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.68, 8, 6), sMat);
    m.scale.set(sx, sy, sz);
    m.position.set(ox, oy, oz);
    if (i === 2) m.rotation.y = 0.09;
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.sandbagCluster = cluster;
    g.add(m);
    cluster.meshes.push(m);
    ctx.worldColliders.push(m);
  }
  const stakeMat = mat(0x4b3826, 0.92);
  for (const sz of [-0.45, 0.45]) {
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.05, 5), stakeMat);
    stake.position.set(0.56, 0.52, sz);
    stake.rotation.z = -0.08;
    g.add(stake);
  }
  ctx.root.add(g);

  const colBox = { minX: x - 0.82, maxX: x + 0.82, minZ: z - 0.78, maxZ: z + 0.78, topY: baseY + 0.92, cluster };
  cluster.colBox = colBox;
  ctx.playerBoxes.push(colBox);
  ctx.sandbagClusters.push(cluster);
}

export function damageSandbagCluster(cluster, dmg, hitPos) {
  if (!cluster || cluster.broken) return;
  const by = cluster.baseY !== undefined ? cluster.baseY : DECK_TOP;
  cluster.hp -= dmg;
  spawnPooledImpact(hitPos || new THREE.Vector3(cluster.x, by + 0.5, cluster.z), 0xc4b28a, 4);
  if (cluster.hp <= 60 && cluster.stage === 0) {
    cluster.stage = 1;
    cluster.meshes[2].visible = false;
    cluster.colBox.topY = by + 0.48;
  }
  if (cluster.hp <= 0) {
    cluster.broken = true;
    for (const m of cluster.meshes) m.visible = false;
    cluster.colBox.topY = by;
    cluster.colBox.broken = true;
    spawnPooledImpact(new THREE.Vector3(cluster.x, by + 0.4, cluster.z), 0xa89268, 8);
    spawnDebrisBurst(new THREE.Vector3(cluster.x, by + 0.45, cluster.z), 6, 0x9c8964, 5.5);
  }
}

function addExplosiveBarrelTo(ctx, x, z) {
  const b = { x, z, exploded: false, hp: 38, mesh: null, colBox: null };
  const grp = new THREE.Group();
  grp.position.set(x, DECK_TOP, z);

  const bodyMat = S.pbr?.barrelMat || new THREE.MeshStandardMaterial({ color: 0x9c2c20, roughness: 0.55, metalness: 0.45 });
  const rimMat = mat(0x282b2e, 0.48, 0.72);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 12), bodyMat);
  body.position.y = 0.61;
  body.castShadow = true;
  body.receiveShadow = true;
  for (const ry of [0.06, 0.42, 0.80, 1.16]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.022, 5, 14), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = ry;
    grp.add(rim);
  }
  const bung = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8), mat(0xd4a64a, 0.4, 0.78));
  bung.position.set(0.22, 1.20, 0.08);
  const slat = box(0.92, 0.06, 0.92, 0x4b3824, 0, 0.03, 0, grp);
  body.userData.explosiveBarrel = b;
  slat.userData.explosiveBarrel = b;
  grp.add(body, bung);
  ctx.root.add(grp);

  ctx.worldColliders.push(body);
  const colBox = { minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5, topY: DECK_TOP + 1.18, barrel: b };
  b.mesh = grp;
  b.colBox = colBox;
  ctx.playerBoxes.push(colBox);
  ctx.explosiveBarrels.push(b);
}

function addCzechHedgehog(ctx, x, z, scale = 1.0, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, DECK_TOP, z);
  g.rotation.y = rotY;
  const iron = mat(0x3a3e44, 0.55, 0.72);
  const beamGeo = new THREE.BoxGeometry(0.14 * scale, 1.65 * scale, 0.14 * scale);
  const rots = [
    [0.58, 0.25, 0.48],
    [-0.58, 0.65, -0.45],
    [0.38, -0.7, -0.62]
  ];
  for (const [rx, ry, rz] of rots) {
    const beam = new THREE.Mesh(beamGeo, iron);
    beam.position.y = 0.62 * scale;
    beam.rotation.set(rx, ry, rz);
    beam.castShadow = true;
    beam.receiveShadow = true;
    g.add(beam);
  }
  ctx.root.add(g);
  ctx.playerBoxes.push({
    minX: x - 0.68 * scale, maxX: x + 0.68 * scale,
    minZ: z - 0.68 * scale, maxZ: z + 0.68 * scale,
    topY: DECK_TOP + 1.15 * scale
  });
}

function addBarbedWireCoil(ctx, x, z, len = 3.6, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, DECK_TOP, z);
  g.rotation.y = rotY;
  const postMat = mat(0x4b3826, 0.92);
  const wireMat = mat(0x52575e, 0.45, 0.75);
  const coilGeo = new THREE.TorusGeometry(0.42, 0.025, 5, 12);
  for (let ox = -len * 0.45; ox <= len * 0.45; ox += 0.65) {
    const coil = new THREE.Mesh(coilGeo, wireMat);
    coil.position.set(ox, 0.44, 0);
    coil.rotation.y = 0.35;
    g.add(coil);
  }
  for (const ox of [-len * 0.46, 0, len * 0.46]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.95, 5), postMat);
    post.position.set(ox, 0.47, 0);
    g.add(post);
  }
  ctx.root.add(g);
  const hw = Math.abs(Math.cos(rotY)) * len * 0.5 + 0.45;
  const hd = Math.abs(Math.sin(rotY)) * len * 0.5 + 0.45;
  ctx.playerBoxes.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, topY: DECK_TOP + 0.92 });
}

function addCoverWall(ctx, x, z, w, h, d, colorOrMat) {
  const m = box(w, h, d, colorOrMat, x, DECK_TOP + h * 0.5, z, ctx.root, { cast: true, receive: true });
  ctx.worldColliders.push(m);
  ctx.playerBoxes.push({
    minX: x - w * 0.5, maxX: x + w * 0.5,
    minZ: z - d * 0.5, maxZ: z + d * 0.5,
    topY: DECK_TOP + h + 0.04
  });
  return m;
}

function addSupplyAndMG(ctx, supX, supZ, mgX, mgZ) {
  ctx.supplyPos = { x: supX, z: supZ };
  const crateM = S.pbr?.crateMat || 0x4b4130;
  ctx.supplyCrate = box(1.36, 0.88, 0.88, crateM, supX, DECK_TOP + 0.44, supZ, ctx.root, { cast: true, receive: true });
  box(1.40, 0.12, 0.92, 0x323538, supX, DECK_TOP + 0.86, supZ, ctx.root);
  // Botiquín médico y caja de clips de munición junto al cajón principal
  box(0.56, 0.34, 0.44, 0xd8d2c4, supX - 0.26, DECK_TOP + 1.08, supZ + 0.12, ctx.root, { cast: true });
  box(0.24, 0.04, 0.08, 0xb8241c, supX - 0.26, DECK_TOP + 1.26, supZ + 0.12, ctx.root);
  box(0.08, 0.04, 0.24, 0xb8241c, supX - 0.26, DECK_TOP + 1.26, supZ + 0.12, ctx.root);
  box(0.48, 0.26, 0.34, crateM, supX + 0.36, DECK_TOP + 1.04, supZ - 0.10, ctx.root, { cast: true });
  ctx.worldColliders.push(ctx.supplyCrate);
  ctx.playerBoxes.push({ minX: supX - 0.9, maxX: supX + 0.9, minZ: supZ - 0.7, maxZ: supZ + 0.7, topY: DECK_TOP + 0.88 });

  ctx.mgPos = { x: mgX, z: mgZ };
  const mgEmplacement = new THREE.Group();
  mgEmplacement.position.set(mgX, DECK_TOP, mgZ);
  const legMat = mat(0x2d3033, 0.7, 0.45);
  for (const [lx, lz, rz] of [[-0.4, 0, -0.32], [0.35, -0.35, 0.35], [0.35, 0.35, 0.35]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.05, 6), legMat);
    leg.position.set(lx, 0.5, lz); leg.rotation.z = rz; mgEmplacement.add(leg);
  }
  // Lata condensadora de vapor y caja lateral de cinta de munición Tipo 24
  const condCan = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 8), mat(0x4b5142, 0.55, 0.62));
  condCan.position.set(-0.34, 0.14, 0.32);
  mgEmplacement.add(condCan);
  box(0.32, 0.24, 0.22, crateM, 0.28, 0.12, 0.42, mgEmplacement);

  const mgHead = new THREE.Group();
  mgHead.position.set(0, 1.05, 0);
  mgHead.rotation.y = Math.PI / 2;
  box(0.16, 0.18, 0.56, 0x26292c, 0, 0, 0.08, mgHead, { rough: 0.5, metal: 0.7 });
  const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 10), mat(0x3a3e40, 0.45, 0.75));
  jacket.rotation.x = Math.PI / 2; jacket.position.set(0, 0.02, -0.52); mgHead.add(jacket);
  // Asas dobles de disparo + cinta de latón colgante
  for (const gx of [-0.07, 0.07]) {
    box(0.028, 0.14, 0.028, 0x5c3a20, gx, 0.03, 0.38, mgHead);
  }
  const beltFeed = box(0.28, 0.03, 0.10, mat(0xd4a64a, 0.35, 0.85), 0.18, -0.05, 0.02, mgHead);
  beltFeed.rotation.z = -0.35;
  const shieldMat = S.pbr?.armorMat || 0x3b4034;
  const shield = box(0.72, 0.52, 0.045, shieldMat, 0, 0.08, -0.22, mgHead, { rough: 0.65, metal: 0.48 });
  shield.userData.isMgShield = true;
  ctx.worldColliders.push(shield);
  const mgFlash = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.36, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.25, 0.55), transparent: true, opacity: 0.9, depthWrite: false })
  );
  mgFlash.rotation.x = -Math.PI / 2; mgFlash.position.set(0, 0.02, -0.98); mgFlash.visible = false;
  mgHead.add(mgFlash);
  mgEmplacement.add(mgHead);
  ctx.root.add(mgEmplacement);
  ctx.mgEmplacement = mgEmplacement;
  ctx.mgHead = mgHead;
  ctx.mgFlash = mgFlash;
  ctx.playerBoxes.push({ minX: mgX - 0.8, maxX: mgX + 0.6, minZ: mgZ - 0.6, maxZ: mgZ + 0.6, topY: DECK_TOP + 1.25 });
}

function addBattlefieldPropsTo(ctx, opts = {}) {
  const crateM = S.pbr?.crateMat || 0x5a452d;
  const ironM = mat(0x2b2d30, 0.65, 0.62);
  // Pilas de cajas militares y braseros de guardia
  for (const [cx, cz, ry] of (opts.crates || [])) {
    const g = new THREE.Group();
    g.position.set(cx, DECK_TOP, cz);
    g.rotation.y = ry || 0;
    box(0.95, 0.62, 0.72, crateM, 0, 0.31, 0, g, { cast: true, receive: true });
    box(0.68, 0.46, 0.54, crateM, 0.14, 0.85, -0.05, g, { cast: true });
    ctx.root.add(g);
  }
  for (const [bx, bz] of (opts.braziers || [])) {
    const bg = new THREE.Group();
    bg.position.set(bx, DECK_TOP, bz);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.78, 8), ironM);
    drum.position.y = 0.39;
    const coals = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 7, 5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 0.65, 0.16) })
    );
    coals.scale.set(1, 0.5, 1);
    coals.position.y = 0.78;
    bg.add(drum, coals);
    ctx.root.add(bg);
    ctx.animProps.push({ type: 'brazier', mesh: coals, x: bx, z: bz, ph: bx * 0.3 + bz });
  }
  if (opts.stele) {
    const [sx, sz] = opts.stele;
    const stMat = S.pbr?.wallMat || 0x8a8272;
    box(0.95, 0.4, 0.95, stMat, sx, DECK_TOP + 0.2, sz, ctx.root, { cast: true });
    box(0.55, 2.35, 0.28, stMat, sx, DECK_TOP + 1.55, sz, ctx.root, { cast: true });
  }
}

function makeWavingFlagMesh(flagMat) {
  const geo = new THREE.PlaneGeometry(2.3, 1.4, 16, 8);
  const matClone = flagMat.clone();
  matClone.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = S.waterTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float edge = clamp((position.x + 1.15) / 2.3, 0.0, 1.0);
      transformed.z += sin(uTime * 4.5 - position.x * 3.1 + position.y * 1.4) * 0.22 * edge;
      transformed.y += cos(uTime * 3.2 - position.x * 2.2) * 0.05 * edge;
    `);
  };
  matClone.customProgramCacheKey = () => 'roc-flag-wave-v1';
  const m = new THREE.Mesh(geo, matClone);
  m.rotation.y = -Math.PI / 2;
  return m;
}

export function resetWorldProps() {
  for (const c of S.sandbagClusters) {
    const by = c.baseY !== undefined ? c.baseY : DECK_TOP;
    c.hp = c.maxHp;
    c.stage = 0;
    c.broken = false;
    c.colBox.broken = false;
    c.colBox.topY = by + 0.92;
    for (const m of c.meshes) m.visible = true;
  }
  for (const b of S.explosiveBarrels) {
    b.exploded = false;
    b.hp = 38;
    b.mesh.visible = true;
    b.colBox.broken = false;
  }
  for (const l of S.lanterns) {
    l.intact = true;
    if (l.mesh) l.mesh.visible = true;
    if (l.glowSprite) l.glowSprite.visible = true;
    if (l.light) l.light.intensity = l.baseInt;
  }
}

function buildSkyDome() {
  const skyGeo = new THREE.SphereGeometry(320, 18, 12);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(CHAPTER_ATMOSPHERE[0].skyTop) },
      uHorizon: { value: new THREE.Color(CHAPTER_ATMOSPHERE[0].skyHor) },
      uGlow: { value: new THREE.Color(CHAPTER_ATMOSPHERE[0].glow) }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTop, uHorizon, uGlow;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y * 1.4, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.65));
        float east = max(0.0, dir.x) * (1.0 - smoothstep(0.0, 0.45, abs(dir.y)));
        col += uGlow * east * 0.55;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  S.skyDome = new THREE.Mesh(skyGeo, skyMat);
  S.scene.add(S.skyDome);
}

export function setChapterAtmosphere(ch) {
  const pal = CHAPTER_ATMOSPHERE[Math.min(CHAPTER_ATMOSPHERE.length - 1, Math.max(0, ch))] || CHAPTER_ATMOSPHERE[0];
  S.scene.background.setHex(pal.fog);
  S.scene.fog.color.setHex(pal.fog);
  S.scene.fog.density = pal.fogDens;
  S.moonLight.color.setHex(pal.moon);
  if (S.skyDome && S.skyDome.material && S.skyDome.material.uniforms) {
    S.skyDome.material.uniforms.uTop.value.setHex(pal.skyTop);
    S.skyDome.material.uniforms.uHorizon.value.setHex(pal.skyHor);
    S.skyDome.material.uniforms.uGlow.value.setHex(pal.glow);
  }
  if (S.pbr) S.pbr.setRainWetness(Boolean(pal.wet || ch === 2 || ch === 8));
  if (S.postFX?.setLook) {
    S.postFX.setLook({ tint: pal.gradeTint ?? 0xffffff, sat: pal.gradeSat ?? 1.0 });
  }
}

function buildBridgeTheater() {
  const ctx = makeTheaterCtx('bridge');
  const cobble = S.pbr.cobbleMat;
  const wallMat = S.pbr.wallMat;

  // River water & banks
  const geo = new THREE.PlaneGeometry(122, 250, 26, 40);
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x17262e, roughness: 0.28, metalness: 0.62 });
  waterMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = S.waterTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.z += sin(uTime*1.1 + position.x*0.12 + position.y*0.05) * 0.28;
    `);
  };
  waterMat.customProgramCacheKey = () => 'water-v1';
  const water = new THREE.Mesh(geo, waterMat);
  water.rotation.x = -Math.PI / 2; water.position.y = 0; water.receiveShadow = true;
  ctx.root.add(water);

  box(150, 4, 250, 0x3b4230, -126, 0, 0, ctx.root, { receive: true });
  box(150, 4, 250, 0x3b4230, 150, 0, 0, ctx.root, { receive: true });
  const trunk = mat(0x3b2f22, 1), leaf = mat(0x273a26, 1);
  for (let i = 0; i < 26; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side * (72 + Math.random() * 60), z = (Math.random() - 0.5) * 220;
    const h = 5 + Math.random() * 5;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, h, 6), trunk); t.position.set(x, h / 2, z); ctx.root.add(t);
    const c = new THREE.Mesh(new THREE.ConeGeometry(2.4, h * 0.8, 7), leaf); c.position.set(x, h * 0.95, z); ctx.root.add(c);
  }
  for (let i = 0; i < 8; i++) {
    const w = 6 + Math.random() * 6, h = 5 + Math.random() * 6;
    box(w, h, w, 0x383b35, -85 - Math.random() * 40, h / 2, (Math.random() - 0.5) * 110, ctx.root);
  }

  // Main Lugouqiao stone deck
  box(124, 1.2, 10, cobble, 0, 6, 0, ctx.root, { cast: true, receive: true });
  ctx.floorZones.push({ minX: -62, maxX: 62, minZ: -5.0, maxZ: 5.0, y: DECK_TOP });

  // Stone parapets: split north parapet at x = 44..54 to allow walking onto the Railway Bridge causeway
  const paraMat = S.pbr.parapetMat || wallMat;
  const copingMat = mat(0x7c7466, 0.85, 0.05);
  ctx.worldColliders.push(
    box(106, 1.1, 0.75, paraMat, -9, 7.15, -4.72, ctx.root, { cast: true, receive: true }),
    box(8, 1.1, 0.75, paraMat, 58, 7.15, -4.72, ctx.root, { cast: true, receive: true }),
    box(124, 1.1, 0.75, paraMat, 0, 7.15, 4.72, ctx.root, { cast: true, receive: true })
  );
  // Stone coping trim & rhythmic balustrade posts between lion plinths
  box(106, 0.12, 0.84, copingMat, -9, 7.72, -4.72, ctx.root, { receive: true });
  box(8, 0.12, 0.84, copingMat, 58, 7.72, -4.72, ctx.root, { receive: true });
  box(124, 0.12, 0.84, copingMat, 0, 7.72, 4.72, ctx.root, { receive: true });
  for (let x = -52; x <= 52; x += 4) {
    if (Math.abs(x % 8) === 0) continue;
    for (const z of [-4.72, 4.72]) {
      if (z < 0 && x > 43 && x < 55) continue;
      box(0.28, 1.24, 0.86, copingMat, x, 7.22, z, ctx.root, { cast: true });
    }
  }

  // Piers + cutwaters
  for (let x = -55; x <= 55; x += 11) {
    box(2.7, 8, 9.4, 0x605a51, x, 2, 0, ctx.root, { cast: true, receive: true });
    for (const z of [-5.3, 5.3]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(1.6, 4.2, 4), mat(0x605a51, 1));
      c.rotation.x = z < 0 ? Math.PI / 2 : -Math.PI / 2;
      c.position.set(x, 1.2, z);
      ctx.root.add(c);
    }
  }
  // Arches under spans
  for (let x = -49.5; x <= 49.5; x += 11) {
    const a = new THREE.Mesh(new THREE.TorusGeometry(4.95, 0.6, 6, 20, Math.PI), mat(0x6b655a, 1));
    a.rotation.z = Math.PI; a.position.set(x, 5.5, 0); a.scale.z = 0.92;
    ctx.root.add(a);
  }

  // Famous stone lions
  for (let x = -56; x <= 56; x += 8) {
    for (const z of [-4.72, 4.72]) {
      if (z < 0 && x > 43 && x < 55) continue;
      const l = makeStoneLion();
      l.position.set(x, 7.7, z); l.rotation.y = z < 0 ? 0 : Math.PI; l.scale.setScalar(1.02);
      ctx.root.add(l);
      S.lionGroups.push(l);
    }
  }

  // Parallel Railway Bridge north of Lugouqiao (z = -15.5..-10.6)
  box(118, 0.85, 5.0, 0x3b3835, 1, DECK_TOP - 0.425, -13.1, ctx.root, { cast: true, receive: true });
  for (let x = -54; x <= 58; x += 2.4) {
    box(0.45, 0.14, 4.2, 0x4b3828, x, DECK_TOP + 0.06, -13.1, ctx.root);
  }
  box(118, 0.14, 0.14, 0x5c6268, 1, DECK_TOP + 0.16, -14.0, ctx.root, { metal: 0.7, rough: 0.45 });
  box(118, 0.14, 0.14, 0x5c6268, 1, DECK_TOP + 0.16, -12.2, ctx.root, { metal: 0.7, rough: 0.45 });
  for (let x = -50; x <= 50; x += 12) {
    const tColL = box(0.42, 4.6, 0.42, 0x2c3035, x, DECK_TOP + 2.3, -15.3, ctx.root, { metal: 0.6, rough: 0.5 });
    const tColR = box(0.42, 4.6, 0.42, 0x2c3035, x, DECK_TOP + 2.3, -10.9, ctx.root, { metal: 0.6, rough: 0.5 });
    box(0.36, 0.36, 4.8, 0x2c3035, x, DECK_TOP + 4.5, -13.1, ctx.root, { metal: 0.6, rough: 0.5 });
    ctx.worldColliders.push(tColL, tColR);
    box(1.8, 6.8, 4.4, 0x575148, x, 3.0, -13.1, ctx.root, { cast: true, receive: true });
  }
  ctx.floorZones.push({ minX: -58, maxX: 60, minZ: -15.6, maxZ: -10.6, y: DECK_TOP });

  // Eastern causeway linking Lugouqiao (z = -4.2) and Railway Bridge (z = -11.5) at x = 44.5..54.5
  box(10.5, 1.2, 7.6, wallMat, 49.5, 6.0, -7.8, ctx.root, { cast: true, receive: true });
  ctx.floorZones.push({ minX: 44.2, maxX: 54.8, minZ: -11.6, maxZ: -4.2, y: DECK_TOP });

  let lightCount = 0;
  const postMat = mat(0x272a2e, 0.6, 0.7);
  const capMat = mat(0x1f2226, 0.55, 0.65);
  const lanternGlowTex = makeRadialGlowTexture('rgba(255,214,132,0.9)', 'rgba(255,148,54,0.28)');
  const lanternPostGeo = new THREE.CylinderGeometry(0.035, 0.045, 0.72, 6);
  const lanternCapGeo = new THREE.ConeGeometry(0.32, 0.16, 6);
  for (let x = -48; x <= 48; x += 12) {
    for (const z of [-4.72, 4.72]) {
      const post = new THREE.Mesh(lanternPostGeo, postMat);
      post.position.set(x, 8.06, z);
      ctx.root.add(post);
      const cap = new THREE.Mesh(lanternCapGeo, capMat);
      cap.position.set(x, 8.64, z);
      ctx.root.add(cap);
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 0.92, 0.42) })
      );
      lamp.position.set(x, 8.42, z);
      ctx.root.add(lamp);
      const glowSprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: lanternGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      glowSprite.position.set(x, 8.42, z);
      glowSprite.scale.setScalar(1.85);
      ctx.root.add(glowSprite);
      let pl = null;
      if (lightCount < 3 && (x === -48 || x === 0 || x === 48) && z < 0) {
        pl = new THREE.PointLight(0xffa95c, 18, 26, 2);
        pl.position.set(x, 8.2, z);
        ctx.root.add(pl);
        lightCount++;
      }
      const item = { mesh: lamp, glowSprite, light: pl, baseInt: pl ? 18 : 0, intact: true };
      lamp.userData.lantern = item;
      ctx.lanterns.push(item);
      ctx.shootableLanterns.push(lamp);
    }
  }

  // Warm light from Chinese defensive line
  const fill = new THREE.PointLight(0xffc98a, 42, 60, 2);
  fill.position.set(32, 13, 0);
  ctx.root.add(fill);

  // Destructible sandbag clusters
  addSandbagClusterTo(ctx, 19.5, -2.7, 0.08);
  addSandbagClusterTo(ctx, 27.0, 2.1, -0.06);
  addSandbagClusterTo(ctx, 34.5, -2.5, 0.04);
  addSandbagClusterTo(ctx, 12.5, 1.8, -0.10);
  addSandbagClusterTo(ctx, 28.0, -13.1, 0.05);
  addSandbagClusterTo(ctx, 18.0, -13.1, -0.05);
  // Extra battlement cover on Wanping upper wall
  addSandbagClusterTo(ctx, 70.6, -4.8, 0.02, WANPING_TOP);
  addSandbagClusterTo(ctx, 70.6, 6.8, -0.02, WANPING_TOP);

  // Czech hedgehogs along Lugouqiao flanks
  addCzechHedgehog(ctx, 14.0, -3.2, 0.95, 0.4);
  addCzechHedgehog(ctx, -14.0, 3.2, 0.95, -0.3);

  // Explosive ammunition barrels
  addExplosiveBarrelTo(ctx, -24, 2.1);
  addExplosiveBarrelTo(ctx, -8, -2.1);
  addExplosiveBarrelTo(ctx, 6, 1.9);
  addExplosiveBarrelTo(ctx, -16, -12.8);

  // Supply crate & fixed Type 24 Maxim trench machine gun emplacement
  addSupplyAndMG(ctx, 32, 3.2, 24.5, -2.0);
  // Wanping Gatehouse & Ramp
  const W = 74;
  box(19, 1.2, 32, wallMat, 66.5, 6.0, 0, ctx.root, { cast: true, receive: true });
  ctx.floorZones.push({ minX: 57, maxX: 76, minZ: -16.0, maxZ: 16.0, y: DECK_TOP });

  // Main fortress walls & gatehouse colliders
  ctx.worldColliders.push(
    box(5.5, 11, 26, wallMat, W, 5.5, -18, ctx.root, { cast: true, receive: true }),
    box(5.5, 11, 26, wallMat, W, 5.5, 18, ctx.root, { cast: true, receive: true }),
    box(5.5, 7, 3, wallMat, W, 3.5, -6.4, ctx.root, { cast: true }),
    box(5.5, 7, 3, wallMat, W, 3.5, 6.4, ctx.root, { cast: true }),
    box(5.5, 4, 12, wallMat, W, 9.0, 0, ctx.root, { cast: true })
  );

  // Historical Wanping slogan plaque above gate
  const wpBannerMat = makeBannerMaterial('還我河山 · 寸土不讓', '29.º EJÉRCITO · WANPING', '#5b1f18', '#f5dca4');
  const wpBanner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.75, 5.4), wpBannerMat);
  wpBanner.position.set(71.15, 9.3, 0);
  ctx.root.add(wpBanner);

  // Imperial Stele Pavilion "盧溝曉月" at north plaza
  const stX = 63.2, stZ = -10.8;
  box(3.0, 0.35, 3.0, wallMat, stX, DECK_TOP + 0.17, stZ, ctx.root, { cast: true, receive: true });
  for (const [px, pz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 8), mat(0x7a231c, 0.8));
    col.position.set(stX + px, DECK_TOP + 2.0, stZ + pz);
    ctx.root.add(col);
  }
  const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.5, 4), mat(0x2d3940, 0.85));
  pavRoof.rotation.y = Math.PI / 4;
  pavRoof.position.set(stX, DECK_TOP + 4.45, stZ);
  ctx.root.add(pavRoof);
  const steleMat = makeBannerMaterial('盧溝曉月', 'ESTELA IMPERIAL · 1751', '#38342d', '#e8c87a');
  const stele = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.2, 1.1), steleMat);
  stele.position.set(stX, DECK_TOP + 1.45, stZ);
  ctx.root.add(stele);
  ctx.playerBoxes.push({ minX: stX - 1.55, maxX: stX + 1.55, minZ: stZ - 1.55, maxZ: stZ + 1.55, topY: DECK_TOP + 4.8 });

  // Battlement upper walkway (y = WANPING_TOP = 11.4) + crenellation cover
  box(7.2, 0.6, 32, wallMat, 72.5, WANPING_TOP - 0.3, 0, ctx.root, { cast: true, receive: true });
  ctx.floorZones.push({ minX: 68.8, maxX: 76.2, minZ: -15.5, maxZ: 15.5, y: WANPING_TOP });
  for (let z = -15; z <= 15; z += 2.6) {
    if (z > 1.8 && z < 4.7) continue; // Keep ramp entrance clear
    const merlon = box(0.9, 1.25, 1.35, wallMat, 69.2, WANPING_TOP + 0.62, z, ctx.root, { cast: true, receive: true });
    ctx.worldColliders.push(merlon);
  }

  // Walkable sloped stone stairs/ramp leading up from courtyard (x=57, y=6.6, z=3.2) to battlements (x=69, y=11.4, z=3.2)
  const steps = 12;
  for (let i = 0; i < steps; i++) {
    const sx = 57 + i * 1.0;
    const sy = DECK_TOP + ((i + 1) / steps) * (WANPING_TOP - DECK_TOP);
    box(1.1, sy, 2.6, wallMat, sx + 0.5, sy * 0.5, 3.3, ctx.root, { cast: true, receive: true });
    ctx.floorZones.push({ minX: sx - 0.05, maxX: sx + 1.05, minZ: 2.0, maxZ: 4.6, y: sy });
  }

  // Gate towers & silhouette buildings
  for (const z of [-30, 30]) {
    box(6.5, 9, 6.5, wallMat, W, 4.5, z, ctx.root, { cast: true });
    const r = new THREE.Mesh(new THREE.ConeGeometry(5.2, 3.2, 4), mat(0x2d3940, 0.9));
    r.rotation.y = Math.PI / 4; r.position.set(W, 10, z); ctx.root.add(r);
  }
  for (let i = 0; i < 12; i++) {
    const w = 5 + Math.random() * 5, h = 4 + Math.random() * 5;
    box(w, h, w, 0x474135, 88 + Math.random() * 34, h / 2, -28 + Math.random() * 56, ctx.root);
  }
  // Red lanterns + fire beacons on Wanping walls (swinging in night wind)
  for (const z of [-4.5, 4.5]) {
    const lPivot = new THREE.Group();
    lPivot.position.set(W - 3.2, 8.7, z);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.28, 0.16) }));
    l.position.y = -0.5;
    lPivot.add(l);
    ctx.root.add(lPivot);
    ctx.animProps.push({ type: 'lantern', mesh: lPivot, ph: z });
  }
  for (const [fx, fy, fz] of [[73, 12.2, -11], [73, 12.2, 11]]) {
    const fl = new THREE.PointLight(0xff6b28, 12, 26, 2);
    fl.position.set(fx, fy, fz);
    ctx.root.add(fl);
    ctx.fireLights.push({ light: fl, x: fx, y: fy, z: fz });
  }

  addBattlefieldPropsTo(ctx, {
    crates: [[46, -3.5, 0.25], [22, 3.6, -0.18]],
    braziers: [[56.2, -3.8], [56.2, 3.8]],
    stele: [55.2, -4.1]
  });

  S.theaterData.bridge = ctx;
  return ctx;
}

function buildStoryArenaBase(id, floorColorOrMat, borderColor, supPos, mgPos) {
  const ctx = makeTheaterCtx(id);
  box(260, 4, 200, borderColor, 0, 2.0, 0, ctx.root, { receive: true });
  box(126, 1.2, 29, floorColorOrMat, 0, 6.0, 0, ctx.root, { cast: true, receive: true });
  ctx.floorZones.push({ minX: -62, maxX: 62, minZ: -14.5, maxZ: 14.5, y: DECK_TOP });

  ctx.worldColliders.push(
    box(126, 1.3, 1.0, borderColor, 0, DECK_TOP + 0.65, -14.1, ctx.root, { cast: true, receive: true }),
    box(126, 1.3, 1.0, borderColor, 0, DECK_TOP + 0.65, 14.1, ctx.root, { cast: true, receive: true })
  );

  const fill = new THREE.PointLight(0xffcf94, 34, 65, 2);
  fill.position.set(38, 15, 0);
  ctx.root.add(fill);

  for (const [sx, sz, rot] of [[22, -4.5, 0.06], [28, 4.5, -0.05], [6, -5.5, 0.04], [4, 5.5, -0.04], [-10, -4.5, 0.08], [-12, 4.2, -0.07]]) {
    addSandbagClusterTo(ctx, sx, sz, rot);
  }
  for (const [bx, bz] of [[-20, 0], [-6, -2.5], [10, 2.2], [-30, -3.8]]) {
    addExplosiveBarrelTo(ctx, bx, bz);
  }
  addSupplyAndMG(ctx, supPos[0], supPos[1], mgPos[0], mgPos[1]);
  S.theaterData[id] = ctx;
  return ctx;
}

function buildPingxingguanTheater() {
  const ctx = buildStoryArenaBase('pingxingguan', S.pbr.mudTimberMat, 0x5c4c36, [44, 6.2], [35, -4.2]);
  const loess = mat(0x7c6748, 0.96);
  const darkRock = mat(0x524532, 0.98);
  const brick = S.pbr.brickMat;

  // Stepped Shanxi loess gorge walls flanking both sides
  for (let x = -56; x <= 56; x += 14) {
    for (const zSign of [-1, 1]) {
      const h1 = 6 + ((Math.abs(x) * 3) % 5);
      const h2 = h1 + 5 + (Math.abs(x) % 4);
      box(15, h1, 8, loess, x, DECK_TOP + h1 * 0.5 - 1, zSign * 18.5, ctx.root, { cast: true, receive: true });
      box(14, h2, 9, darkRock, x + 1, DECK_TOP + h2 * 0.5 - 1, zSign * 24.5, ctx.root, { cast: true, receive: true });
    }
  }

  // Inner Great Wall curtain & watchtower (敌楼) along north ridge (z = -17)
  box(124, 5.2, 2.2, brick, 0, DECK_TOP + 2.6, -15.8, ctx.root, { cast: true, receive: true });
  for (let mx = -54; mx <= 54; mx += 4) {
    box(1.8, 1.1, 0.9, brick, mx, DECK_TOP + 5.75, -14.9, ctx.root, { cast: true });
  }
  // Watchtower at x = 8, z = -17
  box(8.4, 9.5, 6.4, brick, 8, DECK_TOP + 4.75, -17.0, ctx.root, { cast: true, receive: true });
  box(9.2, 0.9, 7.2, 0x383a3e, 8, DECK_TOP + 9.8, -17.0, ctx.root, { cast: true });
  const gwBannerMat = makeBannerMaterial('平型關大捷', '115.ª DIV. · SHANXI 1937', '#581f18', '#ffd87a');
  const gwBanner = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.5, 0.16), gwBannerMat);
  gwBanner.position.set(8, DECK_TOP + 6.5, -13.7);
  ctx.root.add(gwBanner);

  // Mountain pines on gorge terraces
  const trunk = mat(0x3a2c1f, 1), leaf = mat(0x233824, 1);
  for (const [px, pz, s] of [[-42, -20, 1.1], [-18, 20, 1.3], [22, -20, 1.0], [36, 21, 1.25], [-46, 19, 1.15]]) {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 4.5 * s, 6), trunk);
    tr.position.set(px, DECK_TOP + 6.5, pz);
    const cr = new THREE.Mesh(new THREE.ConeGeometry(2.2 * s, 4.2 * s, 7), leaf);
    cr.position.set(px, DECK_TOP + 9.2, pz);
    ctx.root.add(tr, cr);
  }

  // Rocky ambush boulders & timber barricades along the pass
  addCoverWall(ctx, 18, 3.8, 2.6, 1.6, 3.2, darkRock);
  addCoverWall(ctx, 14, -4.6, 2.4, 1.5, 3.0, loess);
  addCoverWall(ctx, -4, 1.2, 2.8, 1.7, 3.4, darkRock);
  addCoverWall(ctx, -22, 6.2, 2.5, 1.5, 2.8, loess);

  for (const [fx, fz] of [[-12, -13], [26, 11]]) {
    const fl = new THREE.PointLight(0xff7733, 16, 28, 2);
    fl.position.set(fx, DECK_TOP + 3.2, fz);
    ctx.root.add(fl);
    ctx.fireLights.push({ light: fl, x: fx, y: DECK_TOP + 3.2, z: fz });
  }
  addBattlefieldPropsTo(ctx, {
    crates: [[44, 10.5, 0.4], [10, -10.5, -0.3]],
    braziers: [[36, -9.5], [-10, 9.8]]
  });
  return ctx;
}

function buildShanghaiTheater() {
  const ctx = buildStoryArenaBase('shanghai', S.pbr.cobbleMat, 0x3b3230, [46, 6.5], [36, -4.5]);
  const brick = S.pbr.brickMat;
  const concrete = S.pbr.concreteMat;

  // Suzhou Creek north water strip
  const water = new THREE.Mesh(new THREE.PlaneGeometry(160, 32), new THREE.MeshStandardMaterial({ color: 0x162228, roughness: 0.3, metalness: 0.6 }));
  water.rotation.x = -Math.PI / 2; water.position.set(0, 4.2, -32); ctx.root.add(water);

  // Ruined Art-Deco brick facades lining boulevard + HDR burning windows
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.62, 0.20) });
  for (let x = -48; x <= 44; x += 18) {
    for (const z of [-18.5, 18.5]) {
      const h = 8 + (Math.abs(x) % 5);
      box(14, h, 7, brick, x, DECK_TOP + h * 0.5 - 0.5, z, ctx.root, { cast: true, receive: true });
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, 0.2), glowMat);
      win.position.set(x + 2, DECK_TOP + 4.2, z + (z < 0 ? 3.55 : -3.55));
      ctx.root.add(win);
    }
  }

  // Detailed Art-Deco Sihang Warehouse fortress at east end (x = 64)
  box(12, 19, 32, concrete, 64, DECK_TOP + 9.0, 0, ctx.root, { cast: true, receive: true });
  // Vertical pilasters & stepped cornice
  for (let pz = -13.5; pz <= 13.5; pz += 4.5) {
    box(0.8, 19.6, 0.9, brick, 57.7, DECK_TOP + 9.2, pz, ctx.root, { cast: true });
  }
  box(12.6, 1.2, 33, 0x393836, 64, DECK_TOP + 18.8, 0, ctx.root);
  box(10.0, 1.4, 24, 0x393836, 64, DECK_TOP + 20.0, 0, ctx.root);
  // Shell craters / scorch scars on warehouse facade
  for (const [sy, sz] of [[DECK_TOP + 6.8, -5.2], [DECK_TOP + 12.0, 4.5], [DECK_TOP + 8.5, 10.2]]) {
    box(0.3, 1.6, 1.8, 0x221f1c, 57.8, sy, sz, ctx.root);
  }
  // Sandbagged lower ground-floor windows & upper glowing slits
  for (const wz of [-8, -2.5, 2.5, 8]) {
    box(0.6, 1.4, 2.8, S.pbr.sandMat, 57.7, DECK_TOP + 1.1, wz, ctx.root);
  }
  for (const wy of [DECK_TOP + 5.5, DECK_TOP + 10.5, DECK_TOP + 15.0]) {
    for (const wz of [-8, -2.5, 2.5, 8]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.5, 2.5), glowMat);
      w.position.set(57.75, wy, wz);
      ctx.root.add(w);
    }
  }
  // Historical mural "抗戰到底" + roof flag
  const shMuralMat = makeBannerMaterial('抗戰到底', '800 HÉROES · ALMACÉN SIHANG', '#4f1d16', '#f2dca0');
  const shMural = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.2, 8.2), shMuralMat);
  shMural.position.set(57.6, DECK_TOP + 3.6, 0);
  ctx.root.add(shMural);
  const shPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6.2, 8), mat(0xd8d0c0, 0.4, 0.6));
  shPole.position.set(60, DECK_TOP + 23.2, 0);
  const shFlag = makeWavingFlagMesh(makeROCFlagMaterial());
  shFlag.position.set(60, DECK_TOP + 25.4, 1.15);
  ctx.root.add(shPole, shFlag);

  // Burned 1937 Shanghai streetcar / tram wreck as central cover at (16, 0)
  const tramX = 16, tramZ = 0.5;
  const tramG = new THREE.Group();
  tramG.position.set(tramX, DECK_TOP, tramZ);
  box(6.4, 0.45, 2.2, 0x26282b, 0, 0.55, 0, tramG, { cast: true, metal: 0.7, rough: 0.55 });
  box(6.2, 1.25, 2.1, 0x3b2b25, 0, 1.4, 0, tramG, { cast: true, receive: true });
  // Roof + window pillars
  box(6.5, 0.28, 2.3, 0x2d2926, 0, 2.55, 0, tramG, { cast: true });
  for (let wx = -2.6; wx <= 2.6; wx += 1.3) {
    box(0.22, 0.9, 2.1, 0x2a2320, wx, 2.1, 0, tramG);
  }
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.18, 10);
  for (const wx of [-2.1, 2.1]) {
    for (const wz of [-1.02, 1.02]) {
      const wh = new THREE.Mesh(wheelGeo, mat(0x1f2225, 0.5, 0.8));
      wh.rotation.x = Math.PI / 2;
      wh.position.set(wx, 0.34, wz);
      tramG.add(wh);
    }
  }
  ctx.root.add(tramG);
  ctx.worldColliders.push(tramG);
  ctx.playerBoxes.push({ minX: tramX - 3.3, maxX: tramX + 3.3, minZ: tramZ - 1.25, maxZ: tramZ + 1.25, topY: DECK_TOP + 2.75 });

  // Wrought-iron streetlamps & Czech hedgehogs
  for (const [lx, lz] of [[-28, -11.5], [4, -11.5], [32, 11.5]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 4.4, 6), mat(0x232629, 0.5, 0.7));
    post.position.set(lx, DECK_TOP + 2.2, lz);
    ctx.root.add(post);
  }
  addCzechHedgehog(ctx, 2, 7.2, 0.9, 0.25);
  addCzechHedgehog(ctx, -16, -6.5, 0.9, -0.3);

  addCoverWall(ctx, -2, 6.2, 3.2, 1.6, 1.8, brick);
  addCoverWall(ctx, -18, -6.0, 3.2, 1.6, 1.8, brick);

  for (const [fx, fz] of [[-12, -9], [16, 9], [52, -7]]) {
    const fl = new THREE.PointLight(0xff6b28, 16, 28, 2);
    fl.position.set(fx, DECK_TOP + 2.5, fz);
    ctx.root.add(fl);
    ctx.fireLights.push({ light: fl, x: fx, y: DECK_TOP + 2.5, z: fz });
  }
  addBattlefieldPropsTo(ctx, {
    crates: [[40, 10.2, -0.2], [24, -10.5, 0.45]],
    braziers: [[50, -9.8], [32, 9.6]]
  });
  return ctx;
}

function buildTaierzhuangTheater() {
  const ctx = buildStoryArenaBase('taierzhuang', S.pbr.cobbleMat, 0x5c4f3d, [46, 6.0], [36, -4.5]);
  const brick = S.pbr.brickMat;
  const wallMat = S.pbr.wallMat;

  // Grand Canal water strip on south edge + stone parapet overlooking canal
  const canal = new THREE.Mesh(new THREE.PlaneGeometry(160, 28), new THREE.MeshStandardMaterial({ color: 0x223842, roughness: 0.3, metalness: 0.55 }));
  canal.rotation.x = -Math.PI / 2; canal.position.set(0, 4.2, 30); ctx.root.add(canal);
  for (let px = -52; px <= 52; px += 8) {
    box(0.85, 1.75, 0.85, wallMat, px, DECK_TOP + 0.88, 13.8, ctx.root, { cast: true });
  }

  // Shandong grey-brick courtyard houses with pitched curved eaves (飞檐)
  const roofMat = mat(0x2e3236, 0.85);
  for (let x = -46; x <= 46; x += 22) {
    for (const z of [-18, 18]) {
      box(15, 7.2, 6, brick, x, DECK_TOP + 3.4, z, ctx.root, { cast: true, receive: true });
      const roof = box(16.6, 0.65, 7.6, roofMat, x, DECK_TOP + 7.3, z, ctx.root);
      roof.rotation.x = z < 0 ? 0.14 : -0.14;
      box(15.2, 0.55, 1.6, roofMat, x, DECK_TOP + 7.85, z, ctx.root);
    }
  }

  // Semiruined stone courtyard archways / gates
  for (const [gx, gz] of [[14, -5.5], [14, 5.5], [-22, -6.5], [-22, 6.5]]) {
    addCoverWall(ctx, gx, gz, 1.6, 2.3, 4.4, brick);
    box(1.9, 0.55, 4.8, wallMat, gx, DECK_TOP + 2.55, gz, ctx.root, { cast: true });
  }
  addCoverWall(ctx, -4, 0, 2.0, 1.8, 5.2, wallMat);

  // Overturned wooden cart wreck at (-11, 2.4)
  const cartG = new THREE.Group();
  cartG.position.set(-11, DECK_TOP, 2.4);
  cartG.rotation.set(0.18, 0.4, 0.25);
  box(2.4, 0.22, 1.5, 0x5c4228, 0, 0.55, 0, cartG, { cast: true });
  box(2.4, 0.55, 0.14, 0x4f3822, 0, 0.9, -0.68, cartG);
  box(2.4, 0.55, 0.14, 0x4f3822, 0, 0.9, 0.68, cartG);
  for (const wz of [-0.82, 0.82]) {
    const wh = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 6, 12), mat(0x46321f, 0.9));
    wh.position.set(0, 0.45, wz);
    cartG.add(wh);
  }
  ctx.root.add(cartG);
  ctx.playerBoxes.push({ minX: -12.3, maxX: -9.7, minZ: 1.2, maxZ: 3.6, topY: DECK_TOP + 1.25 });

  const tzBannerMat = makeBannerMaterial('台兒莊大捷', '5.ª ZONA DE GUERRA · 1938', '#4f2018', '#f5dfa8');
  const tzBanner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 4.8), tzBannerMat);
  tzBanner.position.set(13.1, DECK_TOP + 2.8, -5.5);
  ctx.root.add(tzBanner);

  const lanternGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 0.78, 0.28) });
  for (const [fx, fz] of [[-14, -12], [18, 12]]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), lanternGlow);
    l.position.set(fx, DECK_TOP + 3.4, fz);
    ctx.root.add(l);
    const fl = new THREE.PointLight(0xff9244, 14, 28, 2);
    fl.position.set(fx, DECK_TOP + 3.2, fz);
    ctx.root.add(fl);
    ctx.fireLights.push({ light: fl, x: fx, y: DECK_TOP + 3.2, z: fz });
  }
  return ctx;
}

function buildShanxiRailTheater() {
  const ctx = buildStoryArenaBase('shanxi_rail', S.pbr.mudTimberMat, 0x474139, [45, 6.2], [36, -4.5]);
  const brick = S.pbr.brickMat;
  const steelMat = mat(0x5a6066, 0.45, 0.78);
  const sleeperMat = mat(0x473322, 0.95);

  // Central Zhengtai railway embankment + ties + steel rails (x: -60..60, z = 0)
  box(122, 0.25, 4.4, 0x3c3731, 0, DECK_TOP + 0.06, 0, ctx.root, { receive: true });
  for (let x = -56; x <= 56; x += 2.2) {
    box(0.45, 0.14, 3.6, sleeperMat, x, DECK_TOP + 0.18, 0, ctx.root);
  }
  box(120, 0.15, 0.14, steelMat, 0, DECK_TOP + 0.28, -0.95, ctx.root);
  box(120, 0.15, 0.14, steelMat, 0, DECK_TOP + 0.28, 0.95, ctx.root);

  // Cylindrical Japanese 3-tier brick blockhouse (炮楼) overlooking north flank (-20, -17)
  const bhX = -20, bhZ = -17;
  const cylA = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.2, 4.2, 14), brick);
  cylA.position.set(bhX, DECK_TOP + 2.1, bhZ); cylA.castShadow = true; cylA.receiveShadow = true;
  const cylB = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.6, 3.8, 14), brick);
  cylB.position.set(bhX, DECK_TOP + 6.1, bhZ); cylB.castShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.8, 14), mat(0x2f3338, 0.85));
  roof.position.set(bhX, DECK_TOP + 8.9, bhZ);
  ctx.root.add(cylA, cylB, roof);
  const slitMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.78, 0.28) });
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 3) {
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.32, 0.25), slitMat);
    slit.position.set(bhX + Math.sin(a) * 3.55, DECK_TOP + 6.3, bhZ + Math.cos(a) * 3.55);
    slit.rotation.y = a;
    ctx.root.add(slit);
  }
  // Searchlight beam cone from top tier
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 12, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffe4a8, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
  );
  beam.position.set(bhX + 4.5, DECK_TOP + 4.5, bhZ + 5.0);
  beam.rotation.set(0.55, 0.2, -0.75);
  ctx.root.add(beam);

  // Telegraph poles & overhead wire line along z = -11
  const wireMat = mat(0x2a2c30, 0.5, 0.6);
  for (let px = -45; px <= 45; px += 22) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.2, 6), sleeperMat);
    pole.position.set(px, DECK_TOP + 3.1, -11.2);
    box(0.14, 0.14, 1.2, sleeperMat, px, DECK_TOP + 5.7, -11.2, ctx.root);
    ctx.root.add(pole);
  }
  box(92, 0.04, 0.04, wireMat, 0, DECK_TOP + 5.75, -10.7, ctx.root);
  box(92, 0.04, 0.04, wireMat, 0, DECK_TOP + 5.75, -11.7, ctx.root);

  // Armored coal/freight wagons along flanks as sturdy tactical cover
  for (const [wx, wz] of [[15, 4.8], [-12, 6.5]]) {
    const wag = box(6.8, 1.95, 2.5, 0x2f3438, wx, DECK_TOP + 1.25, wz, ctx.root, { cast: true, receive: true, metal: 0.65, rough: 0.5 });
    box(7.0, 0.22, 2.7, 0x222528, wx, DECK_TOP + 0.25, wz, ctx.root);
    ctx.worldColliders.push(wag);
    ctx.playerBoxes.push({ minX: wx - 3.5, maxX: wx + 3.5, minZ: wz - 1.35, maxZ: wz + 1.35, topY: DECK_TOP + 2.3 });
  }
  addBarbedWireCoil(ctx, 2, -6.2, 3.8, 0.2);

  for (const [fx, fz] of [[-18, -12], [8, 9]]) {
    const fl = new THREE.PointLight(0xff8438, 16, 30, 2);
    fl.position.set(fx, DECK_TOP + 3.5, fz);
    ctx.root.add(fl);
    ctx.fireLights.push({ light: fl, x: fx, y: DECK_TOP + 3.5, z: fz });
  }
  addBattlefieldPropsTo(ctx, {
    crates: [[42, -9.2, 0.3], [-16, 10.2, -0.35]],
    braziers: [[34, 9.5], [-6, -9.5]]
  });
  return ctx;
}

function buildChangshaTheater() {
  const ctx = buildStoryArenaBase('changsha', S.pbr.mudTimberMat, 0x33291e, [42, 6.5], [32, -4.0]);
  const timber = S.pbr.mudTimberMat;

  // Zig-zag earth & timber trench walls
  addCoverWall(ctx, 20, -4.5, 1.4, 1.4, 5.6, 0x4f402e);
  addCoverWall(ctx, 16, 5.2, 1.4, 1.4, 5.2, 0x4f402e);
  addCoverWall(ctx, 0, -5.8, 1.5, 1.4, 5.2, 0x4f402e);
  addCoverWall(ctx, -2, 5.5, 1.5, 1.4, 5.2, 0x4f402e);
  addCoverWall(ctx, -18, 0.2, 1.6, 1.4, 6.0, 0x4f402e);

  // Wooden duckboard walkways & glossy rain puddles
  for (let dx = -36; dx <= 42; dx += 4.5) {
    box(3.8, 0.09, 1.7, timber, dx, DECK_TOP + 0.04, (dx % 9 === 0) ? -2.2 : 2.2, ctx.root, { receive: true });
  }
  const puddleMat = new THREE.MeshStandardMaterial({ color: 0x1a262c, roughness: 0.08, metalness: 0.82 });
  for (const [px, pz, r] of [[-28, 3.0, 2.2], [-6, -1.8, 2.6], [12, 0.4, 2.1], [28, -2.5, 1.9]]) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(r, 12), puddleMat);
    p.rotation.x = -Math.PI / 2;
    p.position.set(px, DECK_TOP + 0.015, pz);
    ctx.root.add(p);
  }

  // Barbed wire rolls & wooden watchtowers
  addBarbedWireCoil(ctx, 8, 9.2, 4.0, 0.15);
  addBarbedWireCoil(ctx, -12, -9.0, 4.0, -0.15);

  for (const [wx, wz] of [[-26, -17], [10, 17], [46, -17]]) {
    box(3.5, 10, 3.5, 0x4a3926, wx, DECK_TOP + 4.5, wz, ctx.root, { cast: true });
    box(5.0, 0.6, 5.0, 0x362a1d, wx, DECK_TOP + 9.6, wz, ctx.root);
  }
  const lanternGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.85, 0.35) });
  for (const [lx, lz] of [[30, -8], [4, 8], [-20, -8]]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), lanternGlow);
    l.position.set(lx, DECK_TOP + 2.6, lz);
    ctx.root.add(l);
    const pl = new THREE.PointLight(0xffaa55, 16, 26, 2);
    pl.position.set(lx, DECK_TOP + 2.5, lz);
    ctx.root.add(pl);
    ctx.fireLights.push({ light: pl, x: lx, y: DECK_TOP + 2.5, z: lz });
  }
  return ctx;
}

function buildVictory1945Theater() {
  const ctx = buildStoryArenaBase('victory1945', S.pbr.cobbleMat, 0x4b443b, [48, 6.0], [38, -4.5]);
  const concrete = S.pbr.concreteMat;

  // Faceted mountain cliffs flanking the Western Hunan pass
  for (let x = -54; x <= 54; x += 18) {
    for (const z of [-22, 22]) {
      const h = 11 + (Math.abs(x) % 7);
      box(20, h, 14, 0x4b4438, x, DECK_TOP + h * 0.5 - 1, z, ctx.root, { cast: true, receive: true });
    }
  }

  // Concrete Japanese forward casemates with glowing embrasures + anti-tank dragon's teeth
  addCoverWall(ctx, 18, -5.5, 2.6, 2.0, 4.6, concrete);
  addCoverWall(ctx, 18, 5.5, 2.6, 2.0, 4.6, concrete);
  addCoverWall(ctx, -4, 0, 3.0, 2.1, 5.6, concrete);
  const toothGeo = new THREE.ConeGeometry(0.55, 1.15, 4);
  for (const [dx, dz] of [[6, -9], [4, -6], [6, 9], [4, 6], [-14, -8], [-14, 8]]) {
    const dt = new THREE.Mesh(toothGeo, concrete);
    dt.rotation.y = Math.PI / 4;
    dt.position.set(dx, DECK_TOP + 0.57, dz);
    dt.castShadow = true;
    ctx.root.add(dt);
    ctx.playerBoxes.push({ minX: dx - 0.5, maxX: dx + 0.5, minZ: dz - 0.5, maxZ: dz + 0.5, topY: DECK_TOP + 1.1 });
  }

  // Victory Memorial Paifang (牌坊) at x = -42 framing the Flagpole Plaza
  const pfX = -42;
  const redColMat = mat(0x8c2019, 0.72);
  const goldBeamMat = mat(0xd8a83c, 0.5, 0.35);
  const roofDarkMat = mat(0x283238, 0.85);
  for (const pz of [-6.8, -2.6, 2.6, 6.8]) {
    const colH = Math.abs(pz) < 3.5 ? 7.6 : 6.0;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, colH, 10), redColMat);
    col.position.set(pfX, DECK_TOP + colH * 0.5, pz);
    col.castShadow = true;
    ctx.root.add(col);
    ctx.playerBoxes.push({ minX: pfX - 0.45, maxX: pfX + 0.45, minZ: pz - 0.45, maxZ: pz + 0.45, topY: DECK_TOP + colH });
  }
  box(0.75, 0.7, 14.8, goldBeamMat, pfX, DECK_TOP + 5.4, 0, ctx.root);
  box(0.85, 0.8, 6.4, goldBeamMat, pfX, DECK_TOP + 7.2, 0, ctx.root);
  box(1.6, 0.65, 7.6, roofDarkMat, pfX, DECK_TOP + 8.0, 0, ctx.root);
  box(1.4, 0.55, 5.2, roofDarkMat, pfX, DECK_TOP + 6.2, -4.8, ctx.root);
  ctx.root.add((() => { const b = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 5.2), roofDarkMat); b.position.set(pfX, DECK_TOP + 6.2, 4.8); return b; })());
  const pfPlaqueMat = makeBannerMaterial('抗戰勝利', 'PAZ Y LIBERACIÓN · 1945', '#6e1914', '#ffd873');
  const pfPlaque = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.35, 4.4), pfPlaqueMat);
  pfPlaque.position.set(pfX + 0.35, DECK_TOP + 6.45, 0);
  ctx.root.add(pfPlaque);

  // Victory Flagpole Plaza at (-38, 0) with GPU waving ROC national flag
  box(2.8, 0.7, 2.8, concrete, -38, DECK_TOP + 0.35, 0, ctx.root, { cast: true, receive: true });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 10.8, 8), mat(0xe0d8c8, 0.35, 0.65));
  pole.position.set(-38, DECK_TOP + 5.7, 0);
  ctx.root.add(pole);
  const flag = makeWavingFlagMesh(makeROCFlagMaterial());
  flag.position.set(-38, DECK_TOP + 2.0, 1.15);
  ctx.root.add(flag);
  ctx.flagMesh = flag;

  addBattlefieldPropsTo(ctx, {
    crates: [[44, 10.2, 0.25], [26, -10.5, -0.3]],
    braziers: [[36, -9.6], [12, 9.8]]
  });
  const goldFill = new THREE.PointLight(0xffb45c, 28, 52, 2);
  goldFill.position.set(-38, DECK_TOP + 10.5, 0);
  ctx.root.add(goldFill);
  return ctx;
}

const THEATER_BUILDERS = {
  bridge: buildBridgeTheater,
  pingxingguan: buildPingxingguanTheater,
  shanghai: buildShanghaiTheater,
  taierzhuang: buildTaierzhuangTheater,
  shanxi_rail: buildShanxiRailTheater,
  changsha: buildChangshaTheater,
  victory1945: buildVictory1945Theater
};

export function activateTheater(theaterId) {
  const id = THEATER_BUILDERS[theaterId] ? theaterId : 'bridge';
  if (!S.theaterData[id]) S.theaterData[id] = THEATER_BUILDERS[id]();

  for (const [k, td] of Object.entries(S.theaterData)) {
    if (td && td.root) td.root.visible = (k === id);
  }
  const active = S.theaterData[id];
  S.currentTheater = id;
  S.worldColliders = active.worldColliders;
  S.floorZones = active.floorZones;
  S.sandbagClusters = active.sandbagClusters;
  S.explosiveBarrels = active.explosiveBarrels;
  S.lanterns = active.lanterns;
  S.shootableLanterns = active.shootableLanterns;
  S.wanpingFireLights = active.fireLights;
  S.animProps = active.animProps || [];
  S.supplyCrate = active.supplyCrate;
  S.supplyCratePos = { ...active.supplyPos };
  S.mgEmplacement = active.mgEmplacement;
  S.mgHead = active.mgHead;
  S.mgFlash = active.mgFlash;
  S.mgPos = { ...active.mgPos };
  S.storyFlagMesh = active.flagMesh || null;
  S.storyFlagRaised = false;
  if (S.storyFlagMesh) S.storyFlagMesh.position.y = DECK_TOP + 2.0;

  S.playerBoxes = active.playerBoxes.slice();
  for (const d of S.defenders) {
    if (d.col && d.s.visible !== false) S.playerBoxes.push(d.col);
  }
  resetWorldProps();
}

export function initWorld() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Campo de batalla 3D de MarcoPolo1937');
  (document.getElementById('gameStage') || document.body).appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d1424);
  scene.fog = new THREE.FogExp2(0x0d1424, 0.0046);

  const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.1, 700);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  S.renderer = renderer;
  S.scene = scene;
  S.camera = camera;
  S.envMap = createBattlefieldEnvMap(renderer);
  if (S.envMap) scene.environment = S.envMap;
  S.pbr = createPBRTextures();
  S.postFX = createPostFX(renderer, scene, camera);

  S.ambientLight = new THREE.AmbientLight(0x5a6488, 2.0);
  S.hemiLight = new THREE.HemisphereLight(0x8fa6d8, 0x2b2a22, 1.1);
  scene.add(S.ambientLight, S.hemiLight);

  const moonLight = new THREE.DirectionalLight(0xc8d6ff, 2.1);
  moonLight.position.set(-80, 110, -60);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(512, 512);
  moonLight.shadow.camera.left = -90; moonLight.shadow.camera.right = 90;
  moonLight.shadow.camera.top = 36; moonLight.shadow.camera.bottom = -36;
  moonLight.shadow.camera.near = 10; moonLight.shadow.camera.far = 260;
  moonLight.shadow.bias = -0.0005;
  scene.add(moonLight);
  S.moonLight = moonLight;
  S.baseMoonInt = moonLight.intensity;

  const moonTex = makeMoonSurfaceTexture();
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(11, 24, 16),
    new THREE.MeshBasicMaterial({ map: moonTex, color: new THREE.Color(1.22, 1.28, 1.42) })
  );
  moon.position.set(-150, 130, -260);
  scene.add(moon);
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeRadialGlowTexture('rgba(205,222,255,0.62)', 'rgba(130,162,230,0.18)'),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  moonHalo.position.set(-148, 129, -256);
  moonHalo.scale.setScalar(56);
  scene.add(moonHalo);

  // Distant Beijing Western Hills silhouette ring on horizon
  const ridgeSegs = 64, ridgeR = 250;
  const ridgePos = [];
  for (let i = 0; i < ridgeSegs; i++) {
    const a0 = (i / ridgeSegs) * Math.PI * 2;
    const a1 = ((i + 1) / ridgeSegs) * Math.PI * 2;
    const h0 = 15 + Math.abs(Math.sin(a0 * 3.0 + 0.4) * 14 + Math.cos(a0 * 7.0) * 8);
    const h1 = 15 + Math.abs(Math.sin(a1 * 3.0 + 0.4) * 14 + Math.cos(a1 * 7.0) * 8);
    const x0 = Math.cos(a0) * ridgeR, z0 = Math.sin(a0) * ridgeR;
    const x1 = Math.cos(a1) * ridgeR, z1 = Math.sin(a1) * ridgeR;
    ridgePos.push(x0, -2, z0, x1, -2, z1, x0, h0, z0);
    ridgePos.push(x1, -2, z1, x1, h1, z1, x0, h0, z0);
  }
  const ridgeGeo = new THREE.BufferGeometry();
  ridgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ridgePos, 3));
  const ridgeMesh = new THREE.Mesh(
    ridgeGeo,
    new THREE.MeshBasicMaterial({ color: 0x0b101b, side: THREE.DoubleSide })
  );
  scene.add(ridgeMesh);

  // Stars
  const n = 700, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 700;
    pos[i * 3 + 1] = 60 + Math.random() * 260;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 700;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xaebbd8, size: 1.1, sizeAttenuation: false, transparent: true, opacity: 0.75 })));

  // Shared GPU rain
  const rc = 900, rpos = new Float32Array(rc * 3);
  for (let i = 0; i < rc; i++) {
    rpos[i * 3] = (Math.random() - 0.5) * 140;
    rpos[i * 3 + 1] = Math.random() * 26;
    rpos[i * 3 + 2] = (Math.random() - 0.5) * 42;
  }
  const rgeo = new THREE.BufferGeometry();
  rgeo.setAttribute('position', new THREE.BufferAttribute(rpos, 3));
  const rmat = new THREE.PointsMaterial({ color: 0x9eb8dc, size: 0.14, transparent: true, opacity: 0.55, depthWrite: false });
  rmat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = S.rainTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.y = 6.0 + mod(position.y - uTime * 22.0, 26.0);
    `);
  };
  rmat.customProgramCacheKey = () => 'rain-v1';
  S.rainPoints = new THREE.Points(rgeo, rmat);
  S.rainPoints.frustumCulled = false;
  S.rainPoints.visible = false;
  scene.add(S.rainPoints);

  // Shared flare
  S.flareObj = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 8, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.45, 1.05) })
  );
  S.flareObj.visible = false;
  scene.add(S.flareObj);
  S.flareLight = new THREE.PointLight(0xffe7b3, 0, 62, 1.8);
  scene.add(S.flareLight);

  buildSkyDome();
  buildSkyTheatre(scene);
  activateTheater('bridge');
  initPools();

  S.player.pos.set(34, DECK_TOP + 1.7, 0);
  camera.position.copy(S.player.pos);
}

function buildSkyTheatre(scene) {
  const grp = new THREE.Group();
  const beams = [];
  const beamGeo = new THREE.ConeGeometry(9.0, 130, 16, 1, true);
  beamGeo.translate(0, 65, 0);
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xb8d0ff) } },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        float fresnel = pow(abs(dot(normalize(vNormalV), normalize(vViewPos))), 2.2);
        float vFade = smoothstep(1.0, 0.08, vUv.y) * smoothstep(0.0, 0.09, vUv.y);
        float alpha = fresnel * vFade * 0.18;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  for (const [bx, bz, ph] of [[-95, -55, 0.2], [75, -72, 1.9], [-18, 88, 3.6]]) {
    const pivot = new THREE.Group();
    pivot.position.set(bx, 1, bz);
    const cone = new THREE.Mesh(beamGeo, beamMat);
    pivot.add(cone);
    grp.add(pivot);
    beams.push({ pivot, ph });
  }

  // Escuadrilla de bombarderos lejanos
  const planeMat = new THREE.MeshBasicMaterial({ color: 0x0b0e14 });
  const planes = [];
  const flight = new THREE.Group();
  for (const [ox, oy, oz] of [[0, 0, 0], [-9, 1.2, -7], [-9, -0.8, 7]]) {
    const p = new THREE.Group();
    const fuse = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 0.65), planeMat);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 6.2), planeMat);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 1.8), planeMat);
    tail.position.set(-1.8, 0.35, 0);
    p.add(fuse, wing, tail);
    p.position.set(ox, oy, oz);
    flight.add(p);
    planes.push(p);
  }
  flight.position.set(-140, 56, -48);
  grp.add(flight);

  // Flak antiaéreo en el cielo
  const flakGeo = new THREE.SphereGeometry(2.6, 7, 5);
  const flakMeshes = [];
  for (let i = 0; i < 4; i++) {
    const fm = new THREE.Mesh(
      flakGeo,
      new THREE.MeshBasicMaterial({ color: 0xffa64a, transparent: true, opacity: 0, depthWrite: false })
    );
    fm.visible = false;
    grp.add(fm);
    flakMeshes.push({ mesh: fm, life: 0, cd: 1.5 + i * 1.4 });
  }

  // Brasas / cenizas flotantes
  const ec = 130, epos = new Float32Array(ec * 3);
  for (let i = 0; i < ec; i++) {
    epos[i * 3] = (Math.random() - 0.5) * 130;
    epos[i * 3 + 1] = 2 + Math.random() * 18;
    epos[i * 3 + 2] = (Math.random() - 0.5) * 42;
  }
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute('position', new THREE.BufferAttribute(epos, 3));
  const embers = new THREE.Points(eGeo, new THREE.PointsMaterial({
    color: 0xff8a3c, size: 0.18, transparent: true, opacity: 0.65,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  grp.add(embers);

  // Bruma baja sobre río / ruinas
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0x8ea0b8, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide
  });
  const mistGeo = new THREE.PlaneGeometry(140, 28);
  mistGeo.rotateX(-Math.PI / 2);
  const mists = [];
  for (const [mx, my, mz] of [[-12, 2.2, -14], [14, 2.6, 15]]) {
    const mm = new THREE.Mesh(mistGeo, mistMat);
    mm.position.set(mx, my, mz);
    grp.add(mm);
    mists.push({ mesh: mm, baseX: mx });
  }

  scene.add(grp);
  S.skyTheatre = { grp, beams, flight, flakMeshes, embers, mists };
}

export function getFloorY(px, pz) {
  const r = 0.34;
  let floorY = DECK_TOP;
  for (const z of S.floorZones) {
    if (px >= z.minX && px <= z.maxX && pz >= z.minZ && pz <= z.maxZ) {
      if (S.player.feetY >= z.y - 0.65 && z.y > floorY) floorY = z.y;
    }
  }
  for (const b of S.playerBoxes) {
    if (b.broken) continue;
    const top = b.topY !== undefined ? b.topY : Infinity;
    if (top < Infinity && S.player.feetY >= top - 0.25 && px + r > b.minX && px - r < b.maxX && pz + r > b.minZ && pz - r < b.maxZ) {
      if (top > floorY) floorY = top;
    }
  }
  return floorY;
}

function insideWalkableDeck(px, pz) {
  if (S.currentTheater === 'bridge') {
    if (px >= -58 && px <= 74.6 && pz >= -4.15 && pz <= 4.15) return true;
    if (px >= 44.8 && px <= 54.2 && pz >= -11.6 && pz <= -4.0) return true;
    if (px >= -56 && px <= 59 && pz >= -15.0 && pz <= -11.1) return true;
    if (px >= 57.5 && px <= 75.4 && pz >= -15.0 && pz <= 15.0) return true;
    return false;
  }
  return px >= -56 && px <= 54.5 && pz >= -13.0 && pz <= 13.0;
}

export function resolvePlayerCollision(nx, nz) {
  const r = 0.38;
  const blocked = (px, pz) => {
    if (!insideWalkableDeck(px, pz)) return true;
    // Wanping gate central wall solid masonry around z = [-8..-5] & [5..8] at ground level (passable above on battlements)
    if (S.currentTheater === 'bridge' && S.player.feetY < 10.6 && px > 70.8 && px < 77 && Math.abs(pz) > 4.6) return true;
    for (const b of S.playerBoxes) {
      if (b.broken) continue;
      const top = b.topY !== undefined ? b.topY : Infinity;
      if (S.player.feetY >= top - 0.22) continue;
      if (px + r > b.minX && px - r < b.maxX && pz + r > b.minZ && pz - r < b.maxZ) return true;
    }
    return false;
  };
  if (!blocked(nx, S.player.pos.z)) S.player.pos.x = nx;
  if (!blocked(S.player.pos.x, nz)) S.player.pos.z = nz;
}

export function updateWorld(dt, t) {
  S.waterTime.value = t;
  S.rainTime.value = t;
  for (const wf of S.wanpingFireLights) {
    wf.light.intensity = 10 + Math.sin(t * 9 + wf.x) * 3.5;
    if (S.gfxLevel !== 'low' && Math.random() < dt * 8) {
      spawnFireParticle(new THREE.Vector3(wf.x + (Math.random() - 0.5) * 1.4, wf.y, wf.z + (Math.random() - 0.5) * 1.4), 0xff7722, 2.0, 0.85);
    }
  }
  if (S.animProps && S.animProps.length) {
    for (const ap of S.animProps) {
      if (ap.type === 'lantern') {
        ap.mesh.rotation.z = Math.sin(t * 2.1 + ap.ph) * 0.14;
        ap.mesh.rotation.x = Math.cos(t * 1.6 + ap.ph) * 0.08;
      } else if (ap.type === 'brazier') {
        const sc = 0.92 + Math.sin(t * 9.5 + ap.ph) * 0.14;
        ap.mesh.scale.set(sc, 0.48 * sc, sc);
        if (S.gfxLevel !== 'low' && Math.random() < dt * 3.2) {
          spawnFireParticle(new THREE.Vector3(ap.x + (Math.random() - 0.5) * 0.25, DECK_TOP + 0.86, ap.z + (Math.random() - 0.5) * 0.25), 0xff8a2c, 1.9, 0.35);
        }
      }
    }
  }
  const st = S.skyTheatre;
  if (st && st.grp.visible) {
    for (const b of st.beams) {
      b.pivot.rotation.z = Math.sin(t * 0.28 + b.ph) * 0.42;
      b.pivot.rotation.x = Math.cos(t * 0.21 + b.ph) * 0.28;
    }
    st.flight.position.x += dt * 11.5;
    st.flight.rotation.x = Math.sin(t * 0.9) * 0.075;
    if (st.flight.position.x > 165) {
      st.flight.position.x = -165;
      st.flight.position.z = -58 + Math.random() * 36;
    }
    for (const fl of st.flakMeshes) {
      if (fl.life > 0) {
        fl.life -= dt;
        const frac = Math.max(0, fl.life / 0.55);
        fl.mesh.material.opacity = frac * 0.78;
        fl.mesh.scale.setScalar(1.0 + (1 - frac) * 1.6);
        if (fl.life <= 0) fl.mesh.visible = false;
      } else {
        fl.cd -= dt;
        if (fl.cd <= 0) {
          fl.cd = 2.2 + Math.random() * 3.6;
          fl.life = 0.55;
          fl.mesh.position.set(
            st.flight.position.x + (Math.random() - 0.5) * 32,
            st.flight.position.y + (Math.random() - 0.5) * 14,
            st.flight.position.z + (Math.random() - 0.5) * 24
          );
          fl.mesh.visible = true;
        }
      }
    }
    const eAttr = st.embers.geometry.attributes.position;
    for (let i = 0; i < eAttr.count; i++) {
      let y = eAttr.getY(i) + dt * (1.1 + (i % 5) * 0.22);
      let x = eAttr.getX(i) + Math.sin(t * 0.8 + i) * dt * 0.7;
      if (y > 22) y = 2.0;
      if (x > 65) x = -65; else if (x < -65) x = 65;
      eAttr.setXY(i, x, y);
    }
    eAttr.needsUpdate = true;
    for (let i = 0; i < st.mists.length; i++) {
      st.mists[i].mesh.position.x = st.mists[i].baseX + Math.sin(t * 0.18 + i * 2) * 10;
    }
  }
}

export function applyWorldModels() {
  const ASSETS = S.ASSETS;
  if (!S.worldLionsInitialized || S.appliedWorldAssets.lion !== ASSETS.lion) {
    S.lionGroups.forEach(l => {
      l.clear();
      const low = makeStoneLion();
      if (ASSETS.lion) {
        const lod = new THREE.LOD();
        lod.addLevel(fitModel(ASSETS.lion, 1.55, { bottom: true, rotY: Math.PI, noCastShadow: true }), 0);
        lod.addLevel(low, 15);
        l.add(lod);
      } else {
        l.add(low);
      }
    });
    S.appliedWorldAssets.lion = ASSETS.lion;
    S.worldLionsInitialized = true;
  }
  if (ASSETS.gate && S.appliedWorldAssets.gate !== ASSETS.gate) {
    const t = fitModel(ASSETS.gate, 23, { bottom: true, rotY: -Math.PI / 2, noCastShadow: true });
    t.position.set(77, DECK_TOP, 0);
    const parent = S.theaterData.bridge ? S.theaterData.bridge.root : S.scene;
    parent.add(t);
    S.worldGateModel = t;
    S.appliedWorldAssets.gate = ASSETS.gate;
  }
}
