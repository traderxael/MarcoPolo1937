import * as THREE from 'three';
import { DECK_TOP, DIFFS, ENEMY_ROLES, WAVES } from './config.js';
import { $, S, addScore, unlockMedal } from './state.js';
import { box, fitModel, makeLiving, mat } from './world.js';
import { attachToBone, createAnimController, hasRiggedAnimations } from './anim.js';
import { spawnRigidBody, triggerBoneRagdoll } from './physics.js';
import {
  noiseBurst, playBulletWhizz, playExplosion, playGrenadeThrowback, playHit, playMortarWhistle, playOfficerWhistle,
  playParryClang, tone
} from './audio.js';
import { spawnFireParticle, spawnPooledImpact, spawnPooledTracer } from './pools.js';
import { applyPlayerDamage, spawnArtilleryBlast } from './weapons.js';

const HELMET_GEO = new THREE.SphereGeometry(0.22, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
const HELMET_BRIM_GEO = new THREE.TorusGeometry(0.22, 0.02, 5, 12);
const HELMET_STAR_GEO = new THREE.OctahedronGeometry(0.032, 0);
const HELMET_MAT = mat(0x525742, 0.70, 0.32);
const LEATHER_MAT = mat(0x3a2618, 0.65, 0.14);
const CANVAS_IJA_MAT = mat(0x6c684b, 0.92);
const STEEL_IJA_MAT = mat(0x25282c, 0.42, 0.78);
const WOOD_IJA_MAT = mat(0x5d3b20, 0.82);

const PACK_GEO = new THREE.BoxGeometry(0.42, 0.44, 0.22);
const ROLL_GEO = new THREE.CylinderGeometry(0.085, 0.085, 0.50, 8);
const POUCH_GEO = new THREE.BoxGeometry(0.11, 0.13, 0.08);
const CANTEEN_GEO = new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8);
const STOCK_GEO = new THREE.BoxGeometry(0.06, 0.10, 0.68);
const BARREL_GEO = new THREE.CylinderGeometry(0.019, 0.022, 0.86, 6);
const BAYO_GEO = new THREE.ConeGeometry(0.028, 0.52, 4);

const EGREN_GEO = new THREE.SphereGeometry(0.11, 7, 6);
const EGREN_MAT = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.42, 0.22) });

function buildDroppedWeaponMesh(role) {
  const g = new THREE.Group();
  if (role === 'officer') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.98, 0.05), mat(0xdde6ee, 0.24, 0.9));
    blade.position.y = 0.22;
    const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.025, 8), mat(0xd4a64a, 0.35, 0.8));
    tsuba.position.y = -0.26;
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.25, 0.042), LEATHER_MAT);
    hilt.position.y = -0.39;
    g.add(blade, tsuba, hilt);
  } else {
    const stk = new THREE.Mesh(STOCK_GEO, WOOD_IJA_MAT);
    const bbl = new THREE.Mesh(BARREL_GEO, STEEL_IJA_MAT);
    bbl.rotation.x = Math.PI / 2;
    bbl.position.set(0, 0.035, 0.42);
    g.add(stk, bbl);
    if (role === 'charger') {
      const bay = new THREE.Mesh(BAYO_GEO, mat(0xd6dee4, 0.25, 0.88));
      bay.rotation.x = Math.PI / 2;
      bay.position.set(0, 0.03, 0.98);
      g.add(bay);
    }
  }
  return g;
}

export function spawnFlyingHelmet(pos) {
  if (!pos) return;
  const m = new THREE.Mesh(HELMET_GEO, HELMET_MAT);
  m.position.copy(pos);
  m.position.y += 0.15;
  spawnRigidBody(m, {
    vel: new THREE.Vector3((Math.random() - 0.5) * 4.8, 5.5 + Math.random() * 2.5, (Math.random() - 0.5) * 4.8),
    angVel: new THREE.Vector3(9 + Math.random() * 6, 7 + Math.random() * 5, 8 + Math.random() * 6),
    radius: 0.16,
    restitution: 0.42,
    life: 6.5,
    sharedGeo: true,
    sharedMat: true
  });
}

export function makeEnemy(role = 'rifleman', lane = 'main') {
  const spec = ENEMY_ROLES[role] || ENEMY_ROLES.rifleman;
  const diff = DIFFS[S.diffKey] || DIFFS.normal;
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';

  const torso = new THREE.Mesh(S.ENEMY_TORSO_GEO, S.HITBOX_MAT); torso.position.y = 0.72; g.add(torso);
  const head = new THREE.Mesh(S.ENEMY_HEAD_GEO, S.HITBOX_MAT); head.position.y = 1.56; g.add(head);
  const shadowProxy = new THREE.Mesh(S.SHADOW_PROXY_GEO, S.SHADOW_PROXY_MAT);
  shadowProxy.position.y = 0.82; shadowProxy.castShadow = true; g.add(shadowProxy);

  const eflash = new THREE.Mesh(S.ENEMY_FLASH_GEO, S.ENEMY_FLASH_MAT);
  eflash.rotation.x = Math.PI / 2;
  eflash.position.set(0.28, 1.16, 0.62);
  eflash.visible = false;
  g.add(eflash);

  const enemyAssetKey = (role === 'officer' && S.ASSETS.enemy_officer)
    ? 'enemy_officer'
    : ((role === 'sniper' && S.ASSETS.enemy_sniper) ? 'enemy_sniper' : 'enemy');
  const enemySrc = S.ASSETS[enemyAssetKey] || S.ASSETS.enemy;
  const enemyAnims = S.ASSET_ANIMS[enemyAssetKey] || S.ASSET_ANIMS.enemy;
  const enemyRigged = Boolean(enemySrc && hasRiggedAnimations(enemySrc, enemyAnims));

  // Articulación superior para modelos sin esqueleto; en riggeados las armas se acoplan a los huesos
  const upperRig = new THREE.Group();
  upperRig.position.y = enemyRigged ? 0.80 : 0.78;
  const gearRoot = new THREE.Group();
  gearRoot.position.y = enemyRigged ? -0.80 : -1.08;
  if (!enemyRigged) upperRig.scale.setScalar(0.74);
  upperRig.add(gearRoot);
  g.add(upperRig);

  let helmetMesh = null;
  let antennaMesh = null;
  let gunPivot = null;
  if (!enemyRigged) {
    if (role === 'officer') {
      const cap = new THREE.Group();
      cap.position.set(0, 2.27, 0.03);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.18, 0.14, 10), mat(0x5b5139, 0.85));
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.186, 0.186, 0.045, 10), mat(0x8c241c, 0.75));
      band.position.y = -0.04;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.14), mat(0x1f1a15, 0.48, 0.22));
      visor.position.set(0, -0.055, 0.16);
      const star = new THREE.Mesh(HELMET_STAR_GEO, mat(0xe8c87a, 0.35, 0.8));
      star.position.set(0, 0.02, 0.195);
      cap.add(crown, band, visor, star);
      gearRoot.add(cap);
      helmetMesh = cap;

      const sash = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.84, 0.46), mat(0x9a261e, 0.78));
      sash.position.set(0, 1.52, 0.02);
      sash.rotation.z = 0.52;
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.075, 0.42), LEATHER_MAT);
      belt.position.set(0, 1.08, 0);
      const hipScab = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.88, 0.065), STEEL_IJA_MAT);
      hipScab.position.set(-0.34, 0.92, -0.14);
      hipScab.rotation.set(0.65, 0, 0.14);
      gearRoot.add(sash, belt, hipScab);
    } else {
      const hGrp = new THREE.Group();
      hGrp.position.set(0, 2.21, 0.02);
      const dome = new THREE.Mesh(HELMET_GEO, HELMET_MAT);
      const brim = new THREE.Mesh(HELMET_BRIM_GEO, HELMET_MAT);
      brim.rotation.x = Math.PI / 2;
      brim.position.y = 0.02;
      const star = new THREE.Mesh(HELMET_STAR_GEO, mat(0xc7a352, 0.4, 0.7));
      star.position.set(0, 0.09, 0.21);
      hGrp.add(dome, brim, star);
      if (role === 'rifleman' || role === 'charger') {
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.04), CANVAS_IJA_MAT);
        flap.position.set(0, -0.06, -0.20);
        flap.rotation.x = 0.16;
        hGrp.add(flap);
      }
      gearRoot.add(hGrp);
      helmetMesh = hGrp;

      if (role !== 'mortar') {
        const pack = new THREE.Mesh(PACK_GEO, CANVAS_IJA_MAT);
        pack.position.set(0, 1.44, -0.29);
        const roll = new THREE.Mesh(ROLL_GEO, mat(0x55523b, 0.95));
        roll.rotation.z = Math.PI / 2;
        roll.position.set(0, 1.70, -0.28);
        gearRoot.add(pack, roll);
      }
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.075, 0.42), LEATHER_MAT);
      belt.position.set(0, 1.08, 0);
      gearRoot.add(belt);
      for (const px of [-0.18, 0.18]) {
        const pouch = new THREE.Mesh(POUCH_GEO, LEATHER_MAT);
        pouch.position.set(px, 1.10, 0.23);
        gearRoot.add(pouch);
      }
      const canteen = new THREE.Mesh(CANTEEN_GEO, mat(0x4b4e42, 0.72, 0.28));
      canteen.position.set(0.34, 1.04, -0.05);
      canteen.rotation.z = -0.18;
      gearRoot.add(canteen);
    }
  }

  let glint = null;
  if (role === 'sniper') {
    glint = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 6, 5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.9, 1.9), transparent: true, opacity: 0.95 })
    );
    glint.position.set(0.24, 1.24, 0.65);
    glint.visible = false;
    g.add(glint);
    if (!enemyRigged) {
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.54), mat(0x3a4734, 0.98));
      hood.position.set(0, 2.12, -0.04);
      gearRoot.add(hood);
    }

    gunPivot = new THREE.Group();
    gunPivot.scale.setScalar(0.76);
    const stk = new THREE.Mesh(STOCK_GEO, WOOD_IJA_MAT);
    const longBbl = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 1.05, 6), STEEL_IJA_MAT);
    longBbl.rotation.x = Math.PI / 2;
    longBbl.position.set(0, 0.02, 0.36);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 6), mat(0x1e2022, 0.32, 0.88));
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.08, 0.17);
    gunPivot.add(stk, longBbl, scope);
    if (!enemyRigged) {
      gunPivot.position.set(0.36, 1.38, 0.28);
      gearRoot.add(gunPivot);
    }
  } else if (role === 'machinegunner') {
    gunPivot = new THREE.Group();
    gunPivot.scale.setScalar(0.80);
    const stk = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.12, 0.52), WOOD_IJA_MAT);
    const recv = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.36), STEEL_IJA_MAT);
    recv.position.set(0, 0.02, 0.24);
    const bbl = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.88, 7), STEEL_IJA_MAT);
    bbl.rotation.x = Math.PI / 2;
    bbl.position.set(0, 0.03, 0.56);
    const hopper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.14), mat(0x3a3e38, 0.55, 0.7));
    hopper.position.set(-0.095, 0.06, 0.26);
    const bipodL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 5), STEEL_IJA_MAT);
    bipodL.position.set(-0.08, -0.10, 0.72); bipodL.rotation.z = 0.28;
    const bipodR = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 5), STEEL_IJA_MAT);
    bipodR.position.set(0.08, -0.10, 0.72); bipodR.rotation.z = -0.28;
    gunPivot.add(stk, recv, bbl, hopper, bipodL, bipodR);
    if (!enemyRigged) {
      gunPivot.position.set(0.35, 1.22, 0.36);
      gearRoot.add(gunPivot);
    }
  } else if (role === 'charger' || role === 'rifleman' || role === 'grenadier') {
    gunPivot = new THREE.Group();
    gunPivot.scale.setScalar(0.76);
    const stk = new THREE.Mesh(STOCK_GEO, WOOD_IJA_MAT);
    const bbl = new THREE.Mesh(BARREL_GEO, STEEL_IJA_MAT);
    bbl.rotation.x = Math.PI / 2;
    bbl.position.set(0, 0.035, 0.38);
    gunPivot.add(stk, bbl);
    if (role === 'charger') {
      const bay = new THREE.Mesh(BAYO_GEO, mat(0xd8e0e6, 0.22, 0.9));
      bay.rotation.x = Math.PI / 2;
      bay.position.set(0, 0.03, 0.92);
      gunPivot.add(bay);
    }
    if (!enemyRigged) {
      gunPivot.position.set(0.34, 1.24, 0.34);
      gearRoot.add(gunPivot);
      if (role === 'machinegunner') {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.68, 0.34), CANVAS_IJA_MAT);
        band.rotation.z = 0.48;
        attachToBone(model, 'Spine2', band, [0, 0, 0.02], [0, 0, 0]);
      }
      if (role === 'grenadier') {
        for (const [gx, gy] of [[-0.14, 1.54], [0.0, 1.46], [0.14, 1.38]]) {
          const gr = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 6), mat(0x2f352e, 0.6, 0.4));
          gr.position.set(gx, gy, 0.27);
          gr.rotation.z = 0.25;
          gearRoot.add(gr);
        }
      }
    }
  }

  let katana = null;
  if (role === 'officer') {
    katana = new THREE.Group();
    katana.scale.setScalar(0.76);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.032, 1.06, 0.055), mat(0xe0e8f0, 0.2, 0.92));
    blade.position.y = 0.22;
    const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.025, 8), mat(0xd4a64a, 0.32, 0.84));
    tsuba.position.y = -0.28;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.28, 6), mat(0x261a14, 0.82));
    hilt.position.y = -0.42;
    const tassel = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.16, 0.015), mat(0xc83226, 0.72));
    tassel.position.set(0.03, -0.52, -0.02);
    katana.add(blade, tsuba, hilt, tassel);
    if (!enemyRigged) {
      katana.position.set(0.45, 1.35, 0.45);
      katana.rotation.set(0.85, 0, -0.2);
      gearRoot.add(katana);
    }
  } else if (role === 'mortar') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.72, 8), mat(0x2f3430, 0.75, 0.45));
    antennaMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.78, 4), mat(0x7c8288, 0.4, 0.7));
    if (!enemyRigged) {
      tube.position.set(-0.32, 1.46, -0.22);
      tube.rotation.z = 0.28;
      const baseplate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.20), STEEL_IJA_MAT);
      baseplate.position.set(-0.45, 1.03, -0.22);
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.54, 0.25), mat(0x474534, 0.9));
      pack.position.set(0, 1.46, -0.28);
      antennaMesh.position.set(0.16, 2.08, -0.34);
      gearRoot.add(tube, baseplate, pack, antennaMesh);
    }
  }

  let model = null, living = null, animCtrl = null;
  if (enemySrc) {
    // Preserve authentic Showa 5 khaki-mustard / officer / sniper textures without heavy color washing
    const riggedTint = role === 'charger' ? 0xf6eee4 : (role === 'grenadier' ? 0xebe8dc : 0xffffff);
    model = fitModel(enemySrc, 1.78, {
      bottom: true,
      rotY: enemyRigged ? 0 : -0.45,
      tint: enemyRigged ? riggedTint : spec.tint,
      noCastShadow: true,
      clothMicroNormal: true
    });
    g.add(model);
    if (enemyRigged) {
      animCtrl = createAnimController(model, enemyAnims);
      if (gunPivot) {
        gunPivot.userData.boneAttached = Boolean(attachToBone(model, 'RightHand', gunPivot, [0, -0.04, 0.14], [0.06, 0, 0]));
        if (!gunPivot.userData.boneAttached) { gunPivot.position.set(0.24, 1.02, 0.26); g.add(gunPivot); }
      }
      if (role === 'rifleman') {
        const canteen = new THREE.Mesh(CANTEEN_GEO, CANVAS_IJA_MAT);
        canteen.scale.setScalar(0.85);
        attachToBone(model, 'Hips', canteen, [0.16, -0.02, -0.11], [0, 0, 0.12]);
      }
      if (role === 'machinegunner') {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.68, 0.34), CANVAS_IJA_MAT);
        band.rotation.z = 0.48;
        attachToBone(model, 'Spine2', band, [0, 0, 0.02], [0, 0, 0]);
      }
      if (role === 'grenadier') {
        const grenGrp = new THREE.Group();
        for (const [gx, gy] of [[-0.10, -0.06], [0.0, -0.07], [0.10, -0.06]]) {
          const gr = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.10, 6), mat(0x2f352e, 0.6, 0.4));
          gr.position.set(gx, gy, 0);
          gr.rotation.z = 0.22;
          grenGrp.add(gr);
        }
        attachToBone(model, 'Spine2', grenGrp, [0, -0.14, 0.16], [0, 0, 0]);
      }
      if (katana) {
        katana.userData.boneAttached = Boolean(attachToBone(model, 'RightHand', katana, [0.02, 0.02, 0.06], [0.55, 0, -0.15]));
        if (!katana.userData.boneAttached) { katana.position.set(0.32, 1.04, 0.30); g.add(katana); }
        const scabbard = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.78, 6), STEEL_IJA_MAT);
        attachToBone(model, 'Hips', scabbard, [-0.17, -0.22, -0.06], [0.65, 0, 0.18]);
        const badge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.40, 0.02), mat(0x9a261e, 0.78));
        if (!attachToBone(model, 'Spine2', badge, [0.02, 0.02, 0.15], [0, 0, 0.58])) g.remove(badge);
      }
      if (role === 'mortar') {
        const mortarPack = new THREE.Group();
        const mTube = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.56, 8), mat(0x2f3430, 0.72, 0.48));
        mTube.position.set(-0.08, 0.06, 0);
        mTube.rotation.z = 0.24;
        const mBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.14), STEEL_IJA_MAT);
        mBase.position.set(-0.15, -0.22, 0);
        mortarPack.add(mTube, mBase);
        attachToBone(model, 'Spine2', mortarPack, [0, 0.04, -0.18], [0, 0, 0]);
        if (antennaMesh) {
          if (!attachToBone(model, 'Spine2', antennaMesh, [0.12, 0.34, -0.18], [0, 0, 0])) g.remove(antennaMesh);
        }
      }
    } else {
      living = makeLiving(model, { rimColor: 0xffb388, rimInt: 0.42 });
    }
  } else {
    const uni = mat(spec.tint || 0x555c40, 1);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.82, 0.32), uni); body.position.y = 0.96; g.add(body);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), mat(0xb89774, 1)); hd.position.y = 1.54; g.add(hd);
  }
  if (spec.scale !== 1) g.scale.setScalar(spec.scale);

  const stopDist = spec.stopDistBase + ((role === 'charger' || role === 'officer') ? 0 : Math.random() * 11);
  const maxHp = Math.round(spec.hp * diff.enemyHp);
  g.userData = {
    torso, head, eflash, glint, katana, helmetMesh, antennaMesh, upperRig, gunPivot, shadowProxy, role, spec, lane, stopDist, hp: maxHp,
    fireT: 0.7 + Math.random() * 1.1, pauseT: 0, flashT: 0, glintT: 0,
    suppressT: 0, coverT: 0, flankSign: (Math.random() < 0.5 ? -1 : 1),
    dead: false, deathT: 1, whistlePlayed: false, mgBurst: 0, mgBurstT: 0,
    model, living, animCtrl, walk: 0, aim: 0, hitT: 0, fireAnim: 0, throwAnim: 0, phase: Math.random() * 6.28
  };
  torso.userData.enemy = g;
  head.userData.enemy = g;
  return g;
}

export function spawnEnemy(forceRole = null, forceLane = null) {
  let role = forceRole || 'rifleman';
  const r = Math.random();
  const w = S.wave;
  if (!forceRole) {
    if (S.gameMode === 'survival') {
      if (w >= 2 && r < 0.12) role = 'mortar';
      else if (w >= 2 && r < 0.22) role = 'machinegunner';
      else if (w >= 1 && r < 0.34) role = 'grenadier';
      else if (w >= 1 && r < 0.46) role = 'officer';
      else if (w >= 1 && r < 0.58) role = 'sniper';
      else if (r < 0.78) role = 'charger';
    } else if (w === 1) {
      if (S.toSpawn === WAVES[1]) role = 'officer';
      else if (r < 0.20) role = 'mortar';
      else if (r < 0.36) role = 'sniper';
      else if (r < 0.64) role = 'charger';
    } else if (w === 2) {
      if (S.toSpawn === WAVES[2]) role = 'officer';
      else if (r < 0.22) role = 'grenadier';
      else if (r < 0.38) role = 'sniper';
      else if (r < 0.76) role = 'charger';
    } else if (w >= 3) {
      if (w === 3 && S.toSpawn >= WAVES[3] - 1) role = 'officer';
      else if (r < 0.16) role = 'mortar';
      else if (r < 0.28) role = 'machinegunner';
      else if (r < 0.42) role = 'grenadier';
      else if (r < 0.54) role = 'sniper';
      else if (r < 0.78) role = 'charger';
    }
  }

  let lane = forceLane || 'main';
  if (!forceLane && S.currentTheater === 'bridge' && (w === 2 || (S.gameMode === 'survival' && w % 4 === 2)) && Math.random() < 0.35 && role !== 'officer') {
    lane = 'rail';
  }
  const e = makeEnemy(role, lane);
  if (lane === 'rail' && S.currentTheater === 'bridge') {
    e.position.set(-40 - Math.random() * 8, DECK_TOP, -13.1 + (Math.random() - 0.5) * 2.4);
  } else if (S.currentTheater !== 'bridge') {
    e.position.set(-42 - Math.random() * 10, DECK_TOP, (Math.random() - 0.5) * 19.0);
  } else {
    e.position.set(-40 - Math.random() * 8, DECK_TOP, (Math.random() - 0.5) * 6.2);
  }
  S.scene.add(e);
  S.enemies.push(e);
  S.enemyHitboxes.push(e.userData.torso, e.userData.head);
  return e;
}

export function spawnTankette() {
  if (S.tankette) return;
  const diff = DIFFS[S.diffKey] || DIFFS.normal;
  const g = new THREE.Group();
  const hasGlb = Boolean(S.ASSETS.tankette);
  const armorMat = S.pbr?.armorMat || mat(0x454a3e, 0.68, 0.48);
  const darkIron = mat(0x222524, 0.75, 0.55);
  const trackMat = mat(0x1f2120, 0.85, 0.4);
  const wheels = [];

  const hull = hasGlb
    ? new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.0, 1.85), S.HITBOX_MAT)
    : box(3.0, 0.92, 1.85, armorMat, 0, 0.68, 0, g, { cast: true, receive: true });
  if (hasGlb) { hull.position.set(0, 0.68, 0); g.add(hull); }

  const trkL = hasGlb
    ? new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.42, 0.40), S.HITBOX_MAT)
    : box(3.1, 0.42, 0.40, trackMat, 0, 0.22, -0.88, g, { cast: true });
  const trkR = hasGlb
    ? new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.42, 0.40), S.HITBOX_MAT)
    : box(3.1, 0.42, 0.40, trackMat, 0, 0.22, 0.88, g, { cast: true });
  if (hasGlb) {
    trkL.position.set(0, 0.22, -0.88);
    trkR.position.set(0, 0.22, 0.88);
    g.add(trkL, trkR);
  } else {
    // Sloped front glacis, driver casemate, side riveted armor skirts, exhaust pipe, twin headlights & tactical plate
    const glacis = box(1.1, 0.68, 2.08, armorMat, 1.75, 0.68, 0, g, { cast: true });
    glacis.rotation.z = -0.58;
    box(1.5, 0.52, 1.2, armorMat, 0.95, 1.25, -0.35, g, { cast: true });
    box(2.6, 0.16, 0.14, armorMat, -0.1, 1.18, -1.04, g);
    box(2.6, 0.16, 0.14, armorMat, -0.1, 1.18, 1.04, g);
    for (const hsz of [-0.62, 0.62]) {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.12, 8), darkIron);
      lamp.rotation.z = Math.PI / 2;
      lamp.position.set(1.88, 1.02, hsz);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.072, 8), new THREE.MeshBasicMaterial({ color: 0xffe4a0 }));
      lens.rotation.y = Math.PI / 2;
      lens.position.set(1.945, 1.02, hsz);
      g.add(lamp, lens);
    }
    for (const sideZ of [-1.09, 1.09]) {
      box(0.55, 0.22, 0.02, mat(0xb89c54, 0.65, 0.15), -0.35, 0.88, sideZ, g);
    }
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.4, 8), darkIron);
    exhaust.rotation.z = Math.PI / 2;
    exhaust.position.set(-0.95, 1.16, 0.92);
    g.add(exhaust);

    // 4 bogie wheels + drive sprocket + rear idler on each track side (tracked in wheels[] to spin)
    const bogieGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.28, 10);
    const bigWheelGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.30, 12);
    for (const tz of [-1.08, 1.08]) {
      for (const bx of [-0.92, -0.32, 0.32, 0.92]) {
        const w = new THREE.Mesh(bogieGeo, darkIron);
        w.rotation.x = Math.PI / 2; w.position.set(bx, 0.23, tz); g.add(w);
        wheels.push(w);
      }
      for (const sx of [-1.52, 1.52]) {
        const sw = new THREE.Mesh(bigWheelGeo, mat(0x2d302f, 0.6, 0.7));
        sw.rotation.x = Math.PI / 2; sw.position.set(sx, 0.34, tz); g.add(sw);
        wheels.push(sw);
      }
    }
  }

  // Rotating octagonal/cylindrical turret group with cupola, Type 91 MG and muzzle flash
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0.18, 1.38, 0);
  g.add(turretPivot);

  const turret = hasGlb
    ? new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.56, 1.10), S.HITBOX_MAT)
    : new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.68, 0.56, 8), armorMat);
  turret.castShadow = !hasGlb;
  turretPivot.add(turret);

  let barrelMesh = null;
  if (!hasGlb) {
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.20, 8), armorMat);
    cupola.position.set(-0.08, 0.36, 0);
    const hatchRim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 5, 10), darkIron);
    hatchRim.rotation.x = Math.PI / 2;
    hatchRim.position.set(-0.08, 0.46, 0);
    const mantlet = box(0.24, 0.22, 0.32, 0x353935, 0.62, 0.02, 0.08, turretPivot);
    barrelMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 1.25, 8), mat(0x24282b, 0.45, 0.75));
    barrelMesh.rotation.z = Math.PI / 2; barrelMesh.position.set(1.18, 0.04, 0.08);
    turretPivot.add(cupola, hatchRim, mantlet, barrelMesh);
  }

  const tflash = new THREE.Mesh(S.ENEMY_FLASH_GEO, S.ENEMY_FLASH_MAT);
  tflash.rotation.z = -Math.PI / 2; tflash.position.set(1.85, 0.04, 0.08); tflash.visible = false;
  turretPivot.add(tflash);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.24, 0.62),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 0.62, 0.25) })
  );
  visor.position.set(1.38, 1.02, -0.22);
  g.add(visor);

  if (hasGlb) {
    const model = fitModel(S.ASSETS.tankette, 3.35, { bottom: true, rotY: Math.PI / 2 });
    g.add(model);
  }

  hull.userData.tankPart = 'hull';
  visor.userData.tankPart = 'visor';
  trkL.userData.tankPart = 'tracks';
  trkR.userData.tankPart = 'tracks';
  turret.userData.tankPart = 'turret';

  const maxHp = Math.round(540 * diff.enemyHp);
  g.position.set(-50, DECK_TOP, 0.4);
  g.userData = {
    hp: maxHp, maxHp,
    hull, visor, trkL, trkR, turret, turretPivot, barrelMesh, tflash, wheels,
    tracksHp: 130, visorHp: 110, turretHp: 150,
    tracksBroken: false, visorBroken: false, turretBroken: false,
    dead: false, fireT: 2.0, burst: 0, burstT: 0, flashT: 0, barrelRecoil: 0, chassisPitch: 0
  };
  S.scene.add(g);
  S.tankette = g;
  S.enemyHitboxes.push(hull, visor, trkL, trkR, turret);
  if ($('bossBarWrap')) $('bossBarWrap').classList.remove('hidden');
  if ($('bossBar')) $('bossBar').style.width = '100%';
  ['bossPartTracks', 'bossPartVisor', 'bossPartTurret'].forEach(id => {
    if ($(id)) $(id).classList.remove('broken');
  });
  if (S.hooks.showRadio) S.hooks.showRadio('OBSERVADOR 29.º EJÉRCITO', '¡Tanqueta Tipo 94 avanzando! Destruye sus orugas, visor naranja o torreta.', 6.5);
}

export function damageTankette(dmg, critical, hitWorldPos = null, weaponName = 'Fusil', dmgKind = null, part = 'hull') {
  if (!S.tankette || S.tankette.userData.dead) return;
  const u = S.tankette.userData;
  u.hp -= dmg;

  if (part === 'tracks' && !u.tracksBroken) {
    u.tracksHp -= dmg;
    if (u.tracksHp <= 0) {
      u.tracksBroken = true;
      u.trkL.material = mat(0x161616, 1.0);
      u.trkR.material = mat(0x161616, 1.0);
      if ($('bossPartTracks')) $('bossPartTracks').classList.add('broken');
      if (S.hooks.showMsg) S.hooks.showMsg('¡ORUGAS DESTRUIDAS! TANQUETA INMOVILIZADA', 1.8);
    }
  } else if (part === 'visor' && !u.visorBroken) {
    u.visorHp -= dmg;
    if (u.visorHp <= 0) {
      u.visorBroken = true;
      u.visor.material.color.setRGB(0.2, 0.2, 0.2);
      if ($('bossPartVisor')) $('bossPartVisor').classList.add('broken');
      if (S.hooks.showMsg) S.hooks.showMsg('¡VISOR CIEGO! PRECISIÓN ENEMIGA REDUCIDA', 1.6);
    }
  } else if (part === 'turret' && !u.turretBroken) {
    u.turretHp -= dmg;
    if (u.turretHp <= 0) {
      u.turretBroken = true;
      u.turret.material = mat(0x2a2420, 0.95);
      if ($('bossPartTurret')) $('bossPartTurret').classList.add('broken');
      if (S.hooks.showMsg) S.hooks.showMsg('¡TORRETA DAÑADA! RÁFAGAS LENTAS', 1.6);
    }
  }

  if (S.hooks.flashHitmarker) S.hooks.flashHitmarker(critical);
  playHit(critical);
  const pos = hitWorldPos || S.tankette.position.clone().add(new THREE.Vector3(0, 1.6, 0));
  if (S.hooks.spawnDamageNumber) S.hooks.spawnDamageNumber(pos, dmg, dmgKind || (critical ? 'crit' : 'armor'));
  if ($('bossBar')) $('bossBar').style.width = Math.max(0, (u.hp / u.maxHp) * 100) + '%';

  if (u.hp <= 0) {
    u.dead = true;
    [u.hull, u.visor, u.trkL, u.trkR, u.turret].forEach(hb => {
      const idx = S.enemyHitboxes.indexOf(hb);
      if (idx >= 0) S.enemyHitboxes.splice(idx, 1);
    });
    const tx = S.tankette.position.x, tz = S.tankette.position.z;
    spawnArtilleryBlast(tx, DECK_TOP, tz);
    setTimeout(() => spawnArtilleryBlast(tx + 1, DECK_TOP + 0.5, tz - 0.5), 220);
    S.scene.remove(S.tankette);
    S.tankette = null;
    if ($('bossBarWrap')) $('bossBarWrap').classList.add('hidden');
    addScore(500);
    S.stats.kills++;
    unlockMedal('tank_hunter');
    if (S.hooks.dropTanketteLoot) S.hooks.dropTanketteLoot(tx, tz);
    if (S.hooks.addKillfeedEntry) {
      S.hooks.addKillfeedEntry({ killer: 'Tú', victim: 'Tanqueta Tipo 94 Te-Ke', weapon: weaponName, headshot: Boolean(critical && dmgKind !== 'blast'), pts: 500 });
    }
    if (S.hooks.registerPlayerKill) S.hooks.registerPlayerKill();
    if (S.hooks.showMsg) S.hooks.showMsg('九四式装甲车击毁 · ¡TANQUETA DESTRUIDA! (+500)', 2.2);
  }
}

export function killEnemy(e, fromGrenade = false, opt = {}) {
  if (e.userData.dead) return;
  e.userData.dead = true;
  e.userData.deathT = 1.0;
  if (e.userData.eflash) e.userData.eflash.visible = false;
  if (e.userData.glint) e.userData.glint.visible = false;
  if (e.userData.shadowProxy) e.userData.shadowProxy.castShadow = false;
  S.stats.kills++;

  const basePts = (e.userData.spec ? e.userData.spec.pts : 100) + (S.current === 'sword' && !fromGrenade && !opt.isAlly ? 50 : 0);
  addScore(basePts);

  const t = e.userData.torso, h = e.userData.head;
  let i = S.enemyHitboxes.indexOf(t); if (i >= 0) S.enemyHitboxes.splice(i, 1);
  i = S.enemyHitboxes.indexOf(h); if (i >= 0) S.enemyHitboxes.splice(i, 1);

  if (e.userData.animCtrl) {
    if (!e.userData.animCtrl.playOnce('death', 0.1, 1.5)) {
      triggerBoneRagdoll(e.userData.model);
    }
  } else if (e.userData.model) {
    triggerBoneRagdoll(e.userData.model);
  }
  if (S.gfxLevel !== 'low' && e.userData.role !== 'mortar') {
    const rw = buildDroppedWeaponMesh(e.userData.role);
    rw.position.copy(e.position).add(new THREE.Vector3(0.25, 1.25, 0));
    spawnRigidBody(rw, {
      vel: new THREE.Vector3((Math.random() - 0.5) * 3.8, 3.2 + Math.random() * 1.8, (Math.random() - 0.5) * 3.8),
      radius: 0.12,
      restitution: 0.32,
      life: 7.0,
      sharedGeo: true,
      sharedMat: true
    });
  }
  if (opt.headshot) {
    if (e.userData.helmetMesh) e.userData.helmetMesh.visible = false;
    spawnFlyingHelmet(e.position.clone().add(new THREE.Vector3(0, 1.56, 0)));
    if (S.stats.headshots >= 5) unlockMedal('headshot5');
  }
  unlockMedal('first_blood');
  if (S.hooks.maybeDropEnemyLoot) S.hooks.maybeDropEnemyLoot(e.position, e.userData.role);

  const vLabel = (e.userData.spec && e.userData.spec.label) || 'Soldado japonés';
  if (opt.isAlly) {
    if (S.hooks.addKillfeedEntry) S.hooks.addKillfeedEntry({ killer: '29.º Ejército', victim: vLabel, weapon: 'Fusil', headshot: false, pts: 0, isAlly: true });
  } else {
    const wLabel = opt.weapon || (fromGrenade ? 'Granada Tipo 24' : 'Fusil');
    if (S.hooks.addKillfeedEntry) S.hooks.addKillfeedEntry({ killer: 'Tú', victim: vLabel, weapon: wLabel, headshot: Boolean(opt.headshot), pts: basePts });
    if (S.hooks.registerPlayerKill) S.hooks.registerPlayerKill();
    if (S.hooks.showMsg) {
      S.hooks.showMsg(e.userData.role === 'officer' ? '敌军军官击倒 · OFICIAL ABATIDO' : (e.userData.role === 'sniper' ? '狙击手击倒 · TIRADOR ABATIDO' : '敌兵击倒 · ABATIDO'), 0.8);
    }
  }
}

function throwEnemyGrenade(e) {
  if (e?.userData) e.userData.throwAnim = 0.55;
  const m = new THREE.Mesh(EGREN_GEO, EGREN_MAT);
  m.position.copy(e.position).add(new THREE.Vector3(0.3, 1.5, 0));
  S.scene.add(m);
  const tgt = S.player.pos.clone();
  tgt.y = DECK_TOP + 0.1;
  const dtFlight = 1.65;
  const vx = (tgt.x - m.position.x) / dtFlight;
  const vz = (tgt.z - m.position.z) / dtFlight;
  const vy = (tgt.y - m.position.y + 0.5 * 14.0 * dtFlight * dtFlight) / dtFlight;
  S.enemyGrenades.push({ mesh: m, vel: new THREE.Vector3(vx, vy, vz), life: 2.0 });
  tone(420, 0.08, 0.1, 'square', 280, false, e.position);
}

function fireEnemyMortar(e) {
  if (e?.userData) e.userData.throwAnim = 0.50;
  const zMin = S.currentTheater === 'bridge' ? -14.5 : -12.5;
  const zMax = S.currentTheater === 'bridge' ? 4.0 : 12.5;
  const tx = Math.max(-25, Math.min(62, S.player.pos.x + (Math.random() - 0.5) * 3.5));
  const tz = Math.max(zMin, Math.min(zMax, S.player.pos.z + (Math.random() - 0.5) * 2.5));
  const ty = (S.currentTheater === 'bridge' && tx > 68 && S.player.feetY > 9) ? 11.45 : DECK_TOP + 0.05;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.4, 1.9, 22),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.25, 0.15), side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(tx, ty, tz);
  S.scene.add(ring);
  S.enemyMortars.push({ x: tx, y: ty, z: tz, timer: 1.9, ring });
  playMortarWhistle(new THREE.Vector3(tx, ty + 8, tz));
}

function enemyFire(e, dist) {
  if (!S.alive) return;
  const u = e.userData;
  u.fireAnim = 0.25;
  u.pauseT = 0.58;
  u.flashT = 0.07;
  if (u.eflash) u.eflash.visible = true;
  if (u.glint) u.glint.visible = false;

  const from = new THREE.Vector3();
  if (u.eflash) { u.eflash.updateWorldMatrix(true, false); u.eflash.getWorldPosition(from); }
  else { u.torso.getWorldPosition(from); from.y += 0.25; }

  // Suppressive fire against active Chinese squadmates (allows downed + [E] medic revive loop)
  if (Math.random() < 0.18 && S.defenders.length) {
    const activeAllies = S.defenders.filter(d => d && !d.fallen && !d.downed && d.s.visible !== false && d.s.position.distanceTo(e.position) < 36);
    if (activeAllies.length) {
      const ally = activeAllies[Math.floor(Math.random() * activeAllies.length)];
      const aTo = ally.s.position.clone().add(new THREE.Vector3(0, 1.15, 0));
      spawnPooledTracer(from, aTo, 0xff9c5b);
      noiseBurst(0.08, 0.11, 1300, from);
      if (S.hooks.damageSquadmate) S.hooks.damageSquadmate(ally, u.role === 'machinegunner' ? 14 : 12);
      return;
    }
  }

  const target = S.player.pos.clone().add(new THREE.Vector3(0, -0.15, 0));
  const dirToPlayer = new THREE.Vector3().subVectors(target, from);
  const losDist = dirToPlayer.length() || 1;
  dirToPlayer.divideScalar(losDist);
  S.raycaster.set(from, dirToPlayer);
  S.raycaster.far = losDist;
  const obs = S.raycaster.intersectObjects(S.worldColliders, false).filter(h => h.object.visible !== false);
  if (obs.length) {
    spawnPooledImpact(obs[0].point, 0xc8b896, 3);
    spawnPooledTracer(from, obs[0].point, 0xff9c5b);
    noiseBurst(0.1, 0.12, 1400, from);
    return;
  }

  const coverMult = (S.mgMounted ? 0.5 : (S.crouching ? 0.55 : 1.0));
  const baseAcc = u.role === 'sniper' ? 0.58 : 0.38;
  const hitChance = baseAcc * coverMult * Math.max(0.28, 1 - dist / 82);
  const hit = Math.random() < hitChance && dist < 76;
  const to = target.clone();
  if (!hit) {
    to.z += (Math.random() < 0.5 ? -1 : 1) * (1.1 + Math.random() * 1.4);
    to.y += (Math.random() - 0.35) * 1.4;
    to.addScaledVector(dirToPlayer, 4);
  }
  spawnPooledTracer(from, to, 0xff9c5b);
  noiseBurst(0.1, 0.14, 1400, from);
  if (!hit && dist < 34 && S.whizzCd <= 0) {
    S.whizzCd = 0.42;
    playBulletWhizz(S.player.pos.clone().lerp(from, 0.16));
  }
  if (hit) {
    const raw = u.role === 'sniper' ? (13 + Math.random() * 4) : (dist < 32 ? (7 + Math.random() * 6) : (4 + Math.random() * 4));
    applyPlayerDamage(raw, e.position);
  }
}

function isEnemyBlockedByCover(px, pz) {
  const r = 0.42;
  for (const b of S.playerBoxes) {
    if (b.broken || b.isDefender) continue;
    if (b.topY !== undefined && b.topY <= DECK_TOP + 0.3) continue;
    if (px + r > b.minX && px - r < b.maxX && pz + r > b.minZ && pz - r < b.maxZ) return true;
  }
  return false;
}

export function updateEnemies(dt, t) {
  const diff = DIFFS[S.diffKey] || DIFFS.normal;

  for (const e of S.enemies) {
    const u = e.userData;
    if (u.dead) {
      u.deathT -= dt;
      if (u.animCtrl && u.animCtrl.has('death')) {
        u.animCtrl.update(dt);
      } else {
        e.rotation.z = Math.min(Math.PI / 2.3, e.rotation.z + dt * 2.6);
        e.position.y -= dt * 0.45;
      }
      if (u.living) { u.living.time(t + u.phase); u.living.set(0, 0, 0, Math.min(1, 1 - u.deathT)); }
      if (u.deathT <= 0) {
        if (u.living) u.living.dispose();
        if (u.animCtrl) u.animCtrl.dispose();
        S.scene.remove(e);
      }
      continue;
    }

    if (u.flashT > 0) { u.flashT -= dt; if (u.flashT <= 0 && u.eflash) u.eflash.visible = false; }
    if (u.pauseT > 0) u.pauseT = Math.max(0, u.pauseT - dt);
    if (u.suppressT > 0) u.suppressT = Math.max(0, u.suppressT - dt);

    const d = e.position.distanceTo(S.player.pos);
    const lookObj = e;
    const desiredYaw = Math.atan2(S.player.pos.x - e.position.x, S.player.pos.z - e.position.z);
    let dyaw = desiredYaw - lookObj.rotation.y;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    lookObj.rotation.y += dyaw * Math.min(1, dt * 5);

    const suppressedDuck = u.suppressT > 0 && u.role !== 'charger' && u.role !== 'officer';
    if (u.model) {
      const baseSy = u.model.userData.baseScaleY || 1;
      u.model.scale.y = baseSy * (suppressedDuck ? 0.78 : 1);
    }

    const moving = d > u.stopDist && u.pauseT <= 0 && !suppressedDuck;
    if (moving) {
      let stepX = 0, stepZ = 0;
      if (u.lane === 'rail' && S.currentTheater === 'bridge' && e.position.x < 48) {
        stepX = dt * u.spec.speed;
      } else {
        const dx = S.player.pos.x - e.position.x;
        const dz = S.player.pos.z - e.position.z;
        const len = Math.hypot(dx, dz) || 1;
        const lat = (d > 10 && d < 32 && !(u.lane === 'rail' && S.currentTheater === 'bridge')) ? u.flankSign * 0.25 : 0;
        stepX = ((dx / len) - (dz / len) * lat) * dt * u.spec.speed;
        stepZ = ((dz / len) + (dx / len) * lat) * dt * u.spec.speed;
      }

      const prevX = e.position.x, prevZ = e.position.z;
      const nx = prevX + stepX, nz = prevZ + stepZ;
      const canX = !isEnemyBlockedByCover(nx, prevZ);
      const canZ = !isEnemyBlockedByCover(canX ? nx : prevX, nz);
      if (canX) e.position.x = nx;
      if (canZ) e.position.z = nz;
      if (!canX && !canZ) {
        const slideZ = prevZ + u.flankSign * dt * u.spec.speed * 0.85;
        if (!isEnemyBlockedByCover(prevX, slideZ)) e.position.z = slideZ;
        else {
          const slideX = prevX + u.flankSign * dt * u.spec.speed * 0.65;
          if (!isEnemyBlockedByCover(slideX, prevZ)) e.position.x = slideX;
        }
      }
    }

    // Separation
    for (const other of S.enemies) {
      if (other === e || other.userData.dead) continue;
      const dx = e.position.x - other.position.x, dz = e.position.z - other.position.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 0.001 && distSq < 2.56) {
        const dist = Math.sqrt(distSq);
        const push = (1.6 - dist) * dt * 2.2;
        e.position.x += (dx / dist) * push;
        e.position.z += (dz / dist) * push;
      }
    }
    e.position.y = DECK_TOP;
    e.position.x = Math.max(-60, Math.min(62, e.position.x));
    if (u.lane === 'rail' && S.currentTheater === 'bridge' && e.position.x < 46) {
      e.position.z = Math.max(-15.0, Math.min(-11.0, e.position.z));
    } else if (S.currentTheater !== 'bridge') {
      e.position.z = Math.max(-12.2, Math.min(12.2, e.position.z));
    } else {
      e.position.z = Math.max(-3.5, Math.min(3.5, e.position.z));
    }

    u.walk += ((moving ? 1 : 0) - u.walk) * Math.min(1, dt * 5);
    const aimTarget = (u.role === 'charger' || u.role === 'officer') ? (d < 9 ? 1 : 0) : ((d < 78 || u.pauseT > 0) ? 1 : 0);
    u.aim += (aimTarget - u.aim) * Math.min(1, dt * 4);
    u.hitT = Math.max(0, u.hitT - dt);
    u.fireAnim = Math.max(0, u.fireAnim - dt);
    u.throwAnim = Math.max(0, (u.throwAnim || 0) - dt);
    const isSprint = moving && (u.role === 'charger' || u.role === 'officer');

    if (u.animCtrl) {
      if (u.fireAnim > 0.12 && u.animCtrl.has('fire')) u.animCtrl.playOnce('fire', 0.06, 0.25);
      else if (u.hitT > 0.12 && u.animCtrl.has('hit')) u.animCtrl.playOnce('hit', 0.05, 0.22);
      else if (moving) u.animCtrl.fadeTo(isSprint ? 'run' : 'walk', 0.14);
      else if (u.aim > 0.5) u.animCtrl.fadeTo('aim', 0.15);
      else u.animCtrl.fadeTo('idle', 0.18);
      u.animCtrl.update(dt);
    } else if (u.living) {
      u.living.time(t + u.phase);
      u.living.set(u.walk, u.aim + u.fireAnim * 1.6, u.hitT * 3, 0, {
        fire: u.fireAnim * 2.5,
        crouch: suppressedDuck ? 1 : 0,
        run: isSprint ? 1 : 0
      });
    }
    if (u.upperRig && !u.animCtrl) {
      const stride = Math.sin((t + u.phase) * 9.0);
      const bob = Math.abs(stride) * 0.045 * u.walk;
      u.upperRig.position.y = (suppressedDuck ? 0.58 : 0.78) + bob;
      u.upperRig.rotation.y = stride * 0.12 * u.walk + Math.sin(u.throwAnim * Math.PI) * 0.45;
      u.upperRig.rotation.x = (isSprint ? 0.15 : 0) - u.fireAnim * 0.34 - u.hitT * 0.48 + Math.sin(u.throwAnim * Math.PI) * 0.32;
      u.upperRig.rotation.z = Math.sin((t + u.phase) * 45) * u.hitT * 0.22;
    }
    if (u.gunPivot && !u.gunPivot.userData.boneAttached) {
      const lunge = (u.role === 'charger' && d < 8) ? Math.max(0, Math.sin(t * 7 + u.phase)) * 0.24 : 0;
      u.gunPivot.position.z = (u.role === 'sniper' ? 0.28 : 0.34) - u.fireAnim * 0.22 + lunge;
      u.gunPivot.rotation.x = suppressedDuck ? 0.45 : (-u.aim * 0.12 - u.fireAnim * 0.28);
    }
    if (u.antennaMesh) {
      u.antennaMesh.rotation.z = Math.sin(t * 7.5 + u.phase) * (0.04 + u.walk * 0.14);
    }
    if (u.katana && !u.katana.userData.boneAttached) {
      const slash = u.fireAnim > 0.01 ? Math.sin((1 - u.fireAnim / 0.35) * Math.PI) : 0;
      u.katana.rotation.x = (isSprint ? 0.25 : 0.85) + Math.sin(t * 9.0 + u.phase) * 0.08 - slash * 1.65;
      u.katana.rotation.z = -0.2 - slash * 0.85;
    }
    e.rotation.z = Math.sin(t * 4.25 + u.phase) * 0.03 * u.walk;

    if ((u.role === 'officer' || u.role === 'charger') && !u.whistlePlayed && d < 18) {
      u.whistlePlayed = true;
      if (u.role === 'officer') playOfficerWhistle(e.position);
    }

    u.fireT -= dt;
    if (suppressedDuck) continue;

    if (u.role === 'charger' || (u.role === 'officer' && d < 3.2)) {
      if (u.fireT <= 0 && d < 2.6) {
        u.fireT = u.spec.fireRate;
        u.fireAnim = 0.35;
        if (S.parryTimer > 0) {
          playParryClang();
          e.userData.hp -= 120;
          e.userData.hitT = 0.4;
          unlockMedal('dadao_parry');
          if (S.hooks.spawnDamageNumber) S.hooks.spawnDamageNumber(e.position.clone().add(new THREE.Vector3(0, 1.8, 0)), 120, 'crit');
          if (S.hooks.showMsg) S.hooks.showMsg('¡PARRY CON DADAO!', 0.9);
          if (e.userData.hp <= 0) killEnemy(e, false, { weapon: 'Parry Dadao', headshot: true });
        } else {
          applyPlayerDamage((u.role === 'officer' ? 14 : 10) + Math.random() * 6, e.position);
          noiseBurst(0.08, 0.2, 850);
        }
      } else if (u.role === 'officer' && u.fireT <= 0 && d < 72) {
        u.fireT = u.spec.fireRate + Math.random();
        enemyFire(e, d);
      }
    } else if (u.role === 'sniper') {
      if (u.fireT <= 0.65 && u.fireT > 0 && d < 78) {
        if (u.glint) {
          u.glint.visible = true;
          u.glint.lookAt(S.camera.position);
          const pulse = 0.8 + Math.sin(t * 28) * 0.25;
          u.glint.scale.set(pulse, pulse, pulse);
        }
      } else if (u.glint) {
        u.glint.visible = false;
      }
      if (u.fireT <= 0 && d < 78) {
        u.fireT = u.spec.fireRate + Math.random() * 1.2;
        enemyFire(e, d);
      }
    } else if (u.role === 'grenadier') {
      if (u.fireT <= 0 && d < 52 && d > 8) {
        u.fireT = u.spec.fireRate + Math.random() * 1.4;
        u.fireAnim = 0.3;
        throwEnemyGrenade(e);
      } else if (u.fireT <= 0 && d < 72) {
        u.fireT = 1.6;
        enemyFire(e, d);
      }
    } else if (u.role === 'mortar') {
      if (u.fireT <= 0 && d < 85 && d > 12) {
        u.fireT = u.spec.fireRate + Math.random() * 1.6;
        u.fireAnim = 0.3;
        fireEnemyMortar(e);
      }
    } else if (u.role === 'machinegunner') {
      if (u.fireT <= 0 && u.mgBurst <= 0 && d < 74) {
        u.mgBurst = 4;
        u.mgBurstT = 0;
        u.fireT = u.spec.fireRate + Math.random() * 1.1;
      }
      if (u.mgBurst > 0) {
        u.mgBurstT -= dt;
        if (u.mgBurstT <= 0) {
          u.mgBurst--;
          u.mgBurstT = 0.12;
          enemyFire(e, d);
        }
      }
    } else if (u.fireT <= 0 && d < 76) {
      u.fireT = u.spec.fireRate + Math.random() * 1.1;
      enemyFire(e, d);
    }
  }
  for (let i = S.enemies.length - 1; i >= 0; i--) {
    if (S.enemies[i].userData.deathT <= 0) S.enemies.splice(i, 1);
  }

  // Enemy Type 97 grenades + proximity alert
  let closeGrenadeDist = Infinity;
  for (let i = S.enemyGrenades.length - 1; i >= 0; i--) {
    const g = S.enemyGrenades[i];
    g.life -= dt;
    g.vel.y -= 14.0 * dt;
    g.mesh.position.addScaledVector(g.vel, dt);
    if (g.mesh.position.y <= DECK_TOP + 0.1 && g.vel.y < 0) {
      g.mesh.position.y = DECK_TOP + 0.1;
      g.vel.y = -g.vel.y * 0.35;
      g.vel.x *= 0.65; g.vel.z *= 0.65;
    }
    const distP = g.mesh.position.distanceTo(S.player.pos);
    if (distP < closeGrenadeDist) closeGrenadeDist = distP;
    if (g.life <= 0) {
      const gp = g.mesh.position.clone();
      S.scene.remove(g.mesh);
      S.enemyGrenades.splice(i, 1);
      spawnArtilleryBlast(gp.x, DECK_TOP, gp.z);
      const dHit = gp.distanceTo(S.player.pos);
      if (dHit < 5.5) applyPlayerDamage(Math.round(28 * (1 - dHit / 6.0)), gp);
      for (const ally of S.defenders) {
        if (ally && !ally.fallen && !ally.downed && ally.s.position.distanceTo(gp) < 4.5 && S.hooks.damageSquadmate) {
          S.hooks.damageSquadmate(ally, 25);
        }
      }
    }
  }
  if ($('grenadeWarn')) $('grenadeWarn').classList.toggle('show', closeGrenadeDist < 7.5 && S.alive);

  // Enemy mortar rings
  for (let i = S.enemyMortars.length - 1; i >= 0; i--) {
    const m = S.enemyMortars[i];
    m.timer -= dt;
    m.ring.scale.setScalar(1 + Math.sin(m.timer * 18) * 0.16);
    if (m.timer <= 0) {
      S.scene.remove(m.ring);
      m.ring.geometry.dispose(); m.ring.material.dispose();
      S.enemyMortars.splice(i, 1);
      spawnArtilleryBlast(m.x, m.y, m.z);
      const dM = Math.hypot(S.player.pos.x - m.x, S.player.pos.z - m.z);
      if (dM < 3.4) applyPlayerDamage(Math.round(30 * (1 - dM / 3.8)), new THREE.Vector3(m.x, m.y, m.z));
      for (const ally of S.defenders) {
        if (ally && !ally.fallen && !ally.downed && Math.hypot(ally.s.position.x - m.x, ally.s.position.z - m.z) < 4.2 && S.hooks.damageSquadmate) {
          S.hooks.damageSquadmate(ally, 25);
        }
      }
    }
  }

  // Flying helmets
  for (let i = S.flyingHelmets.length - 1; i >= 0; i--) {
    const h = S.flyingHelmets[i];
    h.life -= dt;
    h.vel.y -= 16.0 * dt;
    h.mesh.position.addScaledVector(h.vel, dt);
    h.mesh.rotation.x += h.spin.x * dt;
    h.mesh.rotation.y += h.spin.y * dt;
    h.mesh.rotation.z += h.spin.z * dt;
    if (h.mesh.position.y <= DECK_TOP + 0.08 && h.vel.y < 0) {
      h.mesh.position.y = DECK_TOP + 0.08;
      h.vel.y = -h.vel.y * 0.4;
      h.vel.x *= 0.6; h.vel.z *= 0.6;
    }
    if (h.life <= 0) {
      S.scene.remove(h.mesh);
      S.flyingHelmets.splice(i, 1);
    }
  }

  // Type 94 Tankette boss AI + rotating turret
  if (S.tankette && !S.tankette.userData.dead) {
    const tu = S.tankette.userData;
    if (tu.flashT > 0) { tu.flashT -= dt; if (tu.flashT <= 0 && tu.tflash) tu.tflash.visible = false; }
    if (!tu.tracksBroken && S.tankette.position.x < -8) {
      S.tankette.position.x += dt * 2.2;
      S.tankette.position.y = DECK_TOP + Math.abs(Math.sin(t * 8)) * 0.025;
      if (tu.wheels) for (const w of tu.wheels) w.rotation.z -= dt * 7.5;
      if (S.gfxLevel !== 'low' && Math.random() < dt * 7) {
        spawnFireParticle(S.tankette.position.clone().add(new THREE.Vector3(-1.55, 1.22, 0.92)), 0x45474a, 1.4, 0.55);
      }
    } else {
      S.tankette.position.y = DECK_TOP;
    }
    if (tu.hp < tu.maxHp * 0.5 && S.gfxLevel !== 'low' && Math.random() < dt * 11) {
      spawnFireParticle(S.tankette.position.clone().add(new THREE.Vector3(-0.3, 1.45, 0)), tu.hp < tu.maxHp * 0.25 ? 0xff621c : 0x262422, 2.2, 0.95);
    }
    if (tu.turretPivot) {
      const dx = S.player.pos.x - S.tankette.position.x;
      const dz = S.player.pos.z - S.tankette.position.z;
      const desiredRot = Math.atan2(-dz, dx);
      let dRot = desiredRot - tu.turretPivot.rotation.y;
      while (dRot > Math.PI) dRot -= Math.PI * 2;
      while (dRot < -Math.PI) dRot += Math.PI * 2;
      tu.turretPivot.rotation.y += dRot * Math.min(1, dt * (tu.turretBroken ? 1.1 : 2.8));
    }
    if (!tu.visorBroken && tu.visor && tu.visor.material) {
      const pulse = Math.sin(t * 6) > 0 ? 1.55 : 1.15;
      tu.visor.material.color.setRGB(pulse, pulse * 0.45, pulse * 0.16);
    }
    tu.fireT -= dt;
    const baseCd = tu.turretBroken ? 5.2 : 3.2;
    if (tu.fireT <= 0 && tu.burst <= 0) {
      tu.burst = tu.turretBroken ? 2 : 4;
      tu.burstT = 0;
      tu.fireT = baseCd + Math.random() * 1.2;
    }
    if (tu.burst > 0) {
      tu.burstT -= dt;
      if (tu.burstT <= 0) {
        tu.burst--; tu.burstT = 0.15;
        tu.flashT = 0.06;
        tu.barrelRecoil = 0.28;
        tu.chassisPitch = 0.045;
        if (tu.tflash) tu.tflash.visible = true;
        const from = new THREE.Vector3();
        tu.tflash.updateWorldMatrix(true, false);
        tu.tflash.getWorldPosition(from);
        const tgt = S.player.pos.clone().add(new THREE.Vector3(0, -0.15, 0));
        const dirT = new THREE.Vector3().subVectors(tgt, from);
        const dT = dirT.length() || 1;
        dirT.divideScalar(dT);
        S.raycaster.set(from, dirT); S.raycaster.far = dT;
        const obs = S.raycaster.intersectObjects(S.worldColliders, false).filter(h => h.object.visible !== false);
        if (obs.length) {
          spawnPooledImpact(obs[0].point, 0xc8b896, 3);
          spawnPooledTracer(from, obs[0].point, 0xffaa44);
          noiseBurst(0.08, 0.14, 900, from);
        } else {
          const cov = (S.mgMounted ? 0.45 : (S.crouching ? 0.5 : 1.0)) * (tu.visorBroken ? 0.45 : 1.0);
          const hit = Math.random() < (0.34 * cov);
          const to = tgt.clone();
          if (!hit) { to.z += (Math.random() - 0.5) * 2.6; to.y += (Math.random() - 0.3) * 1.2; }
          spawnPooledTracer(from, to, 0xffaa44);
          noiseBurst(0.08, 0.16, 900, from);
          if (hit) applyPlayerDamage((6 + Math.random() * 4) * diff.enemyDmg, S.tankette.position);
        }
      }
    }
    if (tu.barrelRecoil > 0) tu.barrelRecoil = Math.max(0, tu.barrelRecoil - dt * 2.2);
    if (tu.chassisPitch > 0) tu.chassisPitch = Math.max(0, tu.chassisPitch - dt * 0.35);
    if (tu.barrelMesh) tu.barrelMesh.position.x = 1.18 - tu.barrelRecoil;
    if (tu.turretPivot) tu.turretPivot.rotation.z = tu.chassisPitch;
    S.tankette.rotation.z = -tu.chassisPitch * 0.45;
  }
}

export function getNearbyLiveEnemyGrenade(maxDist = 4.2) {
  if (!S.alive) return null;
  let best = null, bestD = maxDist;
  for (const g of S.enemyGrenades) {
    if (!g || g.life <= 0.20) continue;
    const d = g.mesh.position.distanceTo(S.player.pos);
    if (d < bestD) { bestD = d; best = g; }
  }
  return best;
}

export function tryThrowbackEnemyGrenade() {
  const g = getNearbyLiveEnemyGrenade(4.2);
  if (!g) return false;
  const idx = S.enemyGrenades.indexOf(g);
  if (idx >= 0) S.enemyGrenades.splice(idx, 1);
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(S.camera.quaternion);
  g.mesh.position.copy(S.player.pos).addScaledVector(dir, 0.7);
  S.grenadesList.push({
    mesh: g.mesh,
    vel: dir.multiplyScalar(19).add(new THREE.Vector3(0, 5.0, 0)),
    life: Math.max(1.15, g.life + 0.55),
    returned: true
  });
  S.throwAnim = 1.0;
  playGrenadeThrowback();
  addScore(75);
  unlockMedal('grenade_return');
  if (S.hooks.showMsg) S.hooks.showMsg('反手一击 · ¡GRANADA DEVUELTA! (+75)', 1.5);
  return true;
}
