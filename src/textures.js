import * as THREE from 'three';

function makeCanvas(w, h, { readback = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: readback })];
}

function makeHeightCanvas(w, h) {
  return makeCanvas(w, h, { readback: true });
}

function makeTex(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function heightToNormalCanvas(heightCanvas, strength = 2.4) {
  const w = heightCanvas.width, h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d');
  const src = hCtx.getImageData(0, 0, w, h).data;
  const [nCvs, nCtx] = makeCanvas(w, h);
  const out = nCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);
      let nx = (hL - hR) * strength;
      let ny = (hU - hD) * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const idx = (y * w + x) * 4;
      dst[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nCtx.putImageData(out, 0, 0);
  return nCvs;
}

const _bannerCache = new Map();

export function makeBannerMaterial(zhText, subText = '', bgHex = '#4f2018', fgHex = '#f2dca0') {
  const key = `${zhText}|${subText}|${bgHex}|${fgHex}`;
  if (_bannerCache.has(key)) return _bannerCache.get(key);

  const [cvs, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle fabric weave & weathered border
  ctx.strokeStyle = fgHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 2;
  for (let y = 8; y < 256; y += 12) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fgHex;
  ctx.font = 'bold 74px "Microsoft YaHei","SimHei",serif';
  ctx.fillText(zhText, 256, subText ? 108 : 128);
  if (subText) {
    ctx.font = 'bold 26px "Microsoft YaHei","Segoe UI",sans-serif';
    ctx.fillStyle = '#fff0cc';
    ctx.fillText(subText, 256, 188);
  }

  const tex = makeTex(cvs, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.85,
    metalness: 0.05,
    emissive: new THREE.Color(bgHex).multiplyScalar(0.18)
  });
  _bannerCache.set(key, m);
  return m;
}

let _rocFlagMat = null;
export function makeROCFlagMaterial() {
  if (_rocFlagMat) return _rocFlagMat;
  const [cvs, ctx] = makeCanvas(256, 160);
  // Historical 1937–1945 Republic of China national flag (Red ground, blue canton, 12-ray white sun)
  ctx.fillStyle = '#b91f1b';
  ctx.fillRect(0, 0, 256, 160);
  ctx.fillStyle = '#142c72';
  ctx.fillRect(0, 0, 128, 80);

  const cx = 64, cy = 40;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const ang = (i * Math.PI) / 12;
    const rad = i % 2 === 0 ? 27 : 13;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#142c72';
  ctx.beginPath(); ctx.arc(cx, cy, 14.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx, cy, 11.5, 0, Math.PI * 2); ctx.fill();

  const tex = makeTex(cvs, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  _rocFlagMat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color(0x3a0f0a),
    roughness: 0.68,
    metalness: 0.04,
    side: THREE.DoubleSide
  });
  return _rocFlagMat;
}

export function createPBRTextures() {
  // 1. Lugouqiao stone cobblestone (color + roughness puddles + bump + normal)
  const size = 256;
  const [cCol, xCol] = makeCanvas(size, size);
  const [cRgh, xRgh] = makeCanvas(size, size);
  const [cBmp, xBmp] = makeHeightCanvas(size, size);

  xCol.fillStyle = '#4f4a41';
  xCol.fillRect(0, 0, size, size);
  xRgh.fillStyle = '#dcdcdc';
  xRgh.fillRect(0, 0, size, size);
  xBmp.fillStyle = '#505050';
  xBmp.fillRect(0, 0, size, size);

  const rows = 8, cols = 4;
  const rw = size / cols, rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (rw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * rw + off + 3;
      const by = r * rh + 3;
      const bw = rw - 6;
      const bh = rh - 6;
      const shade = 92 + ((r * 17 + c * 31) & 31);
      xCol.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 12})`;
      xCol.fillRect(bx, by, bw, bh);

      const bmpVal = 175 + ((r * 13 + c * 29) & 47);
      xBmp.fillStyle = `rgb(${bmpVal}, ${bmpVal}, ${bmpVal})`;
      xBmp.fillRect(bx, by, bw, bh);

      const puddle = ((r + c * 2) % 5 === 0) ? 45 : (175 + ((r * 7 + c * 11) & 45));
      xRgh.fillStyle = `rgb(${puddle}, ${puddle}, ${puddle})`;
      xRgh.fillRect(bx, by, bw, bh);
    }
  }
  for (let i = 0; i < 900; i++) {
    const gx = (i * 73) % size;
    const gy = (i * 137) % size;
    xCol.fillStyle = (i % 2 === 0) ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    xCol.fillRect(gx, gy, 2, 2);
  }

  const cobbleMap = makeTex(cCol, 24, 3, true);
  const cobbleRgh = makeTex(cRgh, 24, 3, false);
  const cobbleBmp = makeTex(cBmp, 24, 3, false);
  const cobbleNrm = makeTex(heightToNormalCanvas(cBmp, 2.5), 24, 3, false);

  const cobbleMat = new THREE.MeshStandardMaterial({
    map: cobbleMap,
    roughnessMap: cobbleRgh,
    bumpMap: cobbleBmp,
    bumpScale: 0.04,
    normalMap: cobbleNrm,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.88,
    metalness: 0.08
  });

  // 2. Wanping aged grey-ochre stone masonry
  const [wCol, xwCol] = makeCanvas(256, 256);
  const [wBmp, xwBmp] = makeHeightCanvas(256, 256);
  xwCol.fillStyle = '#5c5448';
  xwCol.fillRect(0, 0, 256, 256);
  xwBmp.fillStyle = '#404040';
  xwBmp.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const off = (r % 2) * 32;
    for (let c = -1; c <= 4; c++) {
      const s = 104 + ((r * 19 + c * 23) & 23);
      xwCol.fillStyle = `rgb(${s + 10}, ${s + 2}, ${s - 8})`;
      xwCol.fillRect(c * 64 + off + 2, r * 32 + 2, 60, 28);
      const bv = 165 + ((r * c * 11) & 35);
      xwBmp.fillStyle = `rgb(${bv},${bv},${bv})`;
      xwBmp.fillRect(c * 64 + off + 2, r * 32 + 2, 60, 28);
    }
  }
  const wallMat = new THREE.MeshStandardMaterial({
    map: makeTex(wCol, 3, 2, true),
    bumpMap: makeTex(wBmp, 3, 2, false),
    bumpScale: 0.035,
    normalMap: makeTex(heightToNormalCanvas(wBmp, 2.2), 3, 2, false),
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.92,
    metalness: 0.04
  });
  const wallNrmCvs = heightToNormalCanvas(wBmp, 2.2);
  const parapetMat = new THREE.MeshStandardMaterial({
    map: makeTex(wCol, 34, 1, true),
    bumpMap: makeTex(wBmp, 34, 1, false),
    bumpScale: 0.038,
    normalMap: makeTex(wallNrmCvs, 34, 1, false),
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughness: 0.90,
    metalness: 0.04
  });

  // 3. Sandbag woven burlap
  const [sCol, xsCol] = makeCanvas(128, 128);
  const [sBmp, xsBmp] = makeHeightCanvas(128, 128);
  xsCol.fillStyle = '#8b7d5e';
  xsCol.fillRect(0, 0, 128, 128);
  xsBmp.fillStyle = '#808080';
  xsBmp.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    xsCol.fillStyle = (y % 8 === 0) ? 'rgba(0,0,0,0.10)' : 'rgba(255,245,220,0.06)';
    xsCol.fillRect(0, y, 128, 2);
    xsBmp.fillStyle = (y % 8 === 0) ? '#555' : '#aaa';
    xsBmp.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 4) {
    xsCol.fillStyle = (x % 8 === 0) ? 'rgba(0,0,0,0.08)' : 'rgba(255,245,220,0.05)';
    xsCol.fillRect(x, 0, 2, 128);
  }
  const sandMat = new THREE.MeshStandardMaterial({
    map: makeTex(sCol, 2, 2, true),
    bumpMap: makeTex(sBmp, 2, 2, false),
    bumpScale: 0.03,
    normalMap: makeTex(heightToNormalCanvas(sBmp, 1.6), 2, 2, false),
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.96,
    metalness: 0.01
  });

  // 4. Aged Chinese grey-reddish brick (Sihang, Taierzhuang, Zhengtai blockhouse)
  const [bCol, xbCol] = makeCanvas(256, 256);
  const [bBmp, xbBmp] = makeHeightCanvas(256, 256);
  xbCol.fillStyle = '#3c3631';
  xbCol.fillRect(0, 0, 256, 256);
  xbBmp.fillStyle = '#383838';
  xbBmp.fillRect(0, 0, 256, 256);
  const bRows = 12, bCols = 6;
  const bw = 256 / bCols, bh = 256 / bRows;
  for (let r = 0; r < bRows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= bCols; c++) {
      const tone = 72 + ((r * 23 + c * 37) & 31);
      const redShift = ((r * 7 + c * 13) % 3 === 0) ? 16 : 6;
      xbCol.fillStyle = `rgb(${tone + redShift}, ${tone + 2}, ${tone - 5})`;
      xbCol.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
      const bv = 170 + ((r * 11 + c * 17) & 47);
      xbBmp.fillStyle = `rgb(${bv},${bv},${bv})`;
      xbBmp.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }
  const brickMat = new THREE.MeshStandardMaterial({
    map: makeTex(bCol, 3, 2, true),
    bumpMap: makeTex(bBmp, 3, 2, false),
    bumpScale: 0.032,
    normalMap: makeTex(heightToNormalCanvas(bBmp, 2.3), 3, 2, false),
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.9,
    metalness: 0.05
  });

  // 5. Reinforced concrete with shell-pockmarks & roughness variation (Sihang, 1945 bunkers)
  const [ctCol, xctCol] = makeCanvas(256, 256);
  const [ctRgh, xctRgh] = makeCanvas(256, 256);
  const [ctBmp, xctBmp] = makeHeightCanvas(256, 256);
  xctCol.fillStyle = '#605e59';
  xctCol.fillRect(0, 0, 256, 256);
  xctRgh.fillStyle = '#cfcfcf';
  xctRgh.fillRect(0, 0, 256, 256);
  xctBmp.fillStyle = '#808080';
  xctBmp.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const px = (i * 97) % 256;
    const py = (i * 193) % 256;
    const sz = 2 + (i % 5);
    const v = 82 + (i % 34);
    xctCol.fillStyle = `rgba(${v},${v - 1},${v - 3},0.35)`;
    xctCol.fillRect(px, py, sz, sz);
    const rv = 140 + (i % 75);
    xctRgh.fillStyle = `rgb(${rv},${rv},${rv})`;
    xctRgh.fillRect(px, py, sz, sz);
    const bv = (i % 9 === 0) ? 55 : 145 + (i % 40);
    xctBmp.fillStyle = `rgb(${bv},${bv},${bv})`;
    xctBmp.fillRect(px, py, sz, sz);
  }
  const concreteMat = new THREE.MeshStandardMaterial({
    map: makeTex(ctCol, 2, 2, true),
    roughnessMap: makeTex(ctRgh, 2, 2, false),
    normalMap: makeTex(heightToNormalCanvas(ctBmp, 1.8), 2, 2, false),
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.86,
    metalness: 0.08
  });

  // 6. Mud & trench timber planks with rain puddle roughness (Changsha, Pingxingguan)
  const [mCol, xmCol] = makeCanvas(256, 256);
  const [mRgh, xmRgh] = makeCanvas(256, 256);
  const [mBmp, xmBmp] = makeHeightCanvas(256, 256);
  xmCol.fillStyle = '#3d3324';
  xmCol.fillRect(0, 0, 256, 256);
  xmRgh.fillStyle = '#8e8e8e';
  xmRgh.fillRect(0, 0, 256, 256);
  xmBmp.fillStyle = '#686868';
  xmBmp.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const shade = 52 + ((y * 3) & 23);
    xmCol.fillStyle = `rgb(${shade + 12}, ${shade + 2}, ${shade - 10})`;
    xmCol.fillRect(0, y + 3, 256, 25);
    xmBmp.fillStyle = '#b4b4b4';
    xmBmp.fillRect(0, y + 3, 256, 25);
    const puddle = ((y / 32) % 3 === 0) ? 42 : 168;
    xmRgh.fillStyle = `rgb(${puddle},${puddle},${puddle})`;
    xmRgh.fillRect(0, y + 3, 256, 25);
  }
  for (let i = 0; i < 420; i++) {
    const px = (i * 61) % 256;
    const py = (i * 113) % 256;
    xmCol.fillStyle = (i % 3 === 0) ? 'rgba(26,20,14,0.45)' : 'rgba(92,78,52,0.25)';
    xmCol.fillRect(px, py, 6, 4);
  }
  const mudTimberMat = new THREE.MeshStandardMaterial({
    map: makeTex(mCol, 12, 3, true),
    roughnessMap: makeTex(mRgh, 12, 3, false),
    normalMap: makeTex(heightToNormalCanvas(mBmp, 2.0), 12, 3, false),
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.78,
    metalness: 0.08
  });

  // 7. Radial blast crater decal
  const [crCvs, xCr] = makeCanvas(128, 128);
  const grad = xCr.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(14,12,10,0.92)');
  grad.addColorStop(0.45, 'rgba(28,22,16,0.72)');
  grad.addColorStop(0.8, 'rgba(35,30,24,0.22)');
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');
  xCr.fillStyle = grad;
  xCr.fillRect(0, 0, 128, 128);
  const craterTex = new THREE.CanvasTexture(crCvs);
  craterTex.colorSpace = THREE.SRGBColorSpace;
  const craterMat = new THREE.MeshBasicMaterial({
    map: craterTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });

  // 8. Military ammunition crate wood PBR (stenciled planks + iron corner straps)
  const [crWCol, xcwCol] = makeCanvas(256, 256);
  const [crWRgh, xcwRgh] = makeCanvas(256, 256);
  const [crWBmp, xcwBmp] = makeHeightCanvas(256, 256);
  xcwCol.fillStyle = '#56422c';
  xcwCol.fillRect(0, 0, 256, 256);
  xcwRgh.fillStyle = '#b8b8b8';
  xcwRgh.fillRect(0, 0, 256, 256);
  xcwBmp.fillStyle = '#808080';
  xcwBmp.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 42) {
    const sh = 74 + ((y * 5) & 23);
    xcwCol.fillStyle = `rgb(${sh + 14}, ${sh}, ${sh - 20})`;
    xcwCol.fillRect(0, y + 3, 256, 36);
    xcwBmp.fillStyle = '#adadad';
    xcwBmp.fillRect(0, y + 3, 256, 36);
    xcwCol.fillStyle = '#241b12';
    xcwCol.fillRect(0, y, 256, 3);
    xcwBmp.fillStyle = '#2c2c2c';
    xcwBmp.fillRect(0, y, 256, 3);
  }
  // Iron straps & military stencil
  xcwCol.fillStyle = '#2e3136';
  xcwCol.fillRect(10, 0, 18, 256);
  xcwCol.fillRect(228, 0, 18, 256);
  xcwRgh.fillStyle = '#585858';
  xcwRgh.fillRect(10, 0, 18, 256);
  xcwRgh.fillRect(228, 0, 18, 256);
  xcwCol.fillStyle = 'rgba(232,208,142,0.52)';
  xcwCol.font = 'bold 26px "Microsoft YaHei", sans-serif';
  xcwCol.textAlign = 'center';
  xcwCol.fillText('彈藥 1937', 128, 134);
  const crateMat = new THREE.MeshStandardMaterial({
    map: makeTex(crWCol, 1, 1, true),
    roughnessMap: makeTex(crWRgh, 1, 1, false),
    normalMap: makeTex(heightToNormalCanvas(crWBmp, 2.2), 1, 1, false),
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.82,
    metalness: 0.16
  });

  // 9. Explosive munitions/fuel drum PBR (crimson steel, hazard band, ribs)
  const [brCol, xbrCol] = makeCanvas(256, 256);
  const [brRgh, xbrRgh] = makeCanvas(256, 256);
  const [brBmp, xbrBmp] = makeHeightCanvas(256, 256);
  xbrCol.fillStyle = '#8b2419';
  xbrCol.fillRect(0, 0, 256, 256);
  xbrRgh.fillStyle = '#767676';
  xbrRgh.fillRect(0, 0, 256, 256);
  xbrBmp.fillStyle = '#7c7c7c';
  xbrBmp.fillRect(0, 0, 256, 256);
  xbrCol.fillStyle = '#d9b24c';
  xbrCol.fillRect(0, 92, 256, 44);
  xbrCol.fillStyle = '#241410';
  xbrCol.font = 'bold 28px "Microsoft YaHei", sans-serif';
  xbrCol.textAlign = 'center';
  xbrCol.fillText('危險 · EXPL', 128, 124);
  for (const ry of [62, 184]) {
    xbrCol.fillStyle = '#5e1710';
    xbrCol.fillRect(0, ry, 256, 10);
    xbrBmp.fillStyle = '#dcdcdc';
    xbrBmp.fillRect(0, ry, 256, 10);
  }
  for (let i = 0; i < 360; i++) {
    const px = (i * 79) % 256, py = (i * 149) % 256;
    xbrCol.fillStyle = i % 3 === 0 ? 'rgba(42,24,18,0.42)' : 'rgba(180,95,55,0.22)';
    xbrCol.fillRect(px, py, 6, 4);
    xbrRgh.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#4a4a4a';
    xbrRgh.fillRect(px, py, 6, 4);
  }
  const barrelMat = new THREE.MeshStandardMaterial({
    map: makeTex(brCol, 1, 1, true),
    roughnessMap: makeTex(brRgh, 1, 1, false),
    normalMap: makeTex(heightToNormalCanvas(brBmp, 2.3), 1, 1, false),
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.56,
    metalness: 0.48
  });

  // 10. Riveted olive-drab armor steel PBR (Type 94 Tankette, MG shield, bunkers)
  const [arCol, xarCol] = makeCanvas(256, 256);
  const [arRgh, xarRgh] = makeCanvas(256, 256);
  const [arBmp, xarBmp] = makeHeightCanvas(256, 256);
  xarCol.fillStyle = '#474d3e';
  xarCol.fillRect(0, 0, 256, 256);
  xarRgh.fillStyle = '#787878';
  xarRgh.fillRect(0, 0, 256, 256);
  xarBmp.fillStyle = '#808080';
  xarBmp.fillRect(0, 0, 256, 256);
  xarCol.strokeStyle = '#292d24';
  xarCol.lineWidth = 3;
  xarBmp.strokeStyle = '#363636';
  xarBmp.lineWidth = 3;
  for (let p = 0; p < 256; p += 128) {
    xarCol.strokeRect(p + 2, 2, 124, 124);
    xarCol.strokeRect(p + 2, 130, 124, 124);
    xarBmp.strokeRect(p + 2, 2, 124, 124);
    xarBmp.strokeRect(p + 2, 130, 124, 124);
  }
  for (let rx = 12; rx < 256; rx += 32) {
    for (const ry of [12, 116, 140, 244]) {
      xarCol.fillStyle = '#5c6352';
      xarCol.beginPath(); xarCol.arc(rx, ry, 3, 0, Math.PI * 2); xarCol.fill();
      xarBmp.fillStyle = '#e5e5e5';
      xarBmp.beginPath(); xarBmp.arc(rx, ry, 3, 0, Math.PI * 2); xarBmp.fill();
    }
  }
  for (let i = 0; i < 420; i++) {
    const px = (i * 89) % 256, py = (i * 173) % 256;
    xarCol.fillStyle = i % 4 === 0 ? 'rgba(130,136,125,0.22)' : 'rgba(38,34,26,0.28)';
    xarCol.fillRect(px, py, 5, 3);
  }
  const armorMat = new THREE.MeshStandardMaterial({
    map: makeTex(arCol, 2, 2, true),
    roughnessMap: makeTex(arRgh, 2, 2, false),
    normalMap: makeTex(heightToNormalCanvas(arBmp, 2.5), 2, 2, false),
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.52,
    metalness: 0.56
  });

  // 11. Fine cotton/wool cloth micro-normal map for 3D character uniforms
  const [clBmp, xclBmp] = makeHeightCanvas(128, 128);
  xclBmp.fillStyle = '#808080';
  xclBmp.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const weave = ((x + y) % 4 === 0) ? 148 : (((x ^ y) & 2) ? 108 : 128);
      xclBmp.fillStyle = `rgb(${weave},${weave},${weave})`;
      xclBmp.fillRect(x, y, 2, 2);
    }
  }
  const clothNormal = makeTex(heightToNormalCanvas(clBmp, 1.35), 4, 4, false);

  return {
    cobbleMat,
    wallMat,
    parapetMat,
    sandMat,
    brickMat,
    concreteMat,
    mudTimberMat,
    craterMat,
    crateMat,
    barrelMat,
    armorMat,
    clothNormal,
    setRainWetness(active) {
      cobbleMat.roughness = active ? 0.24 : 0.88;
      cobbleMat.metalness = active ? 0.26 : 0.08;
      brickMat.roughness = active ? 0.42 : 0.90;
      brickMat.metalness = active ? 0.16 : 0.05;
      mudTimberMat.roughness = active ? 0.28 : 0.78;
      mudTimberMat.metalness = active ? 0.22 : 0.08;
    }
  };
}

/**
 * Genera un Environment Map IBL procedural (PMREM) para dar reflejos y volumen PBR
 * reales a los uniformes, cascos de acero, bayonetas y vehículos sin cargar archivos HDR externos.
 */
export function createBattlefieldEnvMap(renderer) {
  if (!renderer) return null;
  const [cvs, ctx] = makeCanvas(256, 128);
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#101b36');   // cenit nocturno frío
  grad.addColorStop(0.42, '#24355a');  // cielo alto iluminado por luna
  grad.addColorStop(0.53, '#7c4e32');  // horizonte cálido de incendios y artillería
  grad.addColorStop(0.62, '#28231d');  // suelo / puente
  grad.addColorStop(1.0, '#11100e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Reflejo lunar y resplandor cálido en horizonte para brillos metálicos en armas/cascos
  const moonGlow = ctx.createRadialGradient(64, 34, 2, 64, 34, 28);
  moonGlow.addColorStop(0, 'rgba(220,234,255,0.95)');
  moonGlow.addColorStop(1, 'rgba(220,234,255,0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(32, 4, 64, 64);

  const fireGlow = ctx.createRadialGradient(186, 66, 2, 186, 66, 36);
  fireGlow.addColorStop(0, 'rgba(255,155,75,0.75)');
  fireGlow.addColorStop(1, 'rgba(255,155,75,0)');
  ctx.fillStyle = fireGlow;
  ctx.fillRect(145, 28, 84, 76);

  const eqTex = new THREE.CanvasTexture(cvs);
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTex = pmrem.fromEquirectangular(eqTex).texture;
  eqTex.dispose();
  pmrem.dispose();
  return envTex;
}

export function makeRadialGlowTexture(innerRgba = 'rgba(255,210,140,0.95)', midRgba = 'rgba(255,165,80,0.28)') {
  const [cvs, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0.0, innerRgba);
  g.addColorStop(0.35, midRgba);
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeMoonSurfaceTexture() {
  const [cvs, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#dce4f4';
  ctx.fillRect(0, 0, 256, 256);
  const craters = [
    [72, 86, 28, 'rgba(130,142,168,0.42)'],
    [138, 108, 36, 'rgba(118,132,158,0.48)'],
    [176, 72, 22, 'rgba(140,152,176,0.35)'],
    [98, 162, 30, 'rgba(124,136,162,0.44)'],
    [168, 174, 18, 'rgba(136,148,172,0.38)'],
    [54, 144, 16, 'rgba(146,158,182,0.32)'],
    [124, 52, 20, 'rgba(128,140,164,0.36)']
  ];
  for (const [cx, cy, r, col] of craters) {
    const gr = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
    gr.addColorStop(0, col);
    gr.addColorStop(0.75, 'rgba(165,176,202,0.20)');
    gr.addColorStop(1, 'rgba(220,228,244,0)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
