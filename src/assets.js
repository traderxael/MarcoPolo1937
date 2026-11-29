import { GLTFLoader } from '../loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../libs/meshopt_decoder.module.js';
import { MODEL_URLS } from './config.js';
import { S } from './state.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

const pending = new Map();
const cinematicPending = new Map();
let manifestPromise = null;

const CORE_MODELS = ['enemy', 'enemy_officer', 'chinese', 'rifle', 'pistol', 'sword', 'lion', 'gate', 'mp18'];
const CHAPTER_MODELS = {
  0: [],
  1: ['enemy_sniper'],
  2: ['enemy_sniper'],
  3: ['enemy_sniper', 'tankette'],
  4: ['enemy_sniper', 'chinese_8route', 'truck', 'cannon'],
  5: ['enemy_sniper', 'chinese_m35', 'cannon'],
  6: ['enemy_sniper', 'chinese_m35'],
  7: ['enemy_sniper', 'chinese_8route', 'truck'],
  8: ['enemy_sniper', 'chinese_m35'],
  9: ['enemy_sniper', 'chinese_m35', 'tankette', 'cannon']
};

export function loadManifest() {
  if (!manifestPromise) {
    manifestPromise = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch('./assets/gflow/manifest.lock.json', { signal: controller.signal });
        const manifest = response.ok ? await response.json() : {};
        S.manifestLock = manifest || {};
        return S.manifestLock;
      } catch {
        S.manifestLock = {};
        return S.manifestLock;
      } finally {
        clearTimeout(timer);
      }
    })();
  }
  return manifestPromise;
}

function modelUrls() {
  const urls = { ...MODEL_URLS };
  for (const [key, value] of Object.entries(S.manifestLock?.models || {})) {
    if (value) urls[key] = value;
  }
  return urls;
}

async function fetchGltf(url, timeoutMs, retries) {
  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = await response.arrayBuffer();
      const basePath = url.slice(0, url.lastIndexOf('/') + 1);
      return await loader.parseAsync(buffer, basePath);
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timer);
    }
  }
  console.warn(`GLTF no cargado: ${url}`, lastError);
  return null;
}

async function loadOne(key, url, timeoutMs, retries) {
  if (S.ASSETS[key]) return true;
  const gltf = await fetchGltf(url, timeoutMs, retries);
  if (!gltf) return false;
  S.ASSETS[key] = gltf.scene;
  S.ASSET_ANIMS[key] = gltf.animations || [];
  return true;
}

async function runPool(items, worker, concurrency = 3) {
  let index = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index++];
      await worker(current);
    }
  });
  await Promise.all(runners);
}

export async function ensureModels(keys, { onProgress, timeoutMs = 20000, retries = 1, concurrency = 3 } = {}) {
  const urls = modelUrls();
  const uniqueKeys = [...new Set(keys)].filter(key => urls[key] && !S.ASSETS[key]);
  let completed = 0;
  const total = uniqueKeys.length;
  S.assetProgress = total > 0 ? 0 : 1;
  if (onProgress) onProgress(0, total);
  await runPool(uniqueKeys, async key => {
    const job = pending.get(key) || loadOne(key, urls[key], timeoutMs, retries).finally(() => pending.delete(key));
    pending.set(key, job);
    await job;
    completed++;
    S.assetProgress = total > 0 ? completed / total : 1;
    if (onProgress) onProgress(completed, total);
  }, concurrency);
  return uniqueKeys.every(key => Boolean(S.ASSETS[key]));
}

export async function ensureCoreAssets(options = {}) {
  const ok = await ensureModels(CORE_MODELS, options);
  S.coreAssetsReady = ok;
  return ok;
}

export async function ensureChapterAssets(chapter = 0, options = {}) {
  const keys = [...CORE_MODELS, ...(CHAPTER_MODELS[chapter] || [])];
  return ensureModels(keys, options);
}

export async function ensureCinematicScene(type, { timeoutMs = 20000, retries = 1 } = {}) {
  await loadManifest();
  const url = S.manifestLock?.scenes?.[type];
  if (!url) return null;
  if (S.CINEMATIC_ASSETS[type]) return S.CINEMATIC_ASSETS[type];
  const job = cinematicPending.get(type) || fetchGltf(url, timeoutMs, retries).then(gltf => {
    if (gltf) S.CINEMATIC_ASSETS[type] = gltf;
    return gltf;
  }).finally(() => cinematicPending.delete(type));
  cinematicPending.set(type, job);
  return job;
}

export function scheduleCorePreload(delayMs = 1500) {
  setTimeout(() => {
    ensureCoreAssets().then(() => {
      S.hooks.applyLoadedAssets?.();
    });
  }, delayMs);
}
