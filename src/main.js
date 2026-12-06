import * as THREE from 'three';
import {
  CAMPAIGN_MISSIONS, CHAPTER_TITLES, CINE_SCRIPTS, DECK_TOP, DIFFS, MID_WAVE_RADIOS,
  SQUAD_ORDERS, WAVE_BANNERS, WAVE_RADIOS, WAVES, WEAPONS
} from './config.js';
import { $, S, addScore, loadRecords, saveRecords, unlockMedal } from './state.js';
import { clearPools, spawnFireParticle, updatePools } from './pools.js';
import { clearPhysicsBodies, updatePhysics } from './physics.js';
import { speakNarration, stopNarration } from './voice.js';
import {
  activateTheater, applyWorldModels, damageSandbagCluster, getFloorY, initWorld,
  resetWorldProps, resolvePlayerCollision, setChapterAtmosphere, updateWorld
} from './world.js';
import {
  initAudio, noiseBurst, playFootstep, playHeartbeat, playReloadStage, playWaveHorn, setAudioSuspended, syncAmbientVolume,
  toggleMute, tone, updateAudioListener, updateMusic
} from './audio.js';
import {
  applySquadModels, damageSquadmate, getNearbyDownedAlly, resetSquadHealth, resetSquadPositions,
  setDefenderPos, setSquadAnchors, setSquadOrder, tryReviveSquadmate, updateSquad
} from './squad.js';
import {
  applyPlayerDamage, applyWeaponModels, buildPlayerAvatar, buildViewModels, callAlliedMortar, detonateBarrel,
  fireMG, setupPlayerAvatarMesh, shoot, spawnArtilleryBlast, startReload, switchWeapon, throwGrenade,
  throwMolotov, toggleMountMG, triggerParryOrHeavy, triggerQuickBayonet, triggerStreakBarrage,
  tryUseSupply, updateWeapons, useBandage
} from './weapons.js';
import {
  damageTankette, getNearbyLiveEnemyGrenade, killEnemy, makeEnemy, spawnEnemy, spawnTankette,
  tryThrowbackEnemyGrenade, updateEnemies
} from './enemies.js';
import {
  addKillfeedEntry, clearDamageNumbers, clearKillfeed, closeShop, closeTacticalBriefing,
  drawRadar, flashDamage, flashHitmarker, getCrosshairState, initTouchControls, isTouchActive,
  openShop, registerPlayerKill, renderAllMedals, renderStats, renderTacticalMap,
  showDirDamage, showMedalToast, showMsg, showRadio, showTacticalBriefing, showWaveBanner,
  spawnDamageNumber, syncTouchControlsVisibility, toggleSquadWheel, updateCompass, updateCrosshair,
  updateDamageNumbers, updateGrenadeIndicator, updateHUD, updateKillfeedAndStreak, updateLockHint,
  updateRecordBanner
} from './hud.js';
import {
  clearLootDrops, closeInventory, dropTanketteLoot, getInventoryUsedSlots,
  getNearestLootDrop, grantSupplyCrateLoot, initInventoryUI, maybeDropEnemyLoot,
  openInventory, resetInventory, spawnLootDrop, syncInventoryBadge, toggleInventory,
  tryCollectNearbyLoot, updateLootDrops, useInventoryItem
} from './inventory.js';
import {
  clearStorySetPieces, damageStoryTarget, getStoryInteractPrompt, renderObjectiveHud,
  showStorySubtitle, startStoryMission, tryStoryInteract, updateObjectiveMarker, updateStory
} from './story.js';
import { ensureChapterAssets, ensureCinematicScene, ensureCoreAssets, loadManifest, scheduleCorePreload } from './assets.js';
import { closeModal, openModal } from './modal.js';

// ---------- boot world & systems ----------
let worldReady = false;

function showWebGLFallback(error) {
  console.error('WebGL no disponible:', error);
  if ($('loading')) $('loading').classList.add('hidden');
  if ($('bootStatus')) $('bootStatus').textContent = 'WebGL no está disponible. Consulta la crónica o reintenta.';
  setStartControlsEnabled(false);
  openModal($('webglFallback'), $('webglRetryBtn'));
}

try {
  initWorld();
  buildViewModels();
  buildPlayerAvatar();
  worldReady = true;
} catch (error) {
  showWebGLFallback(error);
}

if (worldReady) {
  initTouchControls();
  initInventoryUI();
}

// Register cross-module hooks (eliminates circular imports)
Object.assign(S.hooks, {
  spawnArtilleryBlast,
  setChapterAtmosphere,
  killEnemy,
  damageTankette,
  spawnEnemy,
  spawnTankette,
  activateTheater,
  refreshChineseUnit: () => { setupPlayerAvatarMesh(); applySquadModels(); updateHUD(); },
  setSquadAnchors,
  damageSquadmate,
  tryReviveSquadmate,
  tryThrowbackEnemyGrenade,
  triggerStreakBarrage,
  startWave,
  transitionToChapter,
  victory,
  showTacticalBriefing,
  damageStoryTarget,
  tryStoryInteract,
  showMsg,
  showRadio,
  showWaveBanner,
  flashHitmarker,
  flashDamage,
  showDirDamage,
  spawnDamageNumber,
  addKillfeedEntry,
  registerPlayerKill,
  updateHUD,
  updateRecordBanner,
  renderAllMedals,
  showMedalToast,
  toggleSquadWheel,
  switchWeapon,
  openInventory,
  closeInventory,
  toggleInventory,
  isTouchActive,
  syncTouchControlsVisibility,
  updateLockHint,
  maybeDropEnemyLoot,
  dropTanketteLoot,
  grantSupplyCrateLoot,
  tryCollectNearbyLoot,
  lockPointer,
  triggerJump,
  startReload,
  throwGrenade,
  throwMolotov,
  useBandage,
  callAlliedMortar,
  toggleMountMG,
  toggleCameraMode,
  tryUseSupply,
  shoot,
  pauseGame,
  applyLoadedAssets: applyLoadedModels,
  die
});

// ---------- lock / camera / jump / graphics ----------
export function lockPointer() {
  if (isTouchActive()) return;
  const el = S.renderer.domElement;
  if (!el || document.pointerLockElement === el) return;
  try {
    const res = el.requestPointerLock({ unadjustedMovement: true });
    if (res && typeof res.catch === 'function') {
      res.catch(() => {
        try {
          const p2 = el.requestPointerLock();
          if (p2 && p2.catch) p2.catch(() => { });
        } catch { }
      });
    }
  } catch {
    try {
      const p2 = el.requestPointerLock();
      if (p2 && p2.catch) p2.catch(() => { });
    } catch { }
  }
}

function toggleCameraMode() {
  if (!S.alive || S.paused || S.cinematic || S.mgMounted || S.shopOpen || S.tacticalBrief || S.inventoryOpen) return;
  S.thirdPerson = !S.thirdPerson;
  S.playerAvatar.position.set(S.player.pos.x, S.player.feetY, S.player.pos.z);
  S.playerAvatar.rotation.y = S.yaw + Math.PI;
  if ($('camTag')) $('camTag').textContent = S.thirdPerson ? '[3.ª PERSONA · V]' : '[1.ª PERSONA · V]';
  showMsg(S.thirdPerson ? 'CÁMARA 3.ª PERSONA (HOMBRO)' : 'CÁMARA 1.ª PERSONA', 1.1);
}

function triggerJump() {
  if (!S.alive || S.paused || S.cinematic || S.mgMounted || S.shopOpen || S.tacticalBrief || S.inventoryOpen) return;
  if (S.player.onGround) {
    if (S.crouching) {
      S.crouching = false;
      if ($('crouchTag')) $('crouchTag').textContent = '';
    }
    S.player.velY = 7.6;
    S.player.onGround = false;
    S.jumpBuffer = 0;
    tone(185, 0.06, 0.08, 'sine', 260);
  } else {
    S.jumpBuffer = 0.12;
  }
}

function applyPixelSize() {
  if (!S.renderer) return;
  const baseCap = S.gfxLevel === 'low' ? 1.0 : (S.gfxLevel === 'high' ? 1.8 : 1.35);
  const pr = Math.max(0.65, Math.min(window.devicePixelRatio, baseCap) * S.drsScale);
  S.renderer.setPixelRatio(pr);
  S.renderer.setSize(window.innerWidth, window.innerHeight);
  if (S.postFX) S.postFX.resize(window.innerWidth, window.innerHeight, pr);
}

function applyGraphics(level) {
  if (!S.renderer) return;
  S.gfxLevel = level;
  S.drsScale = 1.0;
  const setShadowSize = (sz) => {
    if (S.moonLight.shadow.mapSize.width !== sz) {
      S.moonLight.shadow.mapSize.set(sz, sz);
      if (S.moonLight.shadow.map) { S.moonLight.shadow.map.dispose(); S.moonLight.shadow.map = null; }
    }
  };
  const setLionLod = (dist) => {
    for (const l of S.lionGroups) {
      const lod = l.children[0];
      if (lod && lod.isLOD && lod.levels[1]) lod.levels[1].distance = dist;
    }
  };
  if (level === 'low') {
    S.renderer.shadowMap.enabled = false;
    S.moonLight.castShadow = false;
    setLionLod(10);
  } else if (level === 'high') {
    S.renderer.shadowMap.enabled = true;
    S.moonLight.castShadow = true;
    setShadowSize(1024);
    setLionLod(26);
  } else {
    S.renderer.shadowMap.enabled = true;
    S.moonLight.castShadow = true;
    setShadowSize(512);
    setLionLod(15);
  }
  applyPixelSize();
  if (S.postFX) S.postFX.setQuality(level);
  if (S.rainPoints) S.rainPoints.visible = (S.rainActive && S.gfxLevel !== 'low');
  if (S.skyTheatre) S.skyTheatre.grp.visible = (level !== 'low');
}

// ---------- input: keyboard, mouse, pointer lock & gamepad ----------
const gpPrev = {};

addEventListener('keydown', e => {
  S.keys[e.code] = true;
  if (S.cinematic) {
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); endCinematic(); }
    return;
  }
  if (S.tacticalBrief) {
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); closeTacticalBriefing(); }
    return;
  }
  if (S.inventoryOpen) {
    if (e.code === 'KeyI') { e.preventDefault(); if (!e.repeat) closeInventory(true); }
    return;
  }
  if ($('codex')?.open) return;
  if (S.squadWheelOpen) {
    if (e.code === 'Digit1') { setSquadOrder('cover'); return; }
    if (e.code === 'Digit2') { setSquadOrder('advance'); return; }
    if (e.code === 'Digit3') { setSquadOrder('hold'); return; }
    if (e.code === 'Digit4') { setSquadOrder('focus'); return; }
    if (e.code === 'KeyT' || e.code === 'Escape') { e.preventDefault(); if (!e.repeat) toggleSquadWheel(false); return; }
  }
  if (document.querySelector('dialog[open]')) return;
  if (e.code === 'KeyI' && S.alive && !S.paused && !S.cinematic && !S.shopOpen && !S.tacticalBrief) {
    e.preventDefault();
    if (!e.repeat) openInventory();
    return;
  }
  if (e.code === 'Escape' && S.alive && !S.paused && !S.cinematic && !S.shopOpen && !S.inventoryOpen && (performance.now() - (S.invClosedAt || 0)) > 120 && document.pointerLockElement !== S.renderer.domElement && !e.repeat) {
    pauseGame();
    return;
  }
  if (e.code === 'Space' && S.alive && !S.paused && !S.shopOpen) {
    e.preventDefault();
    if (!e.repeat) triggerJump();
    return;
  }
  if (e.code === 'KeyV' && !e.repeat) toggleCameraMode();
  if (e.code === 'KeyT' && !e.repeat) toggleSquadWheel();
  if (e.code === 'Digit1' && !S.mgMounted) switchWeapon('rifle');
  if (e.code === 'Digit2' && !S.mgMounted) switchWeapon('pistol');
  if (e.code === 'Digit3' && !S.mgMounted) switchWeapon('sword');
  if (e.code === 'Digit4' && !S.mgMounted) switchWeapon('mp18');
  if (e.code === 'KeyR' && !S.mgMounted) startReload();
  if (e.code === 'KeyQ' && S.alive && !S.paused && !S.mgMounted && !e.repeat) {
    if (S.mouseDownRight && !WEAPONS[S.current].melee) return;
    if (S.current === 'sword') triggerParryOrHeavy();
    else if (!WEAPONS[S.current].melee && S.reloadTimer <= 0) S.aiming = !S.aiming;
  }
  if (e.code === 'KeyZ' && S.alive && !S.paused && !S.mgMounted && !e.repeat) {
    S.leanToggle = S.leanToggle === -1 ? 0 : -1;
  }
  if (e.code === 'KeyC' && S.alive && !S.paused && !S.mgMounted && !e.repeat) {
    S.crouching = !S.crouching;
    if ($('crouchTag')) $('crouchTag').textContent = S.crouching ? '[AGACHADO]' : '';
  }
  if (e.code === 'KeyM' && !e.repeat) toggleMute();
  if (e.code === 'KeyE' && S.alive && !S.paused && !e.repeat) {
    if (getNearbyLiveEnemyGrenade(4.2)) tryThrowbackEnemyGrenade();
    else if (!(S.mouseDownRight && !S.mgMounted && !WEAPONS[S.current].melee)) tryUseSupply();
  }
  if (e.code === 'KeyG' && S.alive && !S.paused && !e.repeat) throwGrenade();
  if (e.code === 'KeyX' && S.alive && !S.paused && !e.repeat) throwMolotov();
  if (e.code === 'KeyH' && S.alive && !S.paused && !e.repeat) useBandage();
  if ((e.code === 'KeyB' || e.code === 'Digit5') && S.alive && !S.paused && !e.repeat) callAlliedMortar();
  if (e.code === 'KeyF' && S.alive && !S.paused && !e.repeat) {
    if (!toggleMountMG()) triggerQuickBayonet();
  }
});

addEventListener('keyup', e => { S.keys[e.code] = false; });
addEventListener('blur', () => {
  for (const k in S.keys) S.keys[k] = false;
  S.mouseDownLeft = false; S.mouseDownRight = false; S.gpFiring = false; S.touchFiring = false; S.aiming = false; S.leanToggle = 0;
});
addEventListener('contextmenu', e => e.preventDefault());

addEventListener('mousemove', e => {
  if (S.cinematic || !S.alive || S.paused || S.shopOpen || S.tacticalBrief || S.squadWheelOpen || S.inventoryOpen) return;
  if (document.pointerLockElement !== S.renderer.domElement) return;
  const rawX = e.movementX || 0;
  const rawY = e.movementY || 0;
  if ((performance.now() - S.plLockTime) < 180 && Math.hypot(rawX, rawY) > 45) return;
  if (Math.abs(rawX) > 520 || Math.abs(rawY) > 520) return;
  const dx = Math.max(-180, Math.min(180, rawX));
  const dy = Math.max(-180, Math.min(180, rawY));
  const sensMult = S.aiming ? 0.62 : 1.0;
  const step = 0.0019 * S.mouseSens * sensMult;
  S.targetYaw -= dx * step;
  S.targetPitch -= dy * step;
  const swayGain = S.aiming ? 0.00018 : 0.00042;
  S.vmSwayX = Math.max(-0.032, Math.min(0.032, (S.vmSwayX || 0) - dx * swayGain));
  S.vmSwayY = Math.max(-0.028, Math.min(0.028, (S.vmSwayY || 0) + dy * swayGain));
  if (S.mgMounted) {
    S.targetYaw = Math.max(Math.PI / 2 - 0.85, Math.min(Math.PI / 2 + 0.85, S.targetYaw));
    S.targetPitch = Math.max(-0.35, Math.min(0.35, S.targetPitch));
  } else {
    S.targetPitch = Math.max(-1.35, Math.min(1.35, S.targetPitch));
  }
});

addEventListener('mousedown', e => {
  if (S.cinematic || !S.alive || S.paused || S.shopOpen || S.tacticalBrief || S.squadWheelOpen || S.inventoryOpen) return;
  if (isTouchActive()) return;
  if (document.pointerLockElement !== S.renderer.domElement) {
    if (e.target === S.renderer.domElement || e.target === document.body) lockPointer();
    return;
  }
  if (e.button === 0) { S.mouseDownLeft = true; if (!S.mgMounted) shoot(); }
  if (e.button === 2 && !S.mgMounted) {
    S.mouseDownRight = true;
    if (S.current === 'sword') triggerParryOrHeavy();
    else if (!WEAPONS[S.current].melee && S.reloadTimer <= 0) S.aiming = true;
  }
});

addEventListener('mouseup', e => {
  if (e.button === 0) S.mouseDownLeft = false;
  if (e.button === 2) { S.mouseDownRight = false; S.aiming = false; }
});

addEventListener('wheel', e => {
  if (!S.alive || S.paused || S.cinematic || S.mgMounted || S.inventoryOpen || document.pointerLockElement !== S.renderer.domElement) return;
  const order = S.mp18Owned ? ['rifle', 'pistol', 'sword', 'mp18'] : ['rifle', 'pistol', 'sword'];
  const step = e.deltaY > 0 ? 1 : (order.length - 1);
  const idx = (order.indexOf(S.current) + step) % order.length;
  switchWeapon(order[idx]);
});

document.addEventListener('pointerlockchange', () => {
  const locked = (document.pointerLockElement === S.renderer.domElement);
  S.mouseDownLeft = false;
  if (locked) {
    S.hadPointerLock = true;
    S.plLockTime = performance.now();
  } else {
    if (S.hadPointerLock && S.alive && !S.paused && !S.cinematic && !S.shopOpen && !S.tacticalBrief && !S.squadWheelOpen && !S.inventoryOpen && !isTouchActive()) pauseGame();
    S.hadPointerLock = false;
  }
  updateLockHint();
});

document.addEventListener('pointerlockerror', () => {
  S.hadPointerLock = false;
  updateLockHint();
});

addEventListener('resize', () => {
  if (!S.renderer || !S.camera) return;
  S.camera.aspect = window.innerWidth / window.innerHeight;
  S.camera.updateProjectionMatrix();
  applyPixelSize();
  syncTouchControlsVisibility();
});

function pollGamepad(dt) {
  if (!navigator.getGamepads) { S.gpFiring = false; return; }
  const pads = navigator.getGamepads();
  const gp = pads && pads[0];
  if (!gp) { S.gpFiring = false; return; }
  const edge = (idx) => {
    const down = !!(gp.buttons[idx] && gp.buttons[idx].pressed);
    const hit = down && !gpPrev[idx];
    gpPrev[idx] = down;
    return hit;
  };
  if (S.cinematic) { S.gpFiring = false; if (edge(0) || edge(9)) endCinematic(); return; }
  if (edge(8)) { S.gpFiring = false; if (S.alive && !S.paused && !S.shopOpen && !S.tacticalBrief) toggleInventory(); return; }
  if (edge(9)) { S.gpFiring = false; if (S.inventoryOpen) closeInventory(true); else if (S.paused) resumeGame(); else if (S.alive) pauseGame(); return; }
  if (!S.alive || S.paused || S.shopOpen || S.tacticalBrief || S.inventoryOpen) { S.gpFiring = false; return; }

  const dz = v => Math.abs(v) < 0.16 ? 0 : v;
  const lx = dz(gp.axes[0] || 0), ly = dz(gp.axes[1] || 0);
  const rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
  if (rx || ry) {
    const sm = S.aiming ? 0.62 : 1.0;
    S.targetYaw -= rx * 2.2 * S.mouseSens * sm * dt;
    S.targetPitch -= ry * 1.7 * S.mouseSens * sm * dt;
    if (S.mgMounted) {
      S.targetYaw = Math.max(Math.PI / 2 - 0.85, Math.min(Math.PI / 2 + 0.85, S.targetYaw));
      S.targetPitch = Math.max(-0.35, Math.min(0.35, S.targetPitch));
    } else {
      S.targetPitch = Math.max(-1.35, Math.min(1.35, S.targetPitch));
    }
  }
  if (!S.mgMounted && (lx || ly)) {
    const sp = S.crouching ? 4.2 : ((gp.buttons[10] && gp.buttons[10].pressed && !S.aiming) ? 11 : 6.6);
    _tmpFwd.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
    _tmpRight.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
    _tmpMove.set(0, 0, 0).addScaledVector(_tmpFwd, -ly).addScaledVector(_tmpRight, lx);
    if (_tmpMove.lengthSq() > 0) {
      _tmpMove.normalize().multiplyScalar(sp * dt);
      resolvePlayerCollision(S.player.pos.x + _tmpMove.x, S.player.pos.z + _tmpMove.z);
    }
  }
  const r2 = Boolean(gp.buttons[7] && gp.buttons[7].pressed);
  const l2 = Boolean(gp.buttons[6] && gp.buttons[6].pressed);
  S.gpFiring = r2;
  if (!S.mgMounted) {
    if (r2 && (WEAPONS[S.current].auto || !gpPrev.r2)) shoot();
    gpPrev.r2 = r2;
    if (l2 !== Boolean(gpPrev.l2)) {
      gpPrev.l2 = l2;
      if (S.current === 'sword' && l2) triggerParryOrHeavy();
      else S.aiming = Boolean(l2 && !WEAPONS[S.current].melee && S.reloadTimer <= 0);
    }
  } else {
    gpPrev.r2 = r2; gpPrev.l2 = l2;
  }
  if (edge(2)) {
    if (tryStoryInteract() || Math.hypot(S.player.pos.x - S.supplyCratePos.x, S.player.pos.z - S.supplyCratePos.z) < 3.4) tryUseSupply();
    else if (!S.mgMounted) startReload();
  }
  if (edge(1) && !S.mgMounted) { S.crouching = !S.crouching; if ($('crouchTag')) $('crouchTag').textContent = S.crouching ? '[AGACHADO]' : ''; }
  if (edge(3) && !S.mgMounted) {
    const order = S.mp18Owned ? ['rifle', 'pistol', 'sword', 'mp18'] : ['rifle', 'pistol', 'sword'];
    switchWeapon(order[(order.indexOf(S.current) + 1) % order.length]);
  }
  if (edge(5)) throwGrenade();
  if (edge(4)) toggleCameraMode();
  if (edge(0)) {
    if (S.mgMounted || Math.hypot(S.player.pos.x - S.mgPos.x, S.player.pos.z - S.mgPos.z) < 3.2) toggleMountMG();
    else triggerJump();
  }
  if (edge(11)) triggerQuickBayonet();
  if (edge(12)) setSquadOrder('advance');
  if (edge(13)) setSquadOrder('hold');
  if (edge(14)) setSquadOrder('cover');
  if (edge(15)) setSquadOrder('focus');
}

// ---------- cinematics & chapter flow ----------
function clearCinematicScene() {
  if (S.cineSceneMixer) {
    S.cineSceneMixer.stopAllAction();
    S.cineSceneMixer = null;
  }
  if (S.cineScene) {
    S.scene.remove(S.cineScene);
    S.cineScene = null;
  }
}

function startCinematic(type, onDone) {
  const scr = CINE_SCRIPTS[type];
  if (!scr) { if (onDone) onDone(); return; }
  clearCinematicScene();
  const cinematicToken = {};
  S.cinematic = { type, t: 0, dur: scr.dur, shots: scr.shots, onDone, triggered: {}, lastShotIdx: -1, token: cinematicToken };
  S.aiming = false; S.mouseDownLeft = false; S.gpFiring = false; S.touchFiring = false;
  S.vmRes.vm.visible = false;
  S.playerAvatar.visible = false;
  ensureCinematicScene(type).then(gltf => {
    if (!gltf || !S.cinematic || S.cinematic.token !== cinematicToken || S.cinematic.type !== type) return;
    S.cineScene = gltf.scene;
    if (type === 'ch1') {
      S.cineScene.position.set(66.5, DECK_TOP + 4.8, -1.0);
      S.cineScene.rotation.y = Math.PI / 2;
    }
    S.scene.add(S.cineScene);
    if (gltf.animations && gltf.animations.length > 0) {
      S.cineSceneMixer = new THREE.AnimationMixer(S.cineScene);
      for (const clip of gltf.animations) {
        const act = S.cineSceneMixer.clipAction(clip);
        act.setLoop(THREE.LoopOnce, 1);
        act.clampWhenFinished = true;
        act.play();
      }
    }
  });
  const vid = $('cineVideo');
  const videoUrl = S.manifestLock?.videos?.[type];
  if (vid) {
    if (videoUrl) {
      vid.src = videoUrl;
      vid.style.display = 'block';
      vid.currentTime = 0;
      vid.play().catch(() => { });
    } else {
      vid.pause();
      vid.removeAttribute('src');
      vid.load();
      vid.style.display = 'none';
    }
  }
  if ($('hud')) $('hud').style.display = 'none';
  if ($('cinema')) $('cinema').style.display = 'block';
  if (document.pointerLockElement) document.exitPointerLock();
  syncTouchControlsVisibility();
  updateLockHint();
}

function endCinematic() {
  if (!S.cinematic) return;
  const done = S.cinematic.onDone;
  S.cinematic = null;
  stopNarration();
  clearCinematicScene();
  const vid = $('cineVideo');
  if (vid) {
    vid.pause();
    vid.removeAttribute('src');
    vid.load();
    vid.style.display = 'none';
  }
  if ($('cinema')) $('cinema').style.display = 'none';
  S.vmRes.vm.visible = !S.thirdPerson && !S.mgMounted;
  S.playerAvatar.visible = S.alive && S.thirdPerson && !S.mgMounted;
  S.camera.fov = 74;
  S.camera.rotation.z = 0;
  S.camera.updateProjectionMatrix();
  if (S.alive && $('hud')) {
    $('hud').style.display = 'block';
    lockPointer();
  }
  syncTouchControlsVisibility();
  updateLockHint();
  if (done) done();
}

function updateCinematic(dt) {
  const cin = S.cinematic;
  if (!cin) return;
  cin.t += dt;
  if (S.cineSceneMixer) S.cineSceneMixer.update(dt);
  const t = Math.min(cin.t, cin.dur);
  let shotIdx = cin.shots.length - 1;
  let active = cin.shots[shotIdx];
  for (let i = 0; i < cin.shots.length; i++) {
    const sh = cin.shots[i];
    if (t >= sh.t0 && t <= sh.t1) { active = sh; shotIdx = i; break; }
  }
  const u = Math.max(0, Math.min(1, (t - active.t0) / Math.max(0.01, active.t1 - active.t0)));
  const s = u * u * (3 - 2 * u);
  S.camera.position.set(
    active.fromPos[0] + (active.toPos[0] - active.fromPos[0]) * s,
    active.fromPos[1] + (active.toPos[1] - active.fromPos[1]) * s,
    active.fromPos[2] + (active.toPos[2] - active.fromPos[2]) * s
  );
  S.camera.lookAt(
    active.fromLook[0] + (active.toLook[0] - active.fromLook[0]) * s,
    active.fromLook[1] + (active.toLook[1] - active.fromLook[1]) * s,
    active.fromLook[2] + (active.toLook[2] - active.fromLook[2]) * s
  );
  if ($('cineTag')) $('cineTag').textContent = active.tag;
  if ($('cineZh')) $('cineZh').textContent = active.zh;
  if ($('cineSub')) $('cineSub').textContent = active.sub;
  if (cin.lastShotIdx !== shotIdx) {
    cin.lastShotIdx = shotIdx;
    const vKey = shotIdx === 0 ? cin.type : `${cin.type}_${shotIdx}`;
    speakNarration(vKey, active.sub, { dedupe: true });
  }
  if (active.events) {
    active.events.forEach((ev, idx) => {
      const key = active.t0 + '_' + idx;
      if (t >= ev.at && !cin.triggered[key]) { cin.triggered[key] = true; ev.fn(S); }
    });
  }
  if (cin.t >= cin.dur) endCinematic();
}

function clearActiveEntities() {
  if (S.tankette) {
    const tu = S.tankette.userData;
    [tu.hull, tu.visor, tu.trkL, tu.trkR, tu.turret].forEach(hb => {
      const i = S.enemyHitboxes.indexOf(hb); if (i >= 0) S.enemyHitboxes.splice(i, 1);
    });
    S.scene.remove(S.tankette);
    S.tankette = null;
  }
  if ($('bossBarWrap')) $('bossBarWrap').classList.add('hidden');
  S.grenadesList.forEach(g => S.scene.remove(g.mesh)); S.grenadesList.length = 0;
  S.molotovsList.forEach(m => S.scene.remove(m.mesh)); S.molotovsList.length = 0;
  S.molotovZones.forEach(z => S.scene.remove(z.light)); S.molotovZones.length = 0;
  S.alliedMortars.forEach(a => { S.scene.remove(a.ring); a.ring.geometry.dispose(); a.ring.material.dispose(); }); S.alliedMortars.length = 0;
  S.enemyGrenades.forEach(g => S.scene.remove(g.mesh)); S.enemyGrenades.length = 0;
  S.enemyMortars.forEach(m => { S.scene.remove(m.ring); m.ring.geometry.dispose(); m.ring.material.dispose(); }); S.enemyMortars.length = 0;
  S.flyingHelmets.forEach(h => S.scene.remove(h.mesh)); S.flyingHelmets.length = 0;
  if ($('grenadeWarn')) $('grenadeWarn').classList.remove('show');

  S.enemies.forEach(e => {
    if (e.userData.living) e.userData.living.dispose();
    if (e.userData.animCtrl) e.userData.animCtrl.dispose();
    S.scene.remove(e);
  });
  S.enemies.length = 0; S.enemyHitboxes.length = 0;
  S.effects.forEach(f => { S.scene.remove(f.obj); if (!f.sharedGeo && f.obj.geometry) f.obj.geometry.dispose(); if (f.obj.material) f.obj.material.dispose(); });
  S.effects.length = 0;
  clearStorySetPieces();
  clearPools();
  clearPhysicsBodies();
  clearLootDrops();
}

let chapterTransition = null;

function transitionToChapter(nextIdx) {
  const m = CAMPAIGN_MISSIONS[nextIdx];
  if (!m) return Promise.resolve();
  if (chapterTransition) return chapterTransition;
  S.paused = true;
  if ($('loading')) $('loading').classList.remove('hidden');
  setLoadProgress(0, 0, 'PREPARANDO CAPÍTULO');
  chapterTransition = (async () => {
    await loadManifest();
    await ensureChapterAssets(nextIdx, {
      onProgress: (loaded, total) => setLoadProgress(loaded, total, 'CARGANDO CAPÍTULO')
    });
    applyLoadedModels();
    if ($('loading')) $('loading').classList.add('hidden');
    clearActiveEntities();
    activateTheater(m.theater);
    setChapterAtmosphere(nextIdx);
    S.alive = false; S.paused = false;
    const startNext = () => {
      S.alive = true; S.paused = false;
      if ($('hud')) $('hud').style.display = 'block';
      syncTouchControlsVisibility();
      lockPointer();
      updateLockHint();
      startWave(nextIdx);
      updateHUD();
    };
    startCinematic('ch' + nextIdx, () => showTacticalBriefing(nextIdx, startNext));
  })().catch(error => {
    console.error('No se pudo cargar el capítulo:', error);
    S.paused = false;
    showMsg('NO SE PUDO CARGAR EL CAPÍTULO · REINTENTA', 3);
  }).finally(() => {
    chapterTransition = null;
    if ($('loading')) $('loading').classList.add('hidden');
  });
  return chapterTransition;
}

function startWave(n) {
  clearActiveEntities();
  const diff = DIFFS[S.diffKey] || DIFFS.normal;
  const ch = S.gameMode === 'survival' ? (n % 4) : Math.min(9, n);
  S.wave = n;
  S.waveInitialCount = (S.gameMode === 'survival') ? (5 + n * 2) : 6;
  S.toSpawn = (S.gameMode === 'survival') ? S.waveInitialCount : 0;
  S.spawnTimer = 0.6;
  S.midWaveRadioSent = false;
  S.breathStamina = 1.0; S.breathExhausted = false; S.holdingBreath = false; S.heartbeatCd = 0;
  S.bayonetLunge = 0; S.bayonetCd = 0;
  resetSquadHealth();
  S.rainActive = (ch === 2 || ch === 8);
  if (S.rainPoints) S.rainPoints.visible = (S.rainActive && S.gfxLevel !== 'low');
  setChapterAtmosphere(ch);

  if ($('modeLabel')) $('modeLabel').textContent = (S.gameMode === 'survival') ? 'Oleada' : 'Capítulo';
  if ($('wave')) $('wave').textContent = (n + 1);
  if ($('waveTotal')) $('waveTotal').textContent = (S.gameMode === 'survival') ? '' : ' / 10';

  if (S.gameMode === 'survival') {
    if (S.currentTheater !== 'bridge') activateTheater('bridge');
    S.storyMission = null;
    if (ch === 2) {
      setDefenderPos(S.defenders[1], 14, -1.2);
      S.player.hp = Math.min(100, S.player.hp + 20);
    }
    if ($('chapterTitle')) $('chapterTitle').textContent = `SUPERVIVENCIA · Oleada ${n + 1} · ${diff.label}`;
    if (n > 0) {
      S.grenades = Math.min(4, S.grenades + 1);
      S.player.hp = Math.min(100, S.player.hp + 15);
      if (n + 1 >= 5) unlockMedal('survivor_w5');
    }
    showWaveBanner(`无尽抗战 · OLEADA ${n + 1}`, `RESISTENCIA SIN FIN · ${S.toSpawn} ATACANTES`);
    if (n === 0 || ch === 2) showRadio(WAVE_RADIOS[ch][0], WAVE_RADIOS[ch][1], 5.5, `wave_${ch}`);
    if ((n + 1) % 4 === 0) spawnTankette();
    renderObjectiveHud();
  } else {
    if (ch > 0 && S.records.lastChapter < ch) {
      S.records.lastChapter = ch;
      saveRecords();
    }
    startStoryMission(ch);
    if (ch === 2) {
      setDefenderPos(S.defenders[1], 14, -1.2);
      S.player.hp = Math.min(100, S.player.hp + 20);
    }
    if ($('chapterTitle')) $('chapterTitle').textContent = CHAPTER_TITLES[ch] || CHAPTER_TITLES[0];
    showWaveBanner(WAVE_BANNERS[ch][0], WAVE_BANNERS[ch][1]);
    showRadio(WAVE_RADIOS[ch][0], WAVE_RADIOS[ch][1], 6.0, `wave_${ch}`);
  }
  playWaveHorn();
  updateHUD();
}

function recordProgress(isVictory, bannerId) {
  let isNew = false;
  if (!S.matchRecorded) {
    S.matchRecorded = true;
    if (S.gameMode === 'campaign') {
      if (S.stats.score > (S.records.bestCampaign || 0)) { S.records.bestCampaign = S.stats.score; isNew = true; }
    } else {
      if (S.stats.score > (S.records.bestSurvival || 0)) { S.records.bestSurvival = S.stats.score; isNew = true; }
      if ((S.wave + 1) > (S.records.bestWave || 0)) { S.records.bestWave = S.wave + 1; isNew = true; }
    }
    S.records.totalKills = (S.records.totalKills || 0) + S.stats.kills;
    saveRecords();
  }
  renderAllMedals();
  const el = $(bannerId);
  if (el) {
    const diff = DIFFS[S.diffKey] || DIFFS.normal;
    if (isNew && S.stats.score > 0) {
      el.textContent = `★ NUEVO RÉCORD PERSONAL (${diff.label}) · ${S.stats.score} PTS`;
      el.classList.remove('hidden');
    } else if (isVictory) {
      el.textContent = `CAMPAÑA COMPLETADA EN ${diff.label.toUpperCase()} · ${S.stats.score} PTS`;
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  }
}

function cleanupTransientCombat() {
  clearActiveEntities();
  closeInventory(false);
  clearKillfeed();
  clearDamageNumbers();
}

export function beginGame(skipCine = false) {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  S.cinematic = null; S.tacticalBrief = null; S.shopOpen = false; S.squadWheelOpen = false; S.inventoryOpen = false;
  if ($('cinema')) $('cinema').style.display = 'none';
  ['tacticalMapOverlay', 'shopModal', 'squadWheel', 'pause', 'gameover', 'outro', 'codex', 'inventoryDialog'].forEach(id => closeModal($(id)));

  S.mgMounted = false; S.mgHeat = 0; S.mgOverheated = false; S.mgTimer = 0;
  S.mouseDownLeft = false; S.gpFiring = false; S.touchFiring = false;
  if ($('mgHeatWrap')) $('mgHeatWrap').classList.add('hidden');
  S.vmRes.vm.visible = !S.thirdPerson;
  S.playerAvatar.visible = false;
  S.avatarFlash.visible = false;

  S.rainActive = false; if (S.rainPoints) S.rainPoints.visible = false;
  S.flareLife = 0; S.flareTimer = 5; S.lightningTimer = 7;
  if (S.flareObj) S.flareObj.visible = false;
  if (S.flareLight) S.flareLight.intensity = 0;
  for (const l of S.lanterns) {
    l.intact = true;
    if (l.mesh) l.mesh.visible = true;
    if (l.light) l.light.intensity = l.baseInt;
  }

  cleanupTransientCombat();
  resetWorldProps();
  setChapterAtmosphere(0);
  resetSquadPositions();
  setSquadOrder('cover');

  S.crosshairBloom = 0; S.bloomHoldTimer = 0; S.dryFireCd = 0; S.recoilPitch = 0; S.avatarHitT = 0;
  S.jumpBuffer = 0; S.parryTimer = 0; S.streakCount = 0; S.streakTimer = 0;
  S.breathStamina = 1.0; S.breathExhausted = false; S.holdingBreath = false; S.heartbeatCd = 0;
  S.bayonetLunge = 0; S.bayonetCd = 0;
  S.crouching = false; S.aiming = false; S.eyeHeight = 1.64;
  if ($('crouchTag')) $('crouchTag').textContent = '';
  if ($('dirDmg')) $('dirDmg').style.opacity = '0';
  if ($('camTag')) $('camTag').textContent = S.thirdPerson ? '[3.ª PERSONA · V]' : '[1.ª PERSONA · V]';

  S.supplyCooldown = 0; S.cameraShake = 0; S.artilleryTimer = 8;
  S.grenades = 3; S.molotovs = 1; S.bandages = 2; S.mortarStrikes = 1;
  resetInventory();
  S.mp18Owned = (S.gameMode === 'campaign'); S.mp18Tier = 1;
  S.stats = { shots: 0, hits: 0, headshots: 0, kills: 0, score: 0, startTime: performance.now() };
  S.matchRecorded = false;

  S.player.pos.set(34, DECK_TOP + 1.64, 0); S.player.feetY = DECK_TOP; S.player.velY = 0; S.player.onGround = true;
  S.player.hp = 100; S.player.armor = 50;
  S.yaw = S.targetYaw = Math.PI / 2; S.pitch = S.targetPitch = -0.02; S.tpBlend = S.thirdPerson ? 1 : 0;
  S.camera.fov = 74; S.camera.updateProjectionMatrix();

  for (const k in WEAPONS) { WEAPONS[k].ammo = WEAPONS[k].clip; WEAPONS[k].reserve = WEAPONS[k].initReserve; }
  S.current = 'rifle'; S.fireTimer = 0; S.reloadTimer = 0; S.meleeSwing = 0;
  for (const k in S.vmRes.groups) S.vmRes.groups[k].visible = (k === 'rifle');

  ['intro', 'gameover', 'outro', 'pause', 'codex'].forEach(id => { if ($(id)) $(id).classList.add('hidden'); });
  initAudio();

  const firstWave = (S.gameMode === 'campaign') ? S.startChapter : 0;
  const launchCombat = () => {
    S.alive = true; S.paused = false;
    S.stats.startTime = performance.now();
    if ($('hud')) $('hud').style.display = 'block';
    S.playerAvatar.position.set(S.player.pos.x, S.player.feetY, S.player.pos.z);
    S.playerAvatar.rotation.y = S.yaw + Math.PI;
    S.playerAvatar.visible = S.thirdPerson;
    S.vmRes.vm.visible = !S.thirdPerson;
    syncTouchControlsVisibility();
    lockPointer();
    updateLockHint();
    startWave(firstWave);
    updateHUD();
  };

  if (skipCine || S.gameMode === 'survival') {
    launchCombat();
  } else if (firstWave > 0) {
    const fm = CAMPAIGN_MISSIONS[firstWave];
    if (fm) activateTheater(fm.theater);
    setChapterAtmosphere(firstWave);
    S.alive = false; S.paused = false;
    startCinematic('ch' + firstWave, () => showTacticalBriefing(firstWave, launchCombat));
  } else {
    S.alive = false; S.paused = false;
    startCinematic('intro', () => showTacticalBriefing(0, launchCombat));
  }
}

export function retryCurrentWave() {
  if (S.gameMode === 'campaign') {
    S.startChapter = Math.max(0, Math.min(9, S.wave || 0));
  }
  beginGame(true);
}

function focusMainMenu() {
  requestAnimationFrame(() => {
    const target = $('startBtn') && !$('startBtn').disabled ? $('startBtn') : $('intro');
    target?.focus();
  });
}

export function returnToMenu() {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const openDialog = document.querySelector('dialog[open]');
  openDialog?.addEventListener('close', focusMainMenu, { once: true });
  cleanupTransientCombat();
  S.alive = false; S.paused = false; S.cinematic = null; S.tacticalBrief = null;
  S.shopOpen = false; S.squadWheelOpen = false; S.inventoryOpen = false; S.mgMounted = false;
  S.mouseDownLeft = false; S.gpFiring = false; S.touchFiring = false; S.aiming = false;
  S.rainActive = false; if (S.rainPoints) S.rainPoints.visible = false;
  if (S.flareObj) S.flareObj.visible = false; if (S.flareLight) S.flareLight.intensity = 0;
  S.playerAvatar.visible = false;
  S.vmRes.vm.visible = false;
  ['hud', 'cinema'].forEach(id => { if ($(id)) $(id).style.display = 'none'; });
  ['pause', 'gameover', 'outro', 'tacticalMapOverlay', 'shopModal', 'codex', 'squadWheel', 'inventoryDialog'].forEach(id => closeModal($(id)));
  if ($('mgHeatWrap')) $('mgHeatWrap').classList.add('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
  activateTheater('bridge');
  setChapterAtmosphere(0);
  updateRecordBanner();
  renderAllMedals();
  if ($('intro')) $('intro').classList.remove('hidden');
  focusMainMenu();
  syncTouchControlsVisibility();
  updateLockHint();
}

export function pauseGame() {
  if (!S.alive || S.paused || S.cinematic || S.shopOpen || S.tacticalBrief || S.inventoryOpen || S.squadWheelOpen) return;
  S.paused = true; S.aiming = false; S.mouseDownLeft = false; S.gpFiring = false; S.touchFiring = false; S.squadWheelOpen = false;
  stopNarration();
  closeModal($('squadWheel'));
  openModal($('pause'), $('resumeBtn'));
  if (document.pointerLockElement) document.exitPointerLock();
  syncTouchControlsVisibility();
  updateLockHint();
}

export function resumeGame() {
  if (!S.alive) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  S.paused = false;
  closeModal($('pause'));
  syncTouchControlsVisibility();
  lockPointer();
  updateLockHint();
}

export function die() {
  if (!S.alive) return;
  closeInventory(false);
  clearStorySetPieces();
  S.alive = false; S.aiming = false; S.mouseDownLeft = false; S.gpFiring = false; S.touchFiring = false; S.mgMounted = false; S.squadWheelOpen = false;
  S.vmRes.vm.visible = true; S.playerAvatar.visible = false; S.avatarFlash.visible = false;
  if ($('mgHeatWrap')) $('mgHeatWrap').classList.add('hidden');
  closeModal($('squadWheel'));
  if ($('grenadeWarn')) $('grenadeWarn').classList.remove('show');
  clearKillfeed();
  clearDamageNumbers();
  S.rainActive = false; if (S.rainPoints) S.rainPoints.visible = false;
  renderStats('gameoverStats');
  recordProgress(false, 'gameoverRecord');
  if ($('hud')) $('hud').style.display = 'none';
  openModal($('gameover'), $('retryBtn'));
  if (document.pointerLockElement) document.exitPointerLock();
  syncTouchControlsVisibility();
  updateLockHint();
}

function showOutroCard() {
  renderStats('outroStats');
  recordProgress(true, 'outroRecord');
  if ($('hud')) $('hud').style.display = 'none';
  openModal($('outro'), $('againBtn'));
  if (document.pointerLockElement) document.exitPointerLock();
  syncTouchControlsVisibility();
  updateLockHint();
}

function victory() {
  closeInventory(false);
  clearStorySetPieces();
  S.alive = false; S.aiming = false; S.mouseDownLeft = false; S.gpFiring = false; S.touchFiring = false; S.mgMounted = false; S.squadWheelOpen = false;
  S.vmRes.vm.visible = true; S.playerAvatar.visible = false; S.avatarFlash.visible = false;
  if ($('mgHeatWrap')) $('mgHeatWrap').classList.add('hidden');
  closeModal($('squadWheel'));
  clearKillfeed();
  clearDamageNumbers();
  S.rainActive = false; if (S.rainPoints) S.rainPoints.visible = false;
  if (S.flareObj) S.flareObj.visible = false; if (S.flareLight) S.flareLight.intensity = 0;
  unlockMedal('china_liberated');
  startCinematic('outro', showOutroCard);
}

// ---------- main loop ----------
const clock = new THREE.Clock();
const _tmpFwd = new THREE.Vector3();
const _tmpRight = new THREE.Vector3();
const _tmpMove = new THREE.Vector3();
let drsTimer = 0, drsFrames = 0;

function shouldAnimateScene() {
  if (document.hidden) return false;
  if (S.cinematic || S.tacticalBrief || S.shopOpen) return true;
  return S.alive && !S.paused && !S.inventoryOpen && !S.squadWheelOpen;
}

function animate() {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  if (!shouldAnimateScene()) return;
  S.frameCount++;
  const dt = Math.min(rawDt, 0.05);
  const t = clock.elapsedTime;

  // Dynamic Resolution Scaling (DRS) in low / med
  drsFrames++;
  drsTimer += rawDt;
  if (drsTimer >= 1.5) {
    const avgFps = drsFrames / drsTimer;
    if (S.gfxLevel !== 'high' && avgFps < 40 && S.drsScale > 0.78) {
      S.drsScale = Math.max(0.78, S.drsScale - 0.11);
      applyPixelSize();
    } else if (S.gfxLevel !== 'high' && avgFps > 56 && S.drsScale < 1.0) {
      S.drsScale = Math.min(1.0, S.drsScale + 0.08);
      applyPixelSize();
    }
    drsTimer = 0; drsFrames = 0;
  }

  if (S.showFps) {
    S.fpsFrames++;
    const now = performance.now();
    if (now - S.fpsClock >= 500) {
      if ($('fpsBox')) $('fpsBox').textContent = `${Math.round(S.fpsFrames * 1000 / (now - S.fpsClock))} FPS`;
      S.fpsFrames = 0; S.fpsClock = now;
    }
  }

  updateWorld(dt, t);
  updateMusic(dt);
  updateAudioListener(S.camera);
  updateSquad(dt, t);

  if (S.tacticalBrief && $('tacticalMapCanvas')) {
    renderTacticalMap($('tacticalMapCanvas'), S.tacticalBrief.ch, (performance.now() - S.tacticalBrief.start) * 0.001);
  }
  if (S.shopOpen && $('shopMapCanvas')) {
    renderTacticalMap($('shopMapCanvas'), S.wave % 4, t);
  }

  const activePlay = S.alive && !S.paused && !S.cinematic && !S.shopOpen && !S.tacticalBrief && !S.inventoryOpen;

  if (S.cinematic) {
    updateCinematic(dt);
  } else {
    const lookAlpha = 1 - Math.exp(-65 * dt);
    if (Math.abs(S.targetYaw - S.yaw) < 1e-5) S.yaw = S.targetYaw;
    else S.yaw += (S.targetYaw - S.yaw) * lookAlpha;
    if (Math.abs(S.targetPitch - S.pitch) < 1e-5) S.pitch = S.targetPitch;
    else S.pitch += (S.targetPitch - S.pitch) * lookAlpha;
    if (!S.paused && !S.inventoryOpen) S.recoilPitch = Math.max(0, S.recoilPitch - dt * 0.16);
    if (S.whizzCd > 0) S.whizzCd = Math.max(0, S.whizzCd - dt);
    if (S.damagePulse > 0) S.damagePulse = Math.max(0, S.damagePulse - dt * 1.9);
    const viewPitch = S.mgMounted
      ? Math.max(-0.35, Math.min(0.35, S.pitch + S.recoilPitch * 0.35))
      : Math.max(-1.35, Math.min(1.35, S.pitch + S.recoilPitch));
    S.camera.rotation.y = S.yaw;
    S.camera.rotation.x = viewPitch;

    if (activePlay) {
      let wantLean = S.leanToggle || 0;
      if (S.mouseDownRight && !S.mgMounted && !WEAPONS[S.current].melee) {
        if (S.keys['KeyQ'] && !S.keys['KeyE']) wantLean = -1;
        else if (S.keys['KeyE'] && !S.keys['KeyQ']) wantLean = 1;
        else if (!S.leanToggle) wantLean = 0;
      } else if (S.mgMounted) {
        wantLean = 0;
      }
      S.leanTarget = wantLean;
      S.leanCur += (S.leanTarget - S.leanCur) * Math.min(1, dt * 11);
      S.camera.rotation.z = -S.leanCur * 0.125;

      pollGamepad(dt);
      if (S.supplyCooldown > 0) S.supplyCooldown = Math.max(0, S.supplyCooldown - dt);
      if (S.mgTimer > 0) S.mgTimer = Math.max(0, S.mgTimer - dt);
      if (S.dryFireCd > 0) S.dryFireCd = Math.max(0, S.dryFireCd - dt);
      if (S.avatarHitT > 0) S.avatarHitT = Math.max(0, S.avatarHitT - dt);
      if (S.jumpBuffer > 0) S.jumpBuffer = Math.max(0, S.jumpBuffer - dt);
      if (S.boostTimer > 0) { S.boostTimer = Math.max(0, S.boostTimer - dt); syncInventoryBadge(); }
      if (S.bayonetCd > 0) S.bayonetCd = Math.max(0, S.bayonetCd - dt);
      const wantHoldBreath = S.aiming && !WEAPONS[S.current].melee && !S.mgMounted && S.reloadTimer <= 0 &&
        Boolean(S.keys['ShiftLeft'] || S.keys['ShiftRight']) && !S.breathExhausted;
      if (wantHoldBreath) {
        S.holdingBreath = true;
        S.breathStamina = Math.max(0, S.breathStamina - dt / 3.5);
        S.heartbeatCd -= dt;
        if (S.heartbeatCd <= 0) { S.heartbeatCd = 0.85; playHeartbeat(); }
        if (S.breathStamina <= 0) {
          S.holdingBreath = false;
          S.breathExhausted = true;
        }
      } else {
        S.holdingBreath = false;
        S.heartbeatCd = 0;
        S.breathStamina = Math.min(1.0, S.breathStamina + dt * 0.42);
        if (S.breathExhausted && S.breathStamina >= 0.35) S.breathExhausted = false;
      }
      const bw = $('breathWrap'), bb = $('breathBar'), bl = $('breathLbl');
      if (bw && bb) {
        const showBreath = S.aiming && !WEAPONS[S.current].melee && !S.mgMounted && S.reloadTimer <= 0;
        bw.classList.toggle('hidden', !showBreath);
        bw.classList.toggle('exhausted', Boolean(S.breathExhausted));
        bb.value = Math.max(0, Math.min(100, Math.round(S.breathStamina * 100)));
        if (bl) bl.textContent = S.breathExhausted ? 'SIN ALIENTO' : (S.holdingBreath ? 'PULSO FIRME' : '[SHIFT] CONTENER');
      }
      if (S.streakTimer > 0) { S.streakTimer -= dt; if (S.streakTimer <= 0) S.streakCount = 0; }
      updateKillfeedAndStreak(dt);
      updateLootDrops(dt, t);

      const firingHeld = S.mouseDownLeft || S.gpFiring || S.touchFiring;
      if (S.mgMounted) {
        S.player.pos.set(S.mgPos.x + 0.85, DECK_TOP + 1.48, S.mgPos.z);
        S.camera.position.copy(S.player.pos);
        S.playerAvatar.visible = false;
        S.vmRes.vm.visible = false;
        if (S.mgHead) {
          S.mgHead.rotation.order = 'YXZ';
          S.mgHead.rotation.y = S.yaw;
          S.mgHead.rotation.x = viewPitch + S.mgRecoil * 0.04;
          S.mgHead.rotation.z = 0;
          S.mgHead.position.set(Math.sin(S.yaw) * S.mgRecoil * 0.10, 1.05, Math.cos(S.yaw) * S.mgRecoil * 0.10);
        }
        if (S.mgHeat > 0.45 && S.gfxLevel !== 'low' && Math.random() < dt * 7) {
          spawnFireParticle(new THREE.Vector3(S.mgPos.x, DECK_TOP + 1.15, S.mgPos.z), 0xd8dce0, 1.5, 0.35);
        }
        if (firingHeld && !S.mgOverheated) {
          if (S.mgTimer <= 0) fireMG();
        } else {
          S.mgHeat = Math.max(0, S.mgHeat - dt * 0.28);
          if (S.mgOverheated && S.mgHeat <= 0.25) S.mgOverheated = false;
        }
        if ($('mgHeatBar')) {
          $('mgHeatBar').style.width = Math.min(100, Math.round(S.mgHeat * 100)) + '%';
          $('mgHeatBar').style.background = S.mgOverheated ? '#ff4433' : (S.mgHeat > 0.7 ? '#f08a24' : '#e8c87a');
        }
        if ($('ammo')) $('ammo').textContent = S.mgOverheated ? 'SOBRECALENTADA' : `${Math.round((1 - S.mgHeat) * 100)}%`;
      } else {
        if (S.mgHeat > 0) {
          S.mgHeat = Math.max(0, S.mgHeat - dt * 0.28);
          if (S.mgOverheated && S.mgHeat <= 0.25) S.mgOverheated = false;
        }
        if (firingHeld && WEAPONS[S.current].auto && S.fireTimer <= 0 && S.reloadTimer <= 0 && !S.squadWheelOpen) {
          shoot();
        }
        S.running = !!(S.keys['ShiftLeft'] || S.keys['ShiftRight']);
        const speed = (S.crouching ? 4.2 : (S.running && !S.aiming ? 11 : 6.6)) * (S.boostTimer > 0 ? 1.2 : 1.0);
        _tmpFwd.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
        _tmpRight.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
        _tmpMove.set(0, 0, 0);
        if (S.keys['KeyW']) _tmpMove.add(_tmpFwd);
        if (S.keys['KeyS']) _tmpMove.sub(_tmpFwd);
        if (S.keys['KeyD']) _tmpMove.add(_tmpRight);
        if (S.keys['KeyA']) _tmpMove.sub(_tmpRight);
        if (Math.abs(S.touchMove.x) > 0.12 || Math.abs(S.touchMove.y) > 0.12) {
          _tmpMove.addScaledVector(_tmpRight, S.touchMove.x).addScaledVector(_tmpFwd, -S.touchMove.y);
        }
        if (_tmpMove.lengthSq() > 0) {
          _tmpMove.normalize().multiplyScalar(speed * dt);
          resolvePlayerCollision(S.player.pos.x + _tmpMove.x, S.player.pos.z + _tmpMove.z);
        }
        const floorY = getFloorY(S.player.pos.x, S.player.pos.z);
        if (!S.player.onGround || S.player.feetY > floorY + 0.001) {
          S.player.velY -= 21.0 * dt;
          S.player.feetY += S.player.velY * dt;
          if (S.player.feetY <= floorY) {
            if (S.player.velY < -4.5) {
              tone(110, 0.05, 0.07, 'sine', 58);
              S.landDip = Math.min(0.11, Math.abs(S.player.velY) * 0.0085);
            }
            S.player.feetY = floorY;
            S.player.velY = 0;
            S.player.onGround = true;
            if (S.jumpBuffer > 0) triggerJump();
          }
        } else {
          S.player.feetY = floorY;
        }
        S.eyeHeight += ((S.crouching ? 0.98 : 1.64) - S.eyeHeight) * Math.min(1, dt * 10);
        S.player.pos.y = S.player.feetY + S.eyeHeight;

        const wantThird = S.thirdPerson && !S.mgMounted;
        S.tpBlend += ((wantThird ? 1 : 0) - S.tpBlend) * Math.min(1, dt * 13);
        if (S.tpBlend > 0.01) {
          const camFwd = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(viewPitch, S.yaw, 0, 'YXZ'));
          const camRight = new THREE.Vector3(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
          const camUp = new THREE.Vector3().crossVectors(camRight, camFwd).normalize();
          const backDist = S.aiming ? 1.55 : 2.55;
          const sideDist = S.aiming ? 0.50 : 0.62;
          const upDist = S.aiming ? 0.08 : 0.16;
          const pivot = S.player.pos.clone();
          const desired = pivot.clone()
            .addScaledVector(camFwd, -backDist)
            .addScaledVector(camRight, sideDist)
            .addScaledVector(camUp, upDist);
          const toCam = new THREE.Vector3().subVectors(desired, pivot);
          const maxD = toCam.length();
          if (maxD > 0.01) {
            toCam.divideScalar(maxD);
            S.raycaster.set(pivot, toCam);
            S.raycaster.far = maxD;
            const camCols = S.raycaster.intersectObjects(S.worldColliders, false).filter(h => h.object.visible !== false && !h.object.userData.isMgShield);
            if (camCols.length) {
              desired.copy(pivot).addScaledVector(toCam, Math.max(0.45, camCols[0].distance - 0.25));
            }
          }
          desired.y = Math.max(DECK_TOP + 0.55, desired.y);
          S.camera.position.lerpVectors(S.player.pos, desired, S.tpBlend);
        } else {
          S.camera.position.copy(S.player.pos);
        }
        if (Math.abs(S.leanCur) > 0.01) {
          const leanDist = S.leanCur * 0.40;
          const leanDir = new THREE.Vector3(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
          const dirSign = Math.sign(leanDist);
          S.raycaster.set(S.camera.position, leanDir.clone().multiplyScalar(dirSign));
          S.raycaster.far = Math.abs(leanDist) + 0.28;
          const lc = S.raycaster.intersectObjects(S.worldColliders, false).filter(h => h.object.visible !== false && !h.object.userData.isMgShield);
          const safeMag = lc.length ? Math.max(0, lc[0].distance - 0.25) : Math.abs(leanDist);
          S.camera.position.addScaledVector(leanDir, dirSign * safeMag);
        }

        const showAvatar = S.tpBlend > 0.15 && S.camera.position.distanceTo(S.player.pos) > 0.52;
        S.playerAvatar.visible = showAvatar;
        S.vmRes.vm.visible = !showAvatar;
        if (S.thirdPerson || S.tpBlend > 0.001) {
          S.playerAvatar.position.set(S.player.pos.x, S.player.feetY, S.player.pos.z);
          S.playerAvatar.rotation.y = S.yaw + Math.PI;
          S.playerAvatar.scale.set(1, S.crouching ? 0.76 : 1.0, 1);
        }
        if (showAvatar) {
          const movingNow = !!(S.keys['KeyW'] || S.keys['KeyS'] || S.keys['KeyA'] || S.keys['KeyD'] || Math.abs(S.touchMove.x) > 0.15 || Math.abs(S.touchMove.y) > 0.15);
          if (S.playerAnimCtrl) {
            if (movingNow && S.player.onGround) S.playerAnimCtrl.fadeTo(S.running && !S.aiming ? 'run' : 'walk', 0.12);
            else if (S.aiming || firingHeld) S.playerAnimCtrl.fadeTo('aim', 0.14);
            else S.playerAnimCtrl.fadeTo('idle', 0.16);
            S.playerAnimCtrl.update(dt);
          } else if (S.playerLiving) {
            S.playerLiving.time(t);
            const walkVal = (movingNow && S.player.onGround) ? (S.running && !S.aiming ? 1.35 : 1.0) : 0;
            const aimVal = (S.aiming || firingHeld) ? 1.0 : 0.25;
            S.playerLiving.set(walkVal, aimVal, S.avatarHitT * 2.5, 0, {
              fire: S.recoil * 1.4,
              crouch: S.crouching ? 1 : 0,
              run: (movingNow && S.running && !S.aiming) ? 1 : 0,
              jump: S.player.onGround ? 0 : 1
            });
          }
          if (S.playerGearRig && !S.playerAnimCtrl) {
            const pStride = Math.sin(t * 9.0) * ((movingNow && S.player.onGround) ? 1 : 0);
            S.playerGearRig.position.y = 0.80 + Math.abs(pStride) * 0.04;
            S.playerGearRig.rotation.y = pStride * 0.10;
            S.playerGearRig.rotation.x = -S.recoil * 0.16;
          }
          const pRib = S.playerGearOff?.userData?.ribbonMesh;
          if (pRib) {
            pRib.rotation.z = -0.35 + Math.sin(t * 7.5) * 0.24;
            pRib.rotation.x = Math.cos(t * 5.2) * 0.14;
          }
          const pM35 = S.playerGearOff?.userData?.m35Helmet;
          if (pM35) {
            pM35.visible = (S.currentTheater === 'shanghai' || S.currentTheater === 'hunan' || S.wave >= 5);
          }
          if (S.avatarWeapons) {
            S.avatarSword.visible = false;
            for (const [k, obj] of Object.entries(S.avatarWeapons)) {
              if (obj) obj.visible = (k === S.current && !S.mgMounted);
            }
            const sp = S.avatarWeapons.sword?.userData?.swingPivot;
            if (sp) {
              const sw = Math.sin(S.meleeSwing * Math.PI);
              sp.rotation.set(sw * 1.25, sw * 0.45, -sw * 0.35);
            }
          } else {
            S.avatarSword.visible = (S.current === 'sword');
            if (S.avatarSword.visible) {
              const sw = Math.sin(S.meleeSwing * Math.PI);
              S.avatarSword.rotation.set(0.32 + sw * 1.25, 0.12 + sw * 0.65, 0.32 - sw * 0.55);
            }
          }
        }
      }

      const promptEl = $('interactPrompt');
      if (promptEl) {
        const nearGren = getNearbyLiveEnemyGrenade(4.2);
        const downedAlly = getNearbyDownedAlly(3.6);
        const storyPrompt = getStoryInteractPrompt();
        if (nearGren) {
          promptEl.textContent = '[E] Devolver granada enemiga';
          promptEl.style.opacity = '1';
        } else if (downedAlly) {
          promptEl.textContent = `[E] Reanimar a ${downedAlly.callsign} (${Math.ceil(downedAlly.bleedTimer)}s)`;
          promptEl.style.opacity = '1';
        } else if (storyPrompt) {
          promptEl.textContent = storyPrompt;
          promptEl.style.opacity = '1';
        } else if (S.mgMounted) {
          promptEl.textContent = '[F] Soltar ametralladora Tipo 24';
          promptEl.style.opacity = '1';
        } else if (Math.hypot(S.player.pos.x - S.mgPos.x, S.player.pos.z - S.mgPos.z) < 3.2 && S.player.feetY < 8.5) {
          promptEl.textContent = '[F] Montar ametralladora Tipo 24 (cobertura frontal)';
          promptEl.style.opacity = '1';
        } else if (Math.hypot(S.player.pos.x - S.supplyCratePos.x, S.player.pos.z - S.supplyCratePos.z) < 3.4 && S.player.feetY < 8.5) {
          promptEl.textContent = S.supplyCooldown > 0
            ? `Suministros disponibles en ${Math.ceil(S.supplyCooldown)}s`
            : '[E] Tomar munición, blindaje (+25), vendaje, ración y Molotov';
          promptEl.style.opacity = '1';
        } else {
          const nearLoot = getNearestLootDrop(3.6);
          if (nearLoot && nearLoot.spec) {
            promptEl.textContent = `[E] Recoger ${nearLoot.spec.name}`;
            promptEl.style.opacity = '1';
          } else {
            promptEl.style.opacity = '0';
          }
        }
      }
      drawRadar();
    } else {
      S.leanTarget = 0; S.leanCur = 0; S.leanToggle = 0;
      S.holdingBreath = false;
      if ($('breathWrap')) $('breathWrap').classList.add('hidden');
      S.camera.rotation.z = 0;
      if ($('interactPrompt')) $('interactPrompt').style.opacity = '0';
      if (!S.alive) {
        S.vmRes.vm.visible = !S.mgMounted && !S.thirdPerson;
        S.playerAvatar.visible = false;
      }
    }

    if (!S.paused && S.cameraShake > 0) {
      S.cameraShake = Math.max(0, S.cameraShake - dt * 1.4);
      S.camera.position.x += (Math.random() - 0.5) * S.cameraShake * 0.35;
      S.camera.position.y += (Math.random() - 0.5) * S.cameraShake * 0.35;
      S.camera.position.z += (Math.random() - 0.5) * S.cameraShake * 0.35;
    }

    const adsFov = (S.thirdPerson ? WEAPONS[S.current].adsThirdFov : WEAPONS[S.current].adsFov) - (S.holdingBreath ? 5 : 0);
    const targetFov = (!S.cinematic && S.alive && S.aiming && (!WEAPONS[S.current].melee || S.mgMounted) && S.reloadTimer <= 0) ? (S.mgMounted ? 56 : adsFov) : 74;
    if (Math.abs(S.camera.fov - targetFov) > 0.05) {
      S.camera.fov += (targetFov - S.camera.fov) * Math.min(1, dt * 12);
      S.camera.updateProjectionMatrix();
    }

    const isMoving = activePlay && !S.mgMounted && (S.keys['KeyW'] || S.keys['KeyS'] || S.keys['KeyA'] || S.keys['KeyD'] || Math.abs(S.touchMove.x) > 0.15 || Math.abs(S.touchMove.y) > 0.15);
    if (!S.paused && !S.inventoryOpen && !S.shopOpen && !S.tacticalBrief) {
      const wDt = Math.min(rawDt, 0.25);
      if (S.fireTimer > 0) S.fireTimer -= wDt;
      if (S.flashTimer > 0) {
        S.flashTimer -= wDt;
        if (S.flashTimer <= 0) {
          for (const f of Object.values(S.vmRes.flashes)) f.visible = false;
          if (S.mgFlash) S.mgFlash.visible = false;
          S.avatarFlash.visible = false;
        }
      }
      if (S.reloadTimer > 0) {
        S.reloadTimer -= wDt * (S.boostTimer > 0 ? 1.35 : 1.0);
        const relP = 1 - Math.max(0, S.reloadTimer) / Math.max(0.1, S.reloadDuration || 1.5);
        if (relP >= 0.42 && S.reloadStage < 1) { S.reloadStage = 1; playReloadStage(1); }
        if (relP >= 0.78 && S.reloadStage < 2) { S.reloadStage = 2; playReloadStage(2); }
        if (S.reloadTimer <= 0) {
          S.reloadStage = -1;
          const w = WEAPONS[S.current];
          const need = w.clip - w.ammo, give = Math.min(need, w.reserve);
          w.ammo += give; w.reserve -= give; updateHUD();
        }
      }
      if (isMoving && S.player.onGround) {
        S.stepTimer -= dt;
        if (S.stepTimer <= 0) {
          S.stepTimer = (S.running && !S.crouching && !S.aiming) ? 0.33 : (S.crouching ? 0.58 : 0.46);
          playFootstep(S.currentTheater, S.running && !S.crouching && !S.aiming);
        }
      } else {
        S.stepTimer = Math.min(S.stepTimer, 0.08);
      }
      if (S.vmAnimCtrls?.[S.current]) S.vmAnimCtrls[S.current].update(dt);
      updateCrosshair(dt, isMoving);
      updateCompass();
      updatePools(dt);
      updatePhysics(dt);
      updateWeapons(dt);
      S.recoil *= Math.pow(0.001, dt);
      S.vmSwayX *= Math.pow(0.0008, dt);
      S.vmSwayY *= Math.pow(0.0008, dt);
      if (S.meleeSwing > 0) S.meleeSwing = Math.max(0, S.meleeSwing - dt * 3.2);
      if (S.bayonetLunge > 0) S.bayonetLunge = Math.max(0, S.bayonetLunge - dt * 4.2);
      if (S.throwAnim > 0) S.throwAnim = Math.max(0, S.throwAnim - dt * 2.6);
      if (S.healAnim > 0) S.healAnim = Math.max(0, S.healAnim - dt * 1.45);
      if (S.landDip > 0) S.landDip = Math.max(0, S.landDip - dt * 0.35);
      if (S.mgRecoil > 0) S.mgRecoil = Math.max(0, S.mgRecoil - dt * 6.8);
    }
    updateLockHint();

    const swingAng = Math.sin(S.meleeSwing * Math.PI);
    const bayThrust = Math.sin((S.bayonetLunge || 0) * Math.PI);
    const parryRaise = S.current === 'sword' && S.parryTimer > 0 && S.meleeSwing <= 0.05 ? 1 : 0;
    S.vmRes.groups.sword.rotation.set(0.35 + swingAng * 1.15 - parryRaise * 0.38, -0.12 - swingAng * 0.8 + parryRaise * 0.45, -0.25 + swingAng * 0.5 + parryRaise * 0.65);
    const targetVmX = (S.aiming && !WEAPONS[S.current].melee && S.reloadTimer <= 0) ? -0.22 : 0;
    const holdK = S.holdingBreath ? 0.12 : 1.0;
    const breathX = ((S.aiming && S.reloadTimer <= 0) ? Math.sin(t * 1.9) * 0.0022 : Math.sin(t * 1.3) * 0.004) * holdK;
    const breathY = ((S.aiming && S.reloadTimer <= 0) ? Math.cos(t * 3.8) * 0.0016 : Math.cos(t * 2.6) * 0.003) * holdK;
    const swayMult = (S.aiming && S.reloadTimer <= 0) ? (S.holdingBreath ? 0.08 : 0.32) : 1.0;

    let relDip = 0, relTiltX = 0, relTiltZ = 0, relP = 0;
    if (S.reloadTimer > 0) {
      relP = 1 - S.reloadTimer / Math.max(0.1, S.reloadDuration || 1.5);
      if (relP < 0.35) {
        const k = relP / 0.35;
        relDip = -0.11 * k; relTiltX = -0.28 * k; relTiltZ = 0.24 * k;
      } else if (relP < 0.72) {
        const k = Math.sin(((relP - 0.35) / 0.37) * Math.PI);
        relDip = -0.12 - k * 0.045; relTiltX = -0.28 + k * 0.14; relTiltZ = 0.28;
      } else {
        const k = 1 - (relP - 0.72) / 0.28;
        relDip = -0.11 * k; relTiltX = -0.22 * k + Math.sin(k * Math.PI) * 0.10; relTiltZ = 0.22 * k;
      }
    }
    const healDip = Math.sin((S.healAnim || 0) * Math.PI) * 0.18;

    S.vmRes.vm.position.x += ((targetVmX + breathX + (S.vmSwayX || 0) * swayMult) - S.vmRes.vm.position.x) * Math.min(1, dt * 14);
    S.vmRes.vm.position.z = -S.recoil * 0.12 - swingAng * 0.14 - bayThrust * 0.32;
    S.vmRes.vm.position.y = -Math.abs(Math.sin(t * (S.running && !S.crouching && !S.aiming ? 11 : 6.6))) * 0.012 * (isMoving ? 1 : 0) * (S.aiming ? 0.35 : 1) + breathY + (S.vmSwayY || 0) * swayMult + relDip - healDip - (S.landDip || 0);
    S.vmRes.vm.rotation.x = relTiltX - healDip * 1.4;
    S.vmRes.vm.rotation.z = relTiltZ + (S.vmSwayX || 0) * 1.4 * swayMult;

    // Animar brazos 3D en 1.ª persona (recarga, lanzamiento, vendaje, tajo con Dadao, estocada bayoneta)
    const arms = S.vmRes?.arms?.userData;
    if (arms) {
      const { leftArm, rightArm } = arms;
      const thSin = Math.sin((S.throwAnim || 0) * Math.PI);
      const hlSin = Math.sin((S.healAnim || 0) * Math.PI);
      if (S.current === 'sword') {
        rightArm.position.set(0.36, -0.38 - hlSin * 0.14, -0.24 - swingAng * 0.16);
        rightArm.rotation.set(0.12 + swingAng * 0.95 - parryRaise * 0.4, 0.14 - swingAng * 0.4, parryRaise * 0.45);
      } else {
        const boltPush = (relP > 0.72) ? Math.sin(((relP - 0.72) / 0.28) * Math.PI) : 0;
        rightArm.position.set(0.36, -0.34 - hlSin * 0.12, -0.20 + S.recoil * 0.04 - bayThrust * 0.24);
        rightArm.rotation.set(0.12 - S.recoil * 0.14 + boltPush * 0.18 - bayThrust * 0.18, 0.14, 0);
      }
      if (leftArm.visible) {
        const magPull = (relP > 0 && relP < 0.72) ? Math.sin((relP / 0.72) * Math.PI) : 0;
        const baseLX = S.current === 'pistol' ? 0.24 : 0.08;
        const baseLY = S.current === 'pistol' ? -0.39 : -0.34;
        const baseLZ = S.current === 'pistol' ? -0.32 : -0.58;
        leftArm.position.set(
          baseLX + hlSin * 0.14,
          baseLY - magPull * 0.18 + thSin * 0.14 - hlSin * 0.06,
          baseLZ + magPull * 0.12 - thSin * 0.22
        );
        leftArm.rotation.set(0.14 + thSin * 0.65 - magPull * 0.45, -0.46 + hlSin * 0.55, 0.15 - hlSin * 0.35);
      }
    }

    if (activePlay) {
      if (S.rainActive) {
        S.lightningTimer -= dt;
        if (S.lightningTimer <= 0) {
          S.lightningTimer = 7 + Math.random() * 9;
          S.moonLight.intensity = S.baseMoonInt + 3.8;
          setTimeout(() => { if (S.alive && !S.paused) noiseBurst(0.65, 0.32, 180); }, 240 + Math.random() * 320);
        } else if (S.moonLight.intensity > S.baseMoonInt) {
          S.moonLight.intensity = Math.max(S.baseMoonInt, S.moonLight.intensity - dt * 11);
        }
      } else if (S.moonLight.intensity !== S.baseMoonInt) {
        S.moonLight.intensity = S.baseMoonInt;
      }

      if (S.gameMode === 'survival' || S.wave >= 1) {
        S.flareTimer -= dt;
        if (S.flareTimer <= 0) {
          S.flareTimer = 15 + Math.random() * 10;
          S.flareLife = 12.0;
          if (S.flareObj) {
            S.flareObj.visible = true;
            S.flareObj.position.set(-22 + Math.random() * 36, 26, (Math.random() - 0.5) * 10);
            if (S.flareLight) S.flareLight.position.copy(S.flareObj.position);
          }
        }
      }
      if (S.flareLife > 0 && S.flareObj && S.flareLight) {
        S.flareLife -= dt;
        S.flareObj.position.y -= dt * 1.15;
        S.flareLight.position.copy(S.flareObj.position);
        const fFrac = Math.min(1, S.flareLife / 2.2);
        S.flareLight.intensity = fFrac * (48 + Math.sin(t * 19) * 6);
        if (S.flareLife <= 0) { S.flareObj.visible = false; S.flareLight.intensity = 0; }
      }

      const isFinalFlag = S.storyMission?.phases?.[S.storyPhase]?.type === 'raise_flag';
      if ((S.gameMode === 'survival' || S.wave >= 1) && !isFinalFlag) {
        S.artilleryTimer -= dt;
        if (S.artilleryTimer <= 0) {
          S.artilleryTimer = 8 + Math.random() * 5;
          spawnArtilleryBlast(-45 + Math.random() * 55, 1.5, (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 11));
        }
      }

      updateEnemies(dt, t);
      updateStory(dt, t);

      const rem = S.toSpawn + S.enemies.filter(e => !e.userData.dead).length + (S.tankette && !S.tankette.userData.dead ? 1 : 0);
      const chIdx = S.gameMode === 'survival' ? (S.wave % 4) : Math.min(9, S.wave);
      if (!S.midWaveRadioSent && rem > 0 && rem <= Math.ceil(S.waveInitialCount / 2)) {
        S.midWaveRadioSent = true;
        showRadio(MID_WAVE_RADIOS[chIdx][0], MID_WAVE_RADIOS[chIdx][1], 6.0, `mid_${chIdx}`);
        if (S.storyMission && !S.storyMission.phases && S.storyMission.storyMid) {
          showStorySubtitle(S.storyMission.storyMid[0], S.storyMission.storyMid[1], 6.5);
        }
      }
      if (S.toSpawn > 0) {
        S.spawnTimer -= dt;
        if (S.spawnTimer <= 0) {
          spawnEnemy(); S.toSpawn--;
          S.spawnTimer = S.gameMode === 'survival' ? Math.max(0.55, 1.1 - S.wave * 0.04) : 1.1;
          updateHUD();
        }
      } else if (S.enemies.length === 0 && (!S.tankette || S.tankette.userData.dead) && !S.cinematic) {
        if (S.gameMode === 'survival') {
          openShop(() => startWave(S.wave + 1));
        }
      }
    }
  }

  if (!S.paused && !S.inventoryOpen && !S.shopOpen && !S.tacticalBrief) {
    for (let i = S.effects.length - 1; i >= 0; i--) {
      const fx = S.effects[i]; fx.life -= dt;
      if (fx.light) fx.obj.intensity = Math.max(0, fx.life / fx.max) * fx.baseInt;
      else if (fx.line) fx.obj.material.opacity = Math.max(0, fx.life / fx.max) * 0.95;
      else { fx.obj.material.opacity = Math.max(0, fx.life / fx.max); fx.obj.scale.multiplyScalar(1 + dt * (fx.grow || 2)); }
      if (fx.life <= 0) {
        S.scene.remove(fx.obj);
        if (!fx.sharedGeo && fx.obj.geometry) fx.obj.geometry.dispose();
        if (fx.obj.material) fx.obj.material.dispose();
        S.effects.splice(i, 1);
      }
    }
  }

  S.camera.updateMatrixWorld();
  updateDamageNumbers((S.paused || S.inventoryOpen || S.shopOpen || S.tacticalBrief) ? 0 : dt);
  updateObjectiveMarker();
  updateGrenadeIndicator();
  if (S.postFX) {
    if (S.postFX.setLook) {
      S.postFX.setLook({
        cineMix: S.cinematic ? 0.38 : 0.0,
        chroma: Math.min(1.0, (S.damagePulse || 0) * 0.85 + (S.shellshockT > 0 ? 0.9 : 0))
      });
    }
    S.postFX.render(t);
  } else S.renderer.render(S.scene, S.camera);
}
if (worldReady) animate();

document.addEventListener('visibilitychange', () => {
  S.visibilityEvents = (S.visibilityEvents || 0) + 1;
  if (document.hidden) {
    if (S.alive && !S.paused && !S.cinematic && !S.shopOpen && !S.tacticalBrief && !S.inventoryOpen && !S.squadWheelOpen) pauseGame();
    stopNarration();
    setAudioSuspended(true);
  } else {
    clock.getDelta();
    setAudioSuspended(false);
  }
});

// ---------- automation / capture / debug API ----------
const debugEnabled = (location.hostname === 'localhost' || location.hostname === '127.0.0.1') &&
  (new URLSearchParams(location.search).get('e2e') === '1' || new URLSearchParams(location.search).get('debug') === '1');

if (debugEnabled) {
window.__capture = () => {
  if (S.postFX) S.postFX.render(clock.elapsedTime);
  else S.renderer.render(S.scene, S.camera);
  const w = S.renderer.domElement.width, h = S.renderer.domElement.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.drawImage(S.renderer.domElement, 0, 0, w, h);
  x.textBaseline = 'top';
  x.fillStyle = 'rgba(0,0,0,0.42)'; x.fillRect(0, 0, w, 108);
  x.font = 'bold 28px "Microsoft YaHei", sans-serif'; x.fillStyle = '#e8c87a';
  x.fillText('卢沟桥 · 七七事变 · 1937–1945', 26, 18);
  x.font = '12px sans-serif'; x.fillStyle = '#b9b4a6';
  x.fillText(($('chapterTitle')?.textContent || 'GUERRA DE RESISTENCIA CHINA (1937–1945)').toUpperCase(), 26, 56);
  x.font = '13px sans-serif'; x.fillStyle = '#d8d2c4';
  const objText = S.storyObjectiveText || 'Contener el asalto japonés';
  x.fillText('OBJETIVO: ' + objText + ' · ' + ($('modeLabel')?.textContent || '') + ' ' + ($('wave')?.textContent || '') + ($('waveTotal')?.textContent || '') + ' · ' + S.stats.score + ' pts', 26, 82);
  x.fillStyle = '#b9b4a6'; x.font = '11px sans-serif'; x.fillText('BLINDAJE / SALUD', 28, h - 54);
  x.fillStyle = '#101a20'; x.fillRect(28, h - 40, 220, 6);
  x.fillStyle = '#56d8ff'; x.fillRect(28, h - 40, 220 * (S.player.armor / 50), 6);
  x.fillStyle = '#1a1a18'; x.fillRect(28, h - 30, 220, 10);
  x.fillStyle = '#d5a23c'; x.fillRect(28, h - 30, 220 * (S.player.hp / 100), 10);
  return c.toDataURL('image/png');
};

window.__state = () => {
  const tu = S.tankette ? S.tankette.userData : null;
  const cs = getCrosshairState();
  return {
    alive: S.alive, paused: S.paused, hp: Math.round(S.player.hp), armor: Math.round(S.player.armor),
    wave: S.wave, gameMode: S.gameMode, diffKey: S.diffKey, gfxLevel: S.gfxLevel, drsScale: +S.drsScale.toFixed(2),
    ammo: WEAPONS[S.current].ammo, reserve: WEAPONS[S.current].reserve, currentWeapon: S.current,
    mp18Owned: S.mp18Owned, mp18Tier: S.mp18Tier,
    grenades: S.grenades, molotovs: S.molotovs, bandages: S.bandages, mortarStrikes: S.mortarStrikes,
    molotovZones: S.molotovZones.length, alliedMortars: S.alliedMortars.length,
    enemyGrenades: S.enemyGrenades.length, enemyMortars: S.enemyMortars.length,
    mgMounted: S.mgMounted, score: S.stats.score,
    enemies: S.enemies.filter(e => !e.userData.dead).length,
    enemyRoles: S.enemies.filter(e => !e.userData.dead).map(e => e.userData.role),
    tanketteHp: tu ? tu.hp : 0,
    tanketteParts: tu ? { tracksBroken: tu.tracksBroken, visorBroken: tu.visorBroken, turretBroken: tu.turretBroken } : null,
    squadOrder: S.squadOrder, squadWheelOpen: S.squadWheelOpen, shopOpen: S.shopOpen,
    allyStates: S.defenders.slice(0, 2).map(d => ({ callsign: d.callsign, hp: Math.round(d.hp ?? 100), downed: Boolean(d.downed), boosted: (d.reviveBoostTimer || 0) > 0 })),
    inventoryOpen: S.inventoryOpen, inventory: { ...S.inventory }, inventoryUsedSlots: getInventoryUsedSlots(),
    lootDrops: S.lootDrops.length, boostTimer: +S.boostTimer.toFixed(2),
    holdingBreath: Boolean(S.holdingBreath), breathStamina: +S.breathStamina.toFixed(2), breathExhausted: Boolean(S.breathExhausted),
    bayonetCd: +S.bayonetCd.toFixed(2),
    theater: S.currentTheater, storyPhase: S.storyPhase, storyProgress: S.storyProgress,
    plantedBombs: S.plantedBombs.length, storyTargetsLeft: S.storyTargets.filter(t => !t.destroyed).length,
    storyWaypoint: S.storyWaypoint, storyFlagRaised: S.storyFlagRaised, shellshock: +(S.shellshockT || 0).toFixed(2),
    tacticalBrief: !!S.tacticalBrief,
    medals: [...(S.records.medals || [])],
    sandbagsIntact: S.sandbagClusters.filter(c => !c.broken).length,
    barrelsIntact: S.explosiveBarrels.filter(b => !b.exploded).length,
    rainActive: S.rainActive, frames: S.frameCount, toSpawn: S.toSpawn, crouching: S.crouching, aiming: S.aiming,
    thirdPerson: S.thirdPerson, pos: S.player.pos.toArray().map(v => +v.toFixed(2)),
    onGround: S.player.onGround, feetY: +S.player.feetY.toFixed(3), velY: +S.player.velY.toFixed(2),
    yaw: +S.yaw.toFixed(4), pitch: +S.pitch.toFixed(4),
    streak: S.streakCount, streakTimer: +S.streakTimer.toFixed(2),
    crosshairGap: cs.gap, crosshairBloom: cs.bloom, damageNumbers: cs.dmgCount,
    killfeedCount: $('killfeed') ? $('killfeed').children.length : 0,
    pointerLocked: document.pointerLockElement === S.renderer.domElement,
    cinematic: S.cinematic ? S.cinematic.type : null,
    stats: { ...S.stats }
  };
};

window.__demo = {
  positions: () => S.enemies.map(e => [+e.position.x.toFixed(1), +e.position.z.toFixed(1)]),
  bring: () => S.enemies.forEach((e, i) => { if (!e.userData.dead) e.position.set(20 - i * 4, DECK_TOP, -0.6 + i * 0.6); }),
  spawn: (n = 4, role = 'rifleman', lane = 'main') => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const e = makeEnemy(role, lane);
      e.position.set(lane === 'rail' ? -36 - i * 3 : -38 - i * 3, DECK_TOP, lane === 'rail' ? -13.1 : (Math.random() - 0.5) * 5.2);
      S.scene.add(e); S.enemies.push(e); S.enemyHitboxes.push(e.userData.torso, e.userData.head);
      out.push(e);
    }
    updateHUD();
    return out.length;
  },
  spawnTankette: () => spawnTankette(),
  detonateBarrel: (idx = 0) => { if (S.explosiveBarrels[idx]) detonateBarrel(S.explosiveBarrels[idx]); },
  hitSandbag: (idx = 0, dmg = 140) => { if (S.sandbagClusters[idx]) damageSandbagCluster(S.sandbagClusters[idx], dmg); },
  damageTank: (dmg = 140, part = 'tracks') => damageTankette(dmg, part === 'visor', null, 'Fusil', null, part),
  hurt: (dmg = 40) => applyPlayerDamage(dmg, new THREE.Vector3(-10, DECK_TOP, 0)),
  setPos: (x, z, feetY = DECK_TOP) => { S.player.feetY = feetY; S.player.pos.set(x, feetY + S.eyeHeight, z); S.player.velY = 0; S.player.onGround = true; },
  enemyHP: () => S.enemies.map(e => Math.round(e.userData.hp)),
  shoot: () => shoot(),
  switchWeapon: (w) => switchWeapon(w),
  reload: () => startReload(),
  skipCinematic: () => { if (S.cinematic) endCinematic(); if (S.tacticalBrief) closeTacticalBriefing(); },
  beginDirect: () => beginGame(true),
  reapplyAssets: () => applyLoadedModels(),
  resourceStats: () => ({ sceneCount: S.scene.children.length, defenders: S.defenders.length, weaponChildren: Object.fromEntries(Object.entries(S.vmRes.groups).map(([key, group]) => [key, group.children.length])) }),
  transitionChapter: (ch = 0) => transitionToChapter(ch),
  openShop: () => openShop(() => startWave(S.wave + 1)),
  closeShop: () => closeShop(),
  openInventory: () => openInventory(),
  closeInventory: () => closeInventory(true),
  spawnLoot: (id = 'intel_doc', dx = 0, dz = 0) => spawnLootDrop(id, S.player.pos.x + dx, S.player.pos.z + dz, 0.05, S.player.feetY),
  useInvItem: (id) => useInventoryItem(id),
  startChapter: async (ch = 4) => {
    S.gameMode = 'campaign';
    S.startChapter = ch;
    await loadManifest();
    await ensureChapterAssets(ch);
    applyLoadedModels();
    beginGame(true);
  },
  clearEnemies: () => {
    S.toSpawn = 0;
    for (const e of S.enemies) {
      if (!e.userData.dead) killEnemy(e, true, { weapon: 'E2E' });
      if (e.userData.living) e.userData.living.dispose();
      S.scene.remove(e);
    }
    S.enemies.length = 0;
    if (S.tankette && !S.tankette.userData.dead) damageTankette(9999, true, null, 'E2E', 'blast', 'visor');
  },
  storyInteract: () => tryStoryInteract(),
  fastForwardHold: (sec = 22) => { if (S.storyHoldTimer > 0) S.storyHoldTimer = Math.max(0.05, S.storyHoldTimer - sec); },
  quickBayonet: () => triggerQuickBayonet(),
  spawnEnemyGrenadeNear: (dx = -1.6, dz = 0.2) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.42, 0.22) }));
    m.position.set(S.player.pos.x + dx, DECK_TOP + 0.12, S.player.pos.z + dz);
    S.scene.add(m);
    S.enemyGrenades.push({ mesh: m, vel: new THREE.Vector3(0, 0, 0), life: 3.5 });
    return S.enemyGrenades.length;
  },
  damageAlly: (idx = 0, dmg = 100) => S.defenders[idx] ? damageSquadmate(S.defenders[idx], dmg) : false,
  reviveAlly: () => tryReviveSquadmate(),
  throwbackGrenade: () => tryThrowbackEnemyGrenade(),
  showBriefing: (ch = 0) => showTacticalBriefing(ch, null),
  setOrder: (ord) => setSquadOrder(ord),
  touch: (mode) => { S.touchMode = mode; syncTouchControlsVisibility(); },
  assets: () => Object.keys(S.ASSETS),
  animStats: () => ({
    enemy: (S.ASSET_ANIMS.enemy || []).map(c => c.name),
    enemy_officer: (S.ASSET_ANIMS.enemy_officer || []).map(c => c.name),
    enemy_sniper: (S.ASSET_ANIMS.enemy_sniper || []).map(c => c.name),
    chinese: (S.ASSET_ANIMS.chinese || []).map(c => c.name),
    chinese_m35: (S.ASSET_ANIMS.chinese_m35 || []).map(c => c.name),
    chinese_8route: (S.ASSET_ANIMS.chinese_8route || []).map(c => c.name)
  }),
  spawnShowcase: () => {
    window.__demo.clearEnemies();
    const specs = [
      { role: 'rifleman', x: 18.8, z: -1.8 },
      { role: 'officer', x: 18.2, z: 0.0 },
      { role: 'sniper', x: 18.8, z: 1.8 }
    ];
    for (const sp of specs) {
      const e = makeEnemy(sp.role, 'main');
      e.position.set(sp.x, DECK_TOP, sp.z);
      e.rotation.y = Math.PI / 2;
      e.userData.stopDist = 999;
      S.scene.add(e); S.enemies.push(e); S.enemyHitboxes.push(e.userData.torso, e.userData.head);
    }
    updateHUD();
    return S.enemies.length;
  },
  toggleThirdPerson: () => { toggleCameraMode(); return S.thirdPerson; },
  measureScales: () => {
    const boxSize = (obj) => {
      if (!obj) return null;
      obj.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(obj);
      const sz = b.getSize(new THREE.Vector3());
      return { x: +sz.x.toFixed(2), y: +sz.y.toFixed(2), z: +sz.z.toFixed(2), minY: +b.min.y.toFixed(2), maxY: +b.max.y.toFixed(2) };
    };
    return {
      eyeHeight: +S.eyeHeight.toFixed(2),
      enemy: boxSize(S.enemies[0]?.userData?.model || S.enemies[0]),
      ally: boxSize(S.defenders[0]?.s),
      avatar: boxSize(S.playerAvatarBody),
      tankette: boxSize(S.tankette)
    };
  },
  sceneCount: () => S.scene.children.length,
  frameCount: () => S.frameCount,
  state: () => ({ alive: S.alive, paused: S.paused, cinematic: Boolean(S.cinematic), shopOpen: S.shopOpen, tacticalBrief: Boolean(S.tacticalBrief), inventoryOpen: S.inventoryOpen, squadWheelOpen: S.squadWheelOpen, hidden: document.hidden, visibilityEvents: S.visibilityEvents || 0 }),
  view: (y, p) => { S.yaw = S.targetYaw = y; if (p !== undefined) S.pitch = S.targetPitch = p; S.recoilPitch = 0; S.camera.rotation.y = S.yaw; S.camera.rotation.x = S.pitch; }
};
}

// ---------- boot & UI listeners ----------
function setLoadProgress(loaded, total, label = 'CARGANDO MODELOS 3D') {
  const percent = total > 0 ? Math.round(loaded * 100 / total) : 100;
  if ($('loadText')) $('loadText').textContent = `${label} (${loaded}/${total})…`;
  if ($('loadBar')) $('loadBar').style.width = percent + '%';
  if ($('loadBarWrap')) $('loadBarWrap').setAttribute('aria-valuenow', String(percent));
}

function applyLoadedModels() {
  applyWorldModels();
  applyWeaponModels();
  applySquadModels();
  applyGraphics(S.gfxLevel);
}

function setStartControlsEnabled(enabled) {
  document.querySelectorAll('[data-requires-assets]').forEach(button => { button.disabled = !enabled; });
}

let startingGame = false;

async function startWithAssets(skipCine = false) {
  if (startingGame) return;
  startingGame = true;
  setStartControlsEnabled(false);
  if ($('loading')) $('loading').classList.remove('hidden');
  setLoadProgress(0, 0, 'PREPARANDO CAMPAÑA');
  try {
    await loadManifest();
    const chapter = S.gameMode === 'campaign' ? S.startChapter : 0;
    await ensureChapterAssets(chapter, {
      onProgress: (loaded, total) => setLoadProgress(loaded, total, 'CARGANDO MODELOS 3D')
    });
    applyLoadedModels();
    renderAllMedals();
    updateRecordBanner();
    if ($('loading')) $('loading').classList.add('hidden');
    beginGame(skipCine);
  } catch (error) {
    console.error('No se pudo preparar la partida:', error);
    if ($('loading')) $('loading').classList.add('hidden');
    if ($('intro')) $('intro').classList.remove('hidden');
    if ($('loadText')) $('loadText').textContent = 'NO SE PUDO PREPARAR LA PARTIDA · REINTENTA';
    if ($('bootStatus')) $('bootStatus').textContent = 'No se pudo preparar la partida. Vuelve a intentarlo.';
  } finally {
    startingGame = false;
    setStartControlsEnabled(true);
  }
}

function boot() {
  loadRecords();
  applyGraphics(S.gfxLevel);
  renderAllMedals();
  updateRecordBanner();
  if ($('loading')) $('loading').classList.add('hidden');
  if ($('intro')) $('intro').classList.remove('hidden');
  setStartControlsEnabled(true);
  if ($('bootStatus')) $('bootStatus').textContent = 'Listo para desplegar. Los modelos se cargarán al comenzar.';
  loadManifest().then(() => scheduleCorePreload());
}
if (worldReady) boot();

function bindPillGroup(containerId, attr, onSelect) {
  const wrap = $(containerId);
  if (!wrap) return;
  wrap.addEventListener('click', ev => {
    const btn = ev.target.closest('button');
    if (!btn || !wrap.contains(btn)) return;
    wrap.querySelectorAll('button').forEach(b => {
      b.classList.remove('active');
      b.setAttribute('aria-pressed', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-pressed', 'true');
    onSelect(btn.dataset[attr], btn);
  });
}

bindPillGroup('modePills', 'mode', val => {
  S.gameMode = (val === 'survival') ? 'survival' : 'campaign';
  if ($('chapterPickRow')) $('chapterPickRow').classList.toggle('hidden', S.gameMode !== 'campaign');
  updateRecordBanner();
});
bindPillGroup('chapterPills', 'ch', val => { S.startChapter = Math.max(0, Math.min(9, parseInt(val, 10) || 0)); });
bindPillGroup('diffPills', 'diff', val => { if (DIFFS[val]) S.diffKey = val; });
bindPillGroup('gfxPills', 'gfx', val => { applyGraphics(val); });

if ($('squadButtons')) {
  $('squadButtons').addEventListener('click', ev => {
    const btn = ev.target.closest('button');
    if (btn && btn.dataset.order) setSquadOrder(btn.dataset.order);
  });
}

$('startBtn')?.addEventListener('click', () => { initAudio(); startWithAssets(false); });
$('continueCampaignBtn')?.addEventListener('click', () => {
  initAudio();
  S.gameMode = 'campaign';
  S.startChapter = Math.max(0, Math.min(9, S.records.lastChapter || 0));
  if ($('modePills')) {
    $('modePills').querySelectorAll('button').forEach(b => {
      const active = b.dataset.mode === 'campaign';
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  }
  if ($('chapterPickRow')) $('chapterPickRow').classList.remove('hidden');
  if ($('chapterPills')) {
    $('chapterPills').querySelectorAll('button').forEach(b => {
      const active = parseInt(b.dataset.ch, 10) === S.startChapter;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  }
  startWithAssets(false);
});
$('skipIntroStartBtn')?.addEventListener('click', () => { initAudio(); startWithAssets(true); });
$('cineSkip')?.addEventListener('click', () => { initAudio(); endCinematic(); });
$('tacSkipBtn')?.addEventListener('click', () => { initAudio(); closeTacticalBriefing(); });
$('shopContinueBtn')?.addEventListener('click', () => { initAudio(); closeShop(); });
$('openCodexIntroBtn')?.addEventListener('click', () => openModal($('codex'), $('codexTitle')));
$('openCodexOutroBtn')?.addEventListener('click', () => openModal($('codex'), $('codexTitle')));
$('closeCodexBtn')?.addEventListener('click', () => closeModal($('codex')));
$('webglRetryBtn')?.addEventListener('click', () => location.reload());
$('webglInfoBtn')?.addEventListener('click', () => {
  closeModal($('webglFallback'));
  openModal($('codex'), $('codexTitle'));
});
$('webglFallback')?.addEventListener('cancel', event => event.preventDefault());
$('resumeBtn')?.addEventListener('click', resumeGame);
$('pause')?.addEventListener('close', () => { if (S.paused && !$('pause')?.open) resumeGame(); });
['gameover', 'outro'].forEach(id => $(id)?.addEventListener('cancel', event => event.preventDefault()));
$('retryBtn')?.addEventListener('click', () => { initAudio(); retryCurrentWave(); });
$('againBtn')?.addEventListener('click', () => { initAudio(); S.startChapter = 0; beginGame(false); });
$('pauseRestartBtn')?.addEventListener('click', () => { initAudio(); retryCurrentWave(); });
$('pauseMenuBtn')?.addEventListener('click', returnToMenu);
$('gameoverMenuBtn')?.addEventListener('click', returnToMenu);
$('outroMenuBtn')?.addEventListener('click', returnToMenu);
$('muteBtn')?.addEventListener('click', toggleMute);

$('fpsBtn')?.addEventListener('click', () => {
  S.showFps = !S.showFps;
  $('fpsBox')?.classList.toggle('hidden', !S.showFps);
  $('fpsBtn').textContent = 'FPS: ' + (S.showFps ? 'ON' : 'OFF');
  S.fpsFrames = 0; S.fpsClock = performance.now();
});

const A11Y_KEY = 'mp1937_a11y_v1';
function loadA11yPrefs() {
  try {
    const prefs = JSON.parse(localStorage.getItem(A11Y_KEY) || '{}');
    S.highContrast = !!prefs.highContrast;
    S.largeSubs = !!prefs.largeSubs;
  } catch {
    S.highContrast = false;
    S.largeSubs = false;
  }
}
function syncA11yPrefs() {
  document.body.classList.toggle('high-contrast', !!S.highContrast);
  document.body.classList.toggle('large-subs', !!S.largeSubs);
  if ($('highContrastBtn')) {
    $('highContrastBtn').textContent = 'ALTO CONTRASTE: ' + (S.highContrast ? 'SÍ' : 'NO');
    $('highContrastBtn').setAttribute('aria-pressed', String(!!S.highContrast));
  }
  if ($('largeSubsBtn')) {
    $('largeSubsBtn').textContent = 'SUBTÍTULOS GRANDES: ' + (S.largeSubs ? 'SÍ' : 'NO');
    $('largeSubsBtn').setAttribute('aria-pressed', String(!!S.largeSubs));
  }
  try {
    localStorage.setItem(A11Y_KEY, JSON.stringify({ highContrast: !!S.highContrast, largeSubs: !!S.largeSubs }));
  } catch { }
}
loadA11yPrefs();
syncA11yPrefs();

$('highContrastBtn')?.addEventListener('click', () => {
  S.highContrast = !S.highContrast;
  syncA11yPrefs();
});
$('largeSubsBtn')?.addEventListener('click', () => {
  S.largeSubs = !S.largeSubs;
  syncA11yPrefs();
});

$('touchBtn')?.addEventListener('click', () => {
  const order = ['auto', 'on', 'off'];
  S.touchMode = order[(order.indexOf(S.touchMode) + 1) % 3];
  $('touchBtn').textContent = 'TÁCTIL: ' + (S.touchMode === 'auto' ? 'AUTO' : (S.touchMode === 'on' ? 'SÍ' : 'NO'));
  syncTouchControlsVisibility();
});

$('sensRange')?.addEventListener('input', e => {
  S.mouseSens = parseFloat(e.target.value);
  if ($('sensVal')) $('sensVal').textContent = S.mouseSens.toFixed(2) + '×';
});
$('musicRange')?.addEventListener('input', e => {
  S.musicVol = parseFloat(e.target.value);
  if ($('musicVal')) $('musicVal').textContent = Math.round(S.musicVol * 100) + '%';
});
$('sfxRange')?.addEventListener('input', e => {
  S.sfxVol = parseFloat(e.target.value);
  if ($('sfxVal')) $('sfxVal').textContent = Math.round(S.sfxVol * 100) + '%';
  syncAmbientVolume();
});
$('voiceRange')?.addEventListener('input', e => {
  S.voiceVol = parseFloat(e.target.value);
  if ($('voiceVal')) $('voiceVal').textContent = Math.round(S.voiceVol * 100) + '%';
});
