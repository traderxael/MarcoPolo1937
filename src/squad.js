import * as THREE from 'three';
import { DECK_TOP, SQUAD_ORDERS, getChineseUnitForTheater } from './config.js';
import { $, S, addScore, unlockMedal } from './state.js';
import { fitModel, makeLiving, mat } from './world.js';
import { attachToBone, createAnimController, hasRiggedAnimations } from './anim.js';
import { noiseBurst, playChargeBugle, playRadioChirp, playReviveAlly } from './audio.js';
import { speakNarration } from './voice.js';
import { spawnPooledTracer } from './pools.js';

export function addChinese29thGear(parent) {
  const grp = new THREE.Group();
  const canvasMat = mat(0x7c765a, 0.92);
  const leatherMat = mat(0x4a311e, 0.72, 0.12);
  const darkIron = mat(0x282b2e, 0.48, 0.68);
  const brassMat = mat(0xc7a352, 0.38, 0.78);

  // Bandoleras cruzadas en X sobre el pecho (silueta característica del 29.º Ejército)
  for (const dir of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.78, 0.42), canvasMat);
    strap.position.set(0, 1.44, 0.02);
    strap.rotation.z = dir * 0.56;
    grp.add(strap);
  }
  for (const [px, py] of [[-0.14, 1.50], [0.14, 1.50], [-0.11, 1.26], [0.11, 1.26]]) {
    const pkt = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.09, 0.06), canvasMat);
    pkt.position.set(px, py, 0.22);
    grp.add(pkt);
  }

  // Cinturón de cuero + cartucheras Mauser frontales + cantimplora lateral
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.42), leatherMat);
  belt.position.set(0, 1.06, 0.01);
  grp.add(belt);
  for (const sx of [-0.17, 0.17]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.10), leatherMat);
    pouch.position.set(sx, 1.08, 0.22);
    grp.add(pouch);
  }
  const canteen = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.16, 8), mat(0x525740, 0.85));
  canteen.position.set(-0.34, 1.02, -0.04);
  canteen.rotation.z = 0.2;
  grp.add(canteen);

  // Vaina dorsal curva del Dadao + guarda en S + aro con cinta de seda roja (红绸)
  const scb = new THREE.Group();
  scb.position.set(-0.08, 1.38, -0.23);
  scb.rotation.set(0.18, 0.08, -0.58);
  const scabbard = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.92, 0.04), leatherMat);
  const chape = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.044), darkIron);
  chape.position.y = -0.42;
  const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.24, 0.042), mat(0x222428, 0.65, 0.35));
  hilt.position.y = 0.56;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.036, 0.055), darkIron);
  guard.position.y = 0.45;
  const ringPommel = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.009, 5, 10), brassMat);
  ringPommel.position.y = 0.70;
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.28, 0.014), mat(0xc9261d, 0.72));
  ribbon.position.set(0.03, 0.55, -0.025);
  ribbon.rotation.z = -0.35;
  scb.add(scabbard, chape, hilt, guard, ringPommel, ribbon);
  grp.add(scb);

  // Casco de acero M35 (para capítulos de Sihang / Shanghái y contraofensiva)
  const m35 = new THREE.Group();
  const m35Dome = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58), mat(0x4b5142, 0.68, 0.35));
  const m35Skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.255, 0.08, 10, 1, true), mat(0x4b5142, 0.68, 0.35));
  m35Skirt.position.y = -0.03;
  m35.add(m35Dome, m35Skirt);
  m35.position.set(0, 2.22, 0.01);
  m35.visible = (S.currentTheater === 'shanghai' || S.currentTheater === 'hunan' || S.wave >= 5);
  grp.add(m35);

  parent.add(grp);
  parent.userData.ribbonMesh = ribbon;
  parent.userData.m35Helmet = m35;
  return grp;
}

function buildProceduralDefender() {
  const g = new THREE.Group();
  const uni = mat(0x6d7758, 0.92);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.78, 0.30), uni);
  body.position.y = 0.96;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mat(0xb89572, 0.85));
  head.position.y = 1.54;
  g.add(body, head);
  return g;
}

export function applySquadModels() {
  const unit = getChineseUnitForTheater(S.currentTheater, S.wave);
  const srcModel = S.ASSETS[unit.assetKey] || S.ASSETS.chinese;
  const srcAnims = S.ASSET_ANIMS[unit.assetKey] || S.ASSET_ANIMS.chinese;
  const squadKey = `${unit.assetKey}:${S.currentTheater}:${S.wave}`;
  if (S.appliedSquadKey === squadKey && S.appliedSquadAsset === srcModel && S.defenders.length) return;
  S.appliedSquadKey = squadKey;
  S.appliedSquadAsset = srcModel;
  // Dispose previous defender instances cleanly when swapping theaters/historical units
  if (S.defenders.length) {
    for (const d of S.defenders) {
      if (d.animCtrl) d.animCtrl.dispose();
      if (d.living) d.living.dispose();
      if (d.s) S.scene.remove(d.s);
    }
    S.defenders.length = 0;
    for (let i = S.playerBoxes.length - 1; i >= 0; i--) {
      if (S.playerBoxes[i]?.isDefender) S.playerBoxes.splice(i, 1);
    }
  }

  const specs = [
    { x: 41, z:  3.5, fallen: false, advX: 19, advZ:  2.5 },
    { x: 29, z: -2.1, fallen: false, advX: 15, advZ: -2.1 },
    { x: 37, z: -3.7, fallen: true,  advX: 37, advZ: -3.7 }
  ];
  specs.forEach((spSpec, i) => {
    const wrap = new THREE.Group();
    let living = null, animCtrl = null, chRigged = false, soldierMesh = null;
    if (srcModel) {
      chRigged = hasRiggedAnimations(srcModel, srcAnims);
      soldierMesh = fitModel(srcModel, 1.78, { bottom: true, rotY: chRigged ? 0 : -0.38, tint: chRigged ? 0xffffff : 0x8a8d70, noCastShadow: true, clothMicroNormal: true });
      wrap.add(soldierMesh);
      if (chRigged) {
        animCtrl = createAnimController(soldierMesh, srcAnims);
      } else {
        living = makeLiving(soldierMesh, { rimColor: 0x8ec8ff, rimInt: 0.36 });
      }
    } else {
      wrap.add(buildProceduralDefender());
    }
    const upperRig = new THREE.Group();
    upperRig.position.y = chRigged ? 0.80 : 0.78;
    const gearOff = new THREE.Group();
    gearOff.position.y = chRigged ? -0.80 : -1.06;
    if (!chRigged) upperRig.scale.setScalar(0.74);
    upperRig.add(gearOff);
    wrap.add(upperRig);

    let riflePivot = null;
    if (!spSpec.fallen) {
      riflePivot = new THREE.Group();
      riflePivot.scale.setScalar(0.76);
      const rStk = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.11, 0.68), mat(0x5c3c22, 0.85));
      const rBbl = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.85, 6), mat(0x282b2e, 0.45, 0.78));
      rBbl.rotation.x = Math.PI / 2;
      rBbl.position.set(0, 0.03, 0.38);
      riflePivot.add(rStk, rBbl);

      if (chRigged && soldierMesh) {
        riflePivot.userData.boneAttached = Boolean(attachToBone(soldierMesh, 'RightHand', riflePivot, [0, -0.04, 0.14], [0.06, 0, 0]));
        if (!riflePivot.userData.boneAttached) { riflePivot.position.set(0.22, 1.02, 0.24); wrap.add(riflePivot); }
        if (unit.hasDadaoBack) {
          const scab = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.72, 0.024), mat(0x3a2618, 0.78));
          attachToBone(soldierMesh, 'Spine2', scab, [0.02, 0.04, -0.17], [0, 0, -0.42]);
          const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.012), mat(0xc9261d, 0.72));
          if (attachToBone(soldierMesh, 'Spine2', ribbon, [0.16, 0.24, -0.19], [0, 0, -0.35])) {
            wrap.userData.ribbonMesh = ribbon;
          }
        }
      } else {
        addChinese29thGear(gearOff);
        riflePivot.position.set(0.30, 1.32, 0.30);
        gearOff.add(riflePivot);
      }
    }
    const allyFlash = new THREE.Mesh(S.ENEMY_FLASH_GEO, S.ENEMY_FLASH_MAT);
    allyFlash.rotation.x = Math.PI / 2;
    allyFlash.position.set(0.24, 1.18, 0.82);
    allyFlash.visible = false;
    wrap.add(allyFlash);
    const sp = new THREE.Mesh(S.SHADOW_PROXY_GEO, S.SHADOW_PROXY_MAT);
    sp.position.y = 0.82; sp.castShadow = !spSpec.fallen;
    wrap.add(sp);

    wrap.position.set(spSpec.x, DECK_TOP, spSpec.z);
    wrap.rotation.y = -Math.PI / 2;
    if (spSpec.fallen) {
      wrap.rotation.z = Math.PI / 2;
      wrap.position.y = DECK_TOP + 0.35;
    }
    S.scene.add(wrap);
    const col = { minX: spSpec.x - 0.7, maxX: spSpec.x + 0.7, minZ: spSpec.z - 0.7, maxZ: spSpec.z + 0.7, topY: Infinity, isDefender: true };
    S.playerBoxes.push(col);
    S.defenders.push({
      s: wrap,
      upperRig,
      gearOff,
      riflePivot,
      living,
      animCtrl,
      flash: allyFlash,
      fallen: spSpec.fallen,
      callsign: i === 0 ? 'Cabo Liu' : (i === 1 ? 'Sdo. Zhang' : 'Caído'),
      hp: spSpec.fallen ? 0 : 100,
      maxHp: 100,
      downed: false,
      bleedTimer: 0,
      reviveBoostTimer: 0,
      baseYaw: wrap.rotation.y,
      homeX: spSpec.x,
      homeZ: spSpec.z,
      advX: spSpec.advX,
      advZ: spSpec.advZ,
      phase: i * 2.1,
      fireT: 1.0 + Math.random() * 1.2,
      fireAnim: 0,
      col
    });
  });
}

export function setDefenderPos(d, x, z) {
  if (!d) return;
  d.s.position.set(x, DECK_TOP, z);
  d.homeX = x; d.homeZ = z;
  if (d.col) {
    d.col.minX = x - 0.7; d.col.maxX = x + 0.7;
    d.col.minZ = z - 0.7; d.col.maxZ = z + 0.7;
  }
}

export function resetSquadHealth() {
  for (let i = 0; i < S.defenders.length; i++) {
    const d = S.defenders[i];
    if (!d || d.fallen) continue;
    d.hp = d.maxHp || 100;
    d.downed = false;
    d.bleedTimer = 0;
    d.reviveBoostTimer = 0;
    d.s.scale.set(1, 1, 1);
  }
  syncSquadStatusUI();
}

export function syncSquadStatusUI() {
  for (let i = 0; i < 2; i++) {
    const d = S.defenders[i];
    if (!d) continue;
    const hp = d.downed ? 0 : Math.max(0, Math.min(100, Math.round(d.hp ?? 100)));
    const stTxt = d.downed ? `[E] ${Math.ceil(d.bleedTimer || 0)}s` : ((d.reviveBoostTimer || 0) > 0 ? '★' : `${hp}`);
    const key = `${hp}|${d.downed ? 1 : 0}|${stTxt}`;
    if (d._lastUiKey === key) continue;
    d._lastUiKey = key;
    const row = $(`allyRow${i}`);
    const bar = $(`allyHp${i}`);
    const st = $(`allyState${i}`);
    if (!row || !bar || !st) continue;
    bar.value = hp;
    row.classList.toggle('downed', Boolean(d.downed));
    row.classList.toggle('boosted', !d.downed && (d.reviveBoostTimer || 0) > 0);
    st.textContent = stTxt;
  }
}

export function damageSquadmate(d, amount = 12) {
  if (!d || d.fallen || d.downed || !S.alive) return false;
  d.hp = Math.max(0, (d.hp ?? 100) - amount);
  if (d.hp <= 0) {
    d.hp = 0;
    d.downed = true;
    d.bleedTimer = 22.0;
    d.reviveBoostTimer = 0;
    d.s.scale.set(1, 0.68, 1);
    if (S.hooks.showMsg) S.hooks.showMsg(`¡${(d.callsign || 'ALIADO').toUpperCase()} HERIDO! PULSA [E] CERCA PARA REANIMAR`, 2.0);
  }
  syncSquadStatusUI();
  return true;
}

export function getNearbyDownedAlly(maxDist = 3.6) {
  if (!S.alive) return null;
  let best = null, bestD = maxDist;
  for (const d of S.defenders) {
    if (!d || d.fallen || !d.downed || d.s.visible === false) continue;
    const dist = Math.hypot(S.player.pos.x - d.s.position.x, S.player.pos.z - d.s.position.z);
    if (dist < bestD) { bestD = dist; best = d; }
  }
  return best;
}

export function tryReviveSquadmate() {
  const d = getNearbyDownedAlly(3.6);
  if (!d) return false;
  d.hp = d.maxHp || 100;
  d.downed = false;
  d.bleedTimer = 0;
  d.reviveBoostTimer = 12.0;
  d.s.scale.set(1, 1, 1);
  S.healAnim = 1.0;
  playReviveAlly();
  addScore(100);
  unlockMedal('combat_medic');
  if (S.hooks.showMsg) S.hooks.showMsg(`¡${(d.callsign || 'ALIADO').toUpperCase()} REANIMADO! FUEGO REFORZADO (+100)`, 1.8);
  syncSquadStatusUI();
  return true;
}

export function resetSquadPositions() {
  if (S.defenders[0]) setDefenderPos(S.defenders[0], 41, 3.5);
  if (S.defenders[1]) setDefenderPos(S.defenders[1], 29, -2.1);
  resetSquadHealth();
}

export function setSquadAnchors(a0, a1, showFallen = true) {
  if (S.defenders[0] && a0) {
    S.defenders[0].s.visible = true;
    S.defenders[0].homeX = a0[0]; S.defenders[0].homeZ = a0[1];
    S.defenders[0].advX = Math.max(-36, a0[0] - 18); S.defenders[0].advZ = a0[1];
    if (S.currentTheater !== 'bridge' && Math.hypot(S.defenders[0].s.position.x - a0[0], S.defenders[0].s.position.z - a0[1]) > 24) {
      setDefenderPos(S.defenders[0], a0[0], a0[1]);
    }
  }
  if (S.defenders[1] && a1) {
    S.defenders[1].s.visible = true;
    S.defenders[1].homeX = a1[0]; S.defenders[1].homeZ = a1[1];
    S.defenders[1].advX = Math.max(-36, a1[0] - 18); S.defenders[1].advZ = a1[1];
    if (S.currentTheater !== 'bridge' && Math.hypot(S.defenders[1].s.position.x - a1[0], S.defenders[1].s.position.z - a1[1]) > 24) {
      setDefenderPos(S.defenders[1], a1[0], a1[1]);
    }
  }
  if (S.defenders[2]) S.defenders[2].s.visible = showFallen;
}

export function setSquadOrder(order) {
  if (!SQUAD_ORDERS[order]) return;
  S.squadOrder = order;
  const info = SQUAD_ORDERS[order];
  if ($('squadHud')) $('squadHud').textContent = `ESCUADRÓN [T]: ${info.label}`;
  document.querySelectorAll('#squadButtons .swBtn').forEach(btn => {
    const active = btn.dataset.order === order;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  if (order === 'advance') playChargeBugle();
  else playRadioChirp();
  const squadLines = {
    cover: '¡Recibido! Tomando cobertura tras los sacos de arena.',
    advance: '¡A la carga! Avanzando por el puente, cubridnos.',
    hold: '¡Entendido! Mantendremos la posición a toda costa.',
    focus: '¡Fuego concentrado sobre el objetivo prioritario!'
  };
  if (!S.cinematic) speakNarration(`squad_${order}`, squadLines[order] || info.label, { priority: 'radio', rate: 1.04 });
  if (S.hooks.showMsg) S.hooks.showMsg(`${info.zh} · ESCUADRÓN: ${info.label.toUpperCase()}`, 1.4);
  if (S.hooks.toggleSquadWheel) S.hooks.toggleSquadWheel(false);
}

function pickAllyTarget(d, order) {
  let best = null;
  let bestScore = -1e9;
  for (const e of S.enemies) {
    if (e.userData.dead) continue;
    const dist = d.s.position.distanceTo(e.position);
    if (dist > 78) continue;
    let sc = 100 - dist;
    if (order === 'focus') {
      const r = e.userData.role;
      if (r === 'mortar') sc += 60;
      else if (r === 'grenadier') sc += 45;
      else if (r === 'officer') sc += 40;
      else if (r === 'sniper') sc += 30;
    }
    if (sc > bestScore) { bestScore = sc; best = e; }
  }
  return best;
}

export function updateSquad(dt, t) {
  const ordSpec = SQUAD_ORDERS[S.squadOrder] || SQUAD_ORDERS.cover;
  const squadActive = S.alive && !S.paused && !S.cinematic && !S.shopOpen && !S.tacticalBrief && !S.inventoryOpen;

  for (const d of S.defenders) {
    if (!d.living && !d.animCtrl) continue;
    if (d.living) d.living.time(t + d.phase);
    if (d.fallen) {
      if (d.living) d.living.set(0, 0, 0, 1);
      if (d.animCtrl) { d.animCtrl.fadeTo('death', 0.1, false); d.animCtrl.update(dt); }
      continue;
    }
    if (d.downed) {
      if (squadActive) d.bleedTimer = Math.max(0, (d.bleedTimer || 0) - dt);
      if (d.flash) d.flash.visible = false;
      if (d.living) d.living.set(0, 0, 0.35, 0.45, { crouch: 1 });
      if (d.animCtrl) { d.animCtrl.fadeTo('hit', 0.15, false); d.animCtrl.update(dt); }
      if (d.bleedTimer <= 0) {
        d.hp = 50;
        d.downed = false;
        d.s.scale.set(1, 1, 1);
        if (S.hooks.showMsg) S.hooks.showMsg(`${(d.callsign || 'Aliado')} se incorpora al combate`, 1.4);
      }
      continue;
    }
    if (squadActive && (d.reviveBoostTimer || 0) > 0) d.reviveBoostTimer = Math.max(0, d.reviveBoostTimer - dt);
    const fireInterval = ordSpec.fireRate * ((d.reviveBoostTimer || 0) > 0 ? 0.55 : 1.0);

    // Move smoothly toward target formation XZ
    const tx = (S.squadOrder === 'advance') ? d.advX : (S.squadOrder === 'hold' ? Math.max(29, d.homeX) : d.homeX);
    const tz = (S.squadOrder === 'advance') ? d.advZ : d.homeZ;
    const dx = tx - d.s.position.x, dz = tz - d.s.position.z;
    const distToGoal = Math.hypot(dx, dz);
    let moving = false;
    if (squadActive && distToGoal > 0.15) {
      moving = true;
      const step = Math.min(distToGoal, dt * 3.1);
      d.s.position.x += (dx / distToGoal) * step;
      d.s.position.z += (dz / distToGoal) * step;
      if (d.col) {
        d.col.minX = d.s.position.x - 0.7; d.col.maxX = d.s.position.x + 0.7;
        d.col.minZ = d.s.position.z - 0.7; d.col.maxZ = d.s.position.z + 0.7;
      }
    }

    d.fireAnim = Math.max(0, d.fireAnim - dt);
    if (d.flash) d.flash.visible = d.fireAnim > 0.16;
    const rib = d.gearOff?.userData?.ribbonMesh || d.s.userData.ribbonMesh;
    if (rib) {
      rib.rotation.z = -0.35 + Math.sin(t * 7.2 + d.phase) * 0.24;
      rib.rotation.x = Math.cos(t * 5.4 + d.phase) * 0.14;
    }
    const m35 = d.gearOff?.userData?.m35Helmet || d.s.userData.m35Helmet;
    if (m35) {
      m35.visible = (S.currentTheater === 'shanghai' || S.currentTheater === 'hunan' || S.wave >= 5);
    }
    if (d.upperRig && !d.animCtrl) {
      const stride = Math.sin((t + d.phase) * 8.5);
      const coverDuck = (S.squadOrder === 'cover' && !moving) ? 1 : 0;
      d.upperRig.position.y = (coverDuck ? 0.62 : 0.78) + Math.abs(stride) * 0.04 * (moving ? 1 : 0);
      d.upperRig.rotation.y = stride * 0.10 * (moving ? 1 : 0);
      d.upperRig.rotation.x = -d.fireAnim * 0.30;
    }
    if (d.riflePivot && !d.riflePivot.userData.boneAttached) {
      d.riflePivot.position.z = 0.30 - d.fireAnim * 0.16;
      d.riflePivot.rotation.x = -d.fireAnim * 0.22;
    }
    let target = null;
    if (squadActive) target = pickAllyTarget(d, S.squadOrder);

    if (target) {
      const desiredYaw = Math.atan2(target.position.x - d.s.position.x, target.position.z - d.s.position.z);
      let diff = desiredYaw - d.s.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      d.s.rotation.y += diff * Math.min(1, dt * 4);
      if (d.living) d.living.set(moving ? 0.9 : 0, 0.9 + d.fireAnim * 1.2, 0, 0, { fire: d.fireAnim * 2.6, crouch: S.squadOrder === 'cover' && !moving ? 0.55 : 0 });
      if (d.animCtrl) {
        if (d.fireAnim > 0.1 && d.animCtrl.has('fire')) d.animCtrl.playOnce('fire', 0.05, 0.2);
        else d.animCtrl.fadeTo(moving ? 'walk' : 'aim', 0.14);
        d.animCtrl.update(dt);
      }
      d.fireT -= dt;
      if (d.fireT <= 0 && !S.cinematic) {
        d.fireT = fireInterval + Math.random() * 0.9;
        d.fireAnim = 0.25;
        const from = d.s.position.clone(); from.y += 1.22;
        from.x += Math.sin(d.s.rotation.y) * 0.65;
        from.z += Math.cos(d.s.rotation.y) * 0.65;
        const to = target.position.clone();
        to.y += 1.05 + (Math.random() - 0.5) * 0.32;
        to.z += (Math.random() - 0.5) * 0.5;
        spawnPooledTracer(from, to, 0xffe48a);
        noiseBurst(0.1, 0.1, 1600, d.s.position);
        target.userData.hp -= (S.squadOrder === 'focus' ? 20 : 16);
        target.userData.hitT = 0.2;
        if (S.squadOrder === 'cover' || S.squadOrder === 'focus') target.userData.suppressT = 1.2;
        if (target.userData.hp <= 0 && S.hooks.killEnemy) {
          S.hooks.killEnemy(target, false, { isAlly: true });
        }
      }
    } else if (squadActive && S.squadOrder === 'focus' && S.tankette && !S.tankette.userData.dead) {
      const desiredYaw = Math.atan2(S.tankette.position.x - d.s.position.x, S.tankette.position.z - d.s.position.z);
      let diff = desiredYaw - d.s.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      d.s.rotation.y += diff * Math.min(1, dt * 4);
      if (d.living) d.living.set(moving ? 0.9 : 0, 0.95, 0, 0);
      if (d.animCtrl) {
        d.animCtrl.fadeTo(moving ? 'walk' : 'aim', 0.14);
        d.animCtrl.update(dt);
      }
      d.fireT -= dt;
      if (d.fireT <= 0 && !S.cinematic) {
        d.fireT = fireInterval + Math.random();
        d.fireAnim = 0.25;
        const from = d.s.position.clone(); from.y += 1.22;
        const to = S.tankette.position.clone().add(new THREE.Vector3(0, 0.95, (Math.random() - 0.5) * 0.8));
        spawnPooledTracer(from, to, 0xffe48a);
        noiseBurst(0.1, 0.1, 1600, d.s.position);
        if (S.hooks.damageTankette) S.hooks.damageTankette(10, false, to, '29.º Ejército', null, 'hull');
      }
    } else {
      if (d.living) d.living.set(moving ? 0.9 : 0, 0, 0, 0);
      if (d.animCtrl) {
        d.animCtrl.fadeTo(moving ? 'walk' : 'idle', 0.16);
        d.animCtrl.update(dt);
      }
      d.s.rotation.y = d.baseYaw + Math.sin(t * 0.65 + d.phase) * 0.14;
    }
  }
  syncSquadStatusUI();
}
