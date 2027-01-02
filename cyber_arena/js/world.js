// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · world.js — 200×200m 네온 도심 맵 + 충돌/광선 판정
// 실시간 그림자·bloom·PointLight 없음(InstancedMesh + Lambert + 가짜 글로우)
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { CFG } from './data.js';

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const NEON = ['#35d6ff', '#ff4fd8', '#ffb02e', '#9dff4d', '#b47dff', '#ff6b6b', '#4de1ff'];
const CONTAINER_COLORS = [0x2f6bd8, 0xd23c6a, 0xe08a2a, 0x2aa6a0, 0x8a3fd1, 0xd9b12a, 0x3d8f4e, 0xc94b3a, 0x3f63c9];

// ── 절차적 캔버스 텍스처 (ctx.filter 금지) ───────────────────
function makeGroundTexture() {
  const S = 1024;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const W2P = S / 200;
  const px = (x) => (x + 100) * W2P;
  g.fillStyle = '#0a111f'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(160,200,255,0.035)' : 'rgba(0,0,0,0.12)';
    g.fillRect(Math.random() * S, Math.random() * S, 2 + Math.random() * 2, 2 + Math.random() * 2);
  }
  const roads = [-62, 0, 62];
  const rw = 11 * W2P;
  g.fillStyle = '#18233a';
  roads.forEach((r) => {
    g.fillRect(px(r) - rw / 2, 0, rw, S);
    g.fillRect(0, px(r) - rw / 2, S, rw);
  });
  g.strokeStyle = '#2a3d68'; g.lineWidth = 2;
  roads.forEach((r) => {
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(px(r) + s * rw / 2, 0); g.lineTo(px(r) + s * rw / 2, S); g.stroke();
      g.beginPath(); g.moveTo(0, px(r) + s * rw / 2); g.lineTo(S, px(r) + s * rw / 2); g.stroke();
    }
  });
  g.strokeStyle = 'rgba(255,214,90,0.5)'; g.lineWidth = 2; g.setLineDash([10, 13]);
  roads.forEach((r) => {
    g.beginPath(); g.moveTo(px(r), 0); g.lineTo(px(r), S); g.stroke();
    g.beginPath(); g.moveTo(0, px(r)); g.lineTo(S, px(r)); g.stroke();
  });
  g.setLineDash([]);
  const iw = 5.5 * W2P;
  roads.forEach((rx) => roads.forEach((rz) => {
    for (const side of [-1, 1]) {
      for (let k = 0; k < 7; k++) {
        const off = iw + 7 + k * 4.4;
        g.fillStyle = 'rgba(225,240,255,0.5)';
        g.fillRect(px(rx) - iw, px(rz) + side * off - 1.4, iw * 2, 2.8);
        g.fillRect(px(rx) + side * off - 1.4, px(rz) - iw, 2.8, iw * 2);
      }
    }
  }));
  // 비 젖은 바닥 네온 반사(가짜)
  for (let i = 0; i < 84; i++) {
    let x, z;
    if (Math.random() < 0.78) {
      const r = roads[Math.floor(Math.random() * 3)];
      const along = (Math.random() * 2 - 1) * 94;
      if (Math.random() < 0.5) { x = r + (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 4.2); z = along; }
      else { z = r + (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 4.2); x = along; }
    } else { x = (Math.random() * 2 - 1) * 92; z = (Math.random() * 2 - 1) * 92; }
    const col = NEON[i % NEON.length];
    const rad = (2.6 + Math.random() * 6.5) * W2P;
    const cx = px(x), cy = px(z);
    const grd = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grd.addColorStop(0, col + '70'); grd.addColorStop(0.45, col + '26'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(cx, cy); g.scale(1, 1.5 + Math.random()); g.translate(-cx, -cy);
    g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.fill(); g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeWindowTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#141c32'; g.fillRect(0, 0, 256, 256);
  const cols = 8, rows = 12;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const x = 5 + k * 31, y = 5 + r * 21;
      const rnd = Math.random();
      if (rnd < 0.07) g.fillStyle = '#d9b56a';
      else if (rnd < 0.12) g.fillStyle = '#6fc3dd';
      else if (rnd < 0.15) g.fillStyle = '#c46fb8';
      else if (rnd < 0.2) g.fillStyle = '#3a5a8c';
      else g.fillStyle = '#22324f';
      g.fillRect(x, y, 20, 12);
    }
  }
  g.fillStyle = 'rgba(4,8,20,0.5)';
  for (let r = 0; r < rows; r++) g.fillRect(0, 5 + r * 21 + 13, 256, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function makeContainerTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#b9b9b9'; g.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 10) {
    g.fillStyle = 'rgba(0,0,0,0.30)'; g.fillRect(x, 0, 3, 128);
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x + 4, 0, 2, 128);
  }
  g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 0, 128, 7); g.fillRect(0, 121, 128, 7);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeSignTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 64, 128);
  g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(5, 5, 54, 118);
  g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(18, 24); g.lineTo(46, 24); g.lineTo(32, 52); g.lineTo(46, 52); g.stroke();
  g.beginPath(); g.moveTo(20, 70); g.lineTo(44, 70); g.moveTo(32, 70); g.lineTo(32, 104); g.moveTo(20, 104); g.lineTo(44, 104); g.stroke();
  g.beginPath(); g.moveTo(18, 90); g.lineTo(46, 84); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGlowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeTextTexture(text, color, bg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg || 'rgba(4,10,24,0.85)'; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = color; g.lineWidth = 6; g.strokeRect(6, 6, 500, 116);
  g.font = '900 84px Arial, Helvetica, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text, 256, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ── 맵 데이터 ────────────────────────────────────────────────
const BUILDINGS = [
  // 바깥 블록 (A/D 밴드)
  [-82, -82, 24, 24, 30], [-82, -34, 22, 30, 22], [-82, 30, 22, 34, 34], [-82, 82, 24, 24, 20],
  [82, -82, 24, 24, 32], [82, -32, 22, 30, 24], [82, 30, 22, 34, 30], [82, 82, 24, 24, 22],
  [-34, -84, 26, 20, 26], [30, -84, 28, 20, 24], [-30, 84, 24, 20, 20], [30, 84, 26, 20, 26],
  // 안쪽 블록
  [-46, -46, 14, 14, 12], [46, -46, 16, 14, 14], [-46, 46, 14, 14, 11], [48, 48, 14, 14, 15],
  [-44, -24, 12, 16, 9], [44, -22, 12, 16, 10], [-44, 24, 12, 14, 9], [44, 16, 12, 12, 11],
  [-24, -70, 14, 12, 12], [24, -70, 14, 12, 13],
  // 편의점(외관 전용)
  [26, 46, 16, 12, 5.5, 'store'],
];

const CONTAINERS = [
  // 북서
  [-10, -8, 6, 2.6, 0, 0], [-10, -12, 6, 2.6, 0, 1], [-16, -6, 6, 2.6, 1, 2], [-7, -18, 6, 2.6, 0, 3],
  [-20, -16, 6, 2.6, 1, 4], [-24, -8, 6, 2.6, 0, 5], [-15, -24, 6, 2.6, 0, 6],
  // 북동
  [9, -9, 6, 2.6, 0, 7], [9, -13, 6, 2.6, 0, 0], [15, -6, 6, 2.6, 1, 8], [22, -10, 6, 2.6, 0, 2],
  [13, -20, 6, 2.6, 0, 4], [26, -18, 6, 2.6, 1, 1], [30, -7, 6, 2.6, 0, 3],
  // 남서
  [-9, 9, 6, 2.6, 0, 5], [-15, 13, 6, 2.6, 1, 6], [-22, 9, 6, 2.6, 0, 7], [-13, 19, 6, 2.6, 0, 0],
  [-26, 19, 6, 2.6, 0, 8], [-19, 30, 6, 2.6, 1, 2], [-32, 12, 6, 2.6, 0, 4],
  // 남동
  [10, 10, 6, 2.6, 0, 1], [16, 15, 6, 2.6, 1, 3], [24, 9, 6, 2.6, 0, 5], [12, 22, 6, 2.6, 0, 6],
  [22, 24, 6, 2.6, 1, 7], [31, 16, 6, 2.6, 0, 8], [14, 34, 6, 2.6, 0, 2],
  // 중간 도로가
  [-36, -32, 6, 2.6, 0, 0], [-36, -36, 6, 2.6, 0, 3], [38, -34, 6, 2.6, 0, 5], [36, -30, 6, 2.6, 1, 1],
  [-38, 34, 6, 2.6, 0, 7], [-34, 40, 6, 2.6, 1, 4], [38, 34, 6, 2.6, 0, 6], [-6, 40, 6, 2.6, 1, 2],
  [12, -36, 6, 2.6, 0, 8], [-14, -36, 6, 2.6, 0, 5],
];

const BARRIERS = [
  [-9, 17, 2.0, 0.55, 0.9, 0], [9, 17, 2.0, 0.55, 0.9, 0], [-6, 33, 2.0, 0.55, 0.9, 1], [6, 33, 2.0, 0.55, 0.9, 1],
  [-6, -4, 2.0, 0.55, 0.9, 0], [6, -4, 2.0, 0.55, 0.9, 0], [-40, 2, 2.4, 0.6, 1.0, 1], [40, 2, 2.4, 0.6, 1.0, 1],
  [-8, 52, 2.4, 0.6, 1.0, 0], [32, 58, 2.4, 0.6, 1.0, 1], [-32, -56, 2.4, 0.6, 1.0, 0], [20, -52, 2.4, 0.6, 1.0, 1],
];

export function buildWorld(scene) {
  const rng = mulberry32(20270102);
  const colliders = [];   // {minX,maxX,minZ,maxZ,top,kind}
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // 하늘·안개
  scene.background = new THREE.Color(0x060b18);
  scene.fog = new THREE.Fog(0x060b18, 60, 160);

  // 조명 (Hemisphere 1 + Directional 1)
  const hemi = new THREE.HemisphereLight(0x9fd8ff, 0x1a1030, 1.15);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xa9c9ff, 1.25);
  dir.position.set(40, 80, 30);
  scene.add(dir);

  // ── 바닥 ──
  const groundTex = makeGroundTexture();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshLambertMaterial({ map: groundTex, color: 0xffffff })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  scene.add(ground);

  // ── 헬기장 (H 발판, 높이 0.35) ──
  const padX = CFG.SPAWN.x, padZ = CFG.SPAWN.z, padR = 7, padH = 0.35;
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(padR, padR + 0.25, padH, 36),
    new THREE.MeshLambertMaterial({ color: 0x1c2740 })
  );
  pad.position.set(padX, padH / 2, padZ);
  scene.add(pad);
  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(padR - 1.5, padR - 0.9, 40),
    new THREE.MeshBasicMaterial({ color: 0x35d6ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  padRing.rotation.x = -Math.PI / 2; padRing.position.set(padX, padH + 0.012, padZ);
  scene.add(padRing);
  const padGlow = new THREE.Mesh(
    new THREE.CircleGeometry(padR + 4, 32),
    new THREE.MeshBasicMaterial({ color: 0x35d6ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  padGlow.rotation.x = -Math.PI / 2; padGlow.position.set(padX, 0.02, padZ);
  scene.add(padGlow);
  const hMat = new THREE.MeshBasicMaterial({ color: 0xffe14d });
  const hGeoV = new THREE.BoxGeometry(0.34, 0.03, 2.6);
  const hGeoC = new THREE.BoxGeometry(1.5, 0.03, 0.34);
  for (const sx of [-0.62, 0.62]) {
    const m = new THREE.Mesh(hGeoV, hMat); m.position.set(padX + sx, padH + 0.02, padZ); scene.add(m);
  }
  const hBar = new THREE.Mesh(hGeoC, hMat); hBar.position.set(padX, padH + 0.02, padZ); scene.add(hBar);

  // ── 건물 (InstancedMesh) ──
  const winTex = makeWindowTexture();
  const bldMat = new THREE.MeshLambertMaterial({ map: winTex, color: 0xffffff });
  const bldGeo = new THREE.BoxGeometry(1, 1, 1);
  const bldInst = new THREE.InstancedMesh(bldGeo, bldMat, BUILDINGS.length);
  const signs = [];
  const glowDecals = [];
  BUILDINGS.forEach((b, i) => {
    const [x, z, w, d, h] = b;
    dummy.position.set(x, h / 2, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    bldInst.setMatrixAt(i, dummy.matrix);
    const tint = 0.72 + rng() * 0.3;
    tmpColor.setRGB(tint * 0.92, tint * 0.96, Math.min(1, tint * 1.12));
    bldInst.setColorAt(i, tmpColor);
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, top: h, kind: b[5] === 'store' ? 'store' : 'building' });
    // 옥상 네온 띠
    if (h >= 9) {
      signs.push({ x: x, y: h + 0.4, z: z, w: w * 0.9, h: 0.55, face: 'flat', color: NEON[Math.floor(rng() * NEON.length)] });
    }
    // 벽면 세로 네온 간판
    if (h >= 8 && !b[5]) {
      const dx = -x, dz = -z;
      if (Math.abs(dx) > Math.abs(dz)) {
        const sx = x + (dx > 0 ? w / 2 + 0.12 : -w / 2 - 0.12);
        const fz = z + (rng() - 0.5) * d * 0.4;
        signs.push({ x: sx, y: 2.4 + rng() * Math.min(3.5, h - 5), z: fz, w: 1.1 + rng() * 0.5, h: 2.8 + rng() * 2.4, face: dx > 0 ? 'px' : 'nx', color: NEON[Math.floor(rng() * NEON.length)] });
        glowDecals.push({ x: x + (dx > 0 ? w / 2 + 2.4 : -w / 2 - 2.4), z: fz, r: 4.5 + rng() * 3, color: signs[signs.length - 1].color });
      } else {
        const sz = z + (dz > 0 ? d / 2 + 0.12 : -d / 2 - 0.12);
        const fx = x + (rng() - 0.5) * w * 0.4;
        signs.push({ x: fx, y: 2.4 + rng() * Math.min(3.5, h - 5), z: sz, w: 1.1 + rng() * 0.5, h: 2.8 + rng() * 2.4, face: dz > 0 ? 'pz' : 'nz', color: NEON[Math.floor(rng() * NEON.length)] });
        glowDecals.push({ x: fx, z: z + (dz > 0 ? d / 2 + 2.4 : -d / 2 - 2.4), r: 4.5 + rng() * 3, color: signs[signs.length - 1].color });
      }
    }
  });
  bldInst.instanceMatrix.needsUpdate = true;
  if (bldInst.instanceColor) bldInst.instanceColor.needsUpdate = true;
  scene.add(bldInst);

  // ── 편의점 앞면 간판 ──
  const storeTex = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = '#071426'; g.fillRect(0, 0, 512, 96);
    g.fillStyle = '#35d6ff'; g.fillRect(0, 4, 512, 12);
    g.fillStyle = '#ff4fd8'; g.fillRect(0, 80, 512, 12);
    g.font = '900 54px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#eafcff'; g.fillText('24  MART  ·  OPEN', 256, 50);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const storeSign = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 1.8), new THREE.MeshBasicMaterial({ map: storeTex }));
  storeSign.position.set(26, 4.2, 46 - 6 - 0.08);
  storeSign.rotation.y = Math.PI;
  scene.add(storeSign);
  const storeGlass = new THREE.Mesh(new THREE.PlaneGeometry(14.6, 2.6), new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0.55 }));
  storeGlass.position.set(26, 1.7, 46 - 6 - 0.06); storeGlass.rotation.y = Math.PI;
  scene.add(storeGlass);
  glowDecals.push({ x: 26, z: 46 - 6 - 2.5, r: 7, color: '#35d6ff' });

  // ── 컨테이너 (InstancedMesh, 충돌 AABB 정확히 일치) ──
  const contTex = makeContainerTexture();
  const contMat = new THREE.MeshLambertMaterial({ map: contTex, color: 0xffffff });
  const contGeo = new THREE.BoxGeometry(1, 1, 1);
  const contInst = new THREE.InstancedMesh(contGeo, contMat, CONTAINERS.length);
  let ci = 0;
  for (const cdef of CONTAINERS) {
    const [x, z, w0, d0, rot, colIdx] = cdef;
    const w = rot ? d0 : w0, d = rot ? w0 : d0, h = 2.6;
    dummy.position.set(x, h / 2, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    contInst.setMatrixAt(ci, dummy.matrix);
    tmpColor.setHex(CONTAINER_COLORS[colIdx % CONTAINER_COLORS.length]);
    contInst.setColorAt(ci, tmpColor);
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, top: h, kind: 'container' });
    ci++;
  }
  contInst.instanceMatrix.needsUpdate = true;
  if (contInst.instanceColor) contInst.instanceColor.needsUpdate = true;
  scene.add(contInst);

  // ── 도로 방벽 (낮은 콘크리트 바리케이드) ──
  const barGeo = new THREE.BoxGeometry(1, 1, 1);
  const barInst = new THREE.InstancedMesh(barGeo, new THREE.MeshLambertMaterial({ color: 0x6b7686 }), BARRIERS.length);
  BARRIERS.forEach((b, i) => {
    const [x, z, w, d, hh] = b;
    dummy.position.set(x, hh / 2, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(w, hh, d); dummy.updateMatrix();
    barInst.setMatrixAt(i, dummy.matrix);
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, top: hh, kind: 'barrier' });
  });
  barInst.instanceMatrix.needsUpdate = true;
  scene.add(barInst);

  // ── 가로등 (기둥 + 머리 + 바닥 글로우) ──
  const lampPos = [];
  const lampRuns = [-78, -47, -24, 14, 40, 72];
  for (const r of [-62, 0, 62]) {
    for (const a of lampRuns) {
      lampPos.push([r - 6.4, a]); lampPos.push([r + 6.4, a]);
      lampPos.push([a, r - 6.4]); lampPos.push([a, r + 6.4]);
    }
  }
  const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.12, 5.4, 6), new THREE.MeshLambertMaterial({ color: 0x3a4760 }), lampPos.length);
  const headInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.16, 0.3), new THREE.MeshBasicMaterial({ color: 0xffe7a8 }), lampPos.length);
  const lampGlowGeos = [];
  lampPos.forEach((p, i) => {
    dummy.position.set(p[0], 2.7, p[1]); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p[0], 5.45, p[1]); dummy.updateMatrix();
    headInst.setMatrixAt(i, dummy.matrix);
    lampGlowGeos.push({ x: p[0], z: p[1] });
  });
  poleInst.instanceMatrix.needsUpdate = true; headInst.instanceMatrix.needsUpdate = true;
  scene.add(poleInst); scene.add(headInst);

  // ── 간판 (InstancedMesh, additive) ──
  const signTex = makeSignTexture();
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: 0xffffff });
  const signGeo = new THREE.PlaneGeometry(1, 1);
  const signInst = new THREE.InstancedMesh(signGeo, signMat, signs.length);
  signs.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.scale.set(s.w, s.h, 1);
    if (s.face === 'px') dummy.rotation.set(0, Math.PI / 2, 0);
    else if (s.face === 'nx') dummy.rotation.set(0, -Math.PI / 2, 0);
    else if (s.face === 'pz') dummy.rotation.set(0, 0, 0);
    else if (s.face === 'nz') dummy.rotation.set(0, Math.PI, 0);
    else dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    signInst.setMatrixAt(i, dummy.matrix);
    tmpColor.set(s.color);
    signInst.setColorAt(i, tmpColor);
  });
  signInst.instanceMatrix.needsUpdate = true;
  if (signInst.instanceColor) signInst.instanceColor.needsUpdate = true;
  scene.add(signInst);

  // ── 바닥 글로우 데칼 (간판·가로등 반사, additive) ──
  const glowTex = makeGlowTexture();
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 });
  const glowList = glowDecals.slice();
  lampGlowGeos.forEach((l) => glowList.push({ x: l.x, z: l.z, r: 3.4, color: '#ffd98a' }));
  const glowInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), glowMat, glowList.length);
  glowList.forEach((gd, i) => {
    dummy.position.set(gd.x, 0.03 + (i % 7) * 0.004, gd.z);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.set(gd.r * 2, gd.r * 2, 1);
    dummy.updateMatrix();
    glowInst.setMatrixAt(i, dummy.matrix);
    tmpColor.set(gd.color);
    glowInst.setColorAt(i, tmpColor);
  });
  glowInst.instanceMatrix.needsUpdate = true;
  if (glowInst.instanceColor) glowInst.instanceColor.needsUpdate = true;
  scene.add(glowInst);

  // ── 옥상 광고판 4장 ──
  const billboards = [
    { text: 'CYBER', color: '#ff4fd8', x: -46, z: -46, y: 15.5, w: 13, h: 3.4, ry: Math.PI / 4 },
    { text: 'ARENA', color: '#35d6ff', x: 46, z: -46, y: 17.5, w: 14, h: 3.4, ry: -Math.PI / 4 },
    { text: 'NEON', color: '#ffb02e', x: -46, z: 46, y: 14.5, w: 13, h: 3.4, ry: Math.PI * 0.75 },
    { text: '24', color: '#9dff4d', x: 48, z: 48, y: 18.5, w: 11, h: 3.6, ry: -Math.PI * 0.75 },
  ];
  for (const bb of billboards) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(bb.w, bb.h), new THREE.MeshBasicMaterial({ map: makeTextTexture(bb.text, bb.color), transparent: true, side: THREE.DoubleSide }));
    m.position.set(bb.x, bb.y, bb.z); m.rotation.y = bb.ry;
    scene.add(m);
  }

  // ── 먼 스카이라인 (충돌 없음) ──
  const skyCount = 26;
  const skyInst = new THREE.InstancedMesh(bldGeo, new THREE.MeshLambertMaterial({ map: winTex, color: 0x4a5f8a }), skyCount);
  for (let i = 0; i < skyCount; i++) {
    const ang = (i / skyCount) * Math.PI * 2 + rng() * 0.15;
    const dist = 125 + rng() * 55;
    const w = 16 + rng() * 18, d = 16 + rng() * 18, h = 40 + rng() * 70;
    dummy.position.set(Math.cos(ang) * dist, h / 2, Math.sin(ang) * dist);
    dummy.rotation.set(0, rng() * Math.PI, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    skyInst.setMatrixAt(i, dummy.matrix);
  }
  skyInst.instanceMatrix.needsUpdate = true;
  scene.add(skyInst);

  // ── 경계 펜스(네온 레일) ──
  const railMat = new THREE.MeshBasicMaterial({ color: 0x2b7dff });
  for (const s of [-99.2, 99.2]) {
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 199), railMat); r1.position.set(s, 0.55, 0); scene.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(199, 1.1, 0.4), railMat); r2.position.set(0, 0.55, s); scene.add(r2);
  }

  // ── 충돌·광선 유틸 ─────────────────────────────────────────
  function groundY(x, z) {
    const dx = x - padX, dz = z - padZ;
    return (dx * dx + dz * dz <= padR * padR) ? padH : 0;
  }

  // 원(circle) vs AABB 충돌 해소. yFeet 보다 낮은(step) 장애물은 무시.
  function resolveCircle(p, radius, yFeet) {
    const stepY = (yFeet == null ? 0 : yFeet) + 0.5;
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.top <= stepY) continue;
        const nx = Math.max(c.minX, Math.min(p.x, c.maxX));
        const nz = Math.max(c.minZ, Math.min(p.z, c.maxZ));
        let dx = p.x - nx, dz = p.z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const push = radius - d;
          p.x += (dx / d) * push; p.z += (dz / d) * push;
        } else {
          // 중심이 박스 안: 가장 가까운 변으로 밀어냄
          const dl = p.x - c.minX, dr = c.maxX - p.x, dt = p.z - c.minZ, db = c.maxZ - p.z;
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) p.x = c.minX - radius;
          else if (m === dr) p.x = c.maxX + radius;
          else if (m === dt) p.z = c.minZ - radius;
          else p.z = c.maxZ + radius;
        }
      }
    }
    const lim = CFG.MAP_HALF - 2.2;
    if (p.x < -lim) p.x = -lim; if (p.x > lim) p.x = lim;
    if (p.z < -lim) p.z = -lim; if (p.z > lim) p.z = lim;
    return p;
  }

  // 3D ray vs AABB (y: 0..top). 반환: {t} 또는 null
  function rayColliders(ox, oy, oz, dx, dy, dz, maxDist) {
    let best = maxDist, hit = false;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      let tmin = 0, tmax = best;
      // X
      if (Math.abs(dx) < 1e-8) { if (ox < c.minX || ox > c.maxX) continue; }
      else {
        let t1 = (c.minX - ox) / dx, t2 = (c.maxX - ox) / dx;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      // Y
      if (Math.abs(dy) < 1e-8) { if (oy < 0 || oy > c.top) continue; }
      else {
        let t1 = (0 - oy) / dy, t2 = (c.top - oy) / dy;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      // Z
      if (Math.abs(dz) < 1e-8) { if (oz < c.minZ || oz > c.maxZ) continue; }
      else {
        let t1 = (c.minZ - oz) / dz, t2 = (c.maxZ - oz) / dz;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (tmin < best && tmin > 0) { best = tmin; hit = true; }
    }
    return hit ? best : null;
  }

  // 2D 시야 차단 (눈높이 1.5m 기준, 낮은 장애물은 통과)
  function losBlocked(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) return false;
    const nx = dx / dist, nz = dz / dist;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.top < 1.6) continue;
      let tmin = 0, tmax = dist;
      if (Math.abs(nx) < 1e-8) { if (x1 < c.minX || x1 > c.maxX) continue; }
      else {
        let t1 = (c.minX - x1) / nx, t2 = (c.maxX - x1) / nx;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (Math.abs(nz) < 1e-8) { if (z1 < c.minZ || z1 > c.maxZ) continue; }
      else {
        let t1 = (c.minZ - z1) / nz, t2 = (c.maxZ - z1) / nz;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (tmin < dist) return true;
    }
    return false;
  }

  function circleBlocked(x, z, r) {
    if (Math.abs(x) > CFG.MAP_HALF - 3 || Math.abs(z) > CFG.MAP_HALF - 3) return true;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.top < 0.6) continue;
      const nx = Math.max(c.minX, Math.min(x, c.maxX));
      const nz = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - nx, dz = z - nz;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  // 글로우 링 펄스(헬기장) — 매 프레임 가벼운 갱신
  let t = 0;
  function update(dt) {
    t += dt;
    const s = 0.9 + 0.1 * Math.sin(t * 2.4);
    padRing.scale.set(s, s, 1);
    padRing.material.opacity = 0.6 + 0.3 * Math.sin(t * 2.4);
  }

  return {
    colliders, buildings: BUILDINGS, containers: CONTAINERS,
    helipad: { x: padX, z: padZ, r: padR, h: padH },
    groundY, resolveCircle, rayColliders, losBlocked, circleBlocked, update,
  };
}
