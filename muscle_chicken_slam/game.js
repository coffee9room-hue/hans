/* =========================================================================
   1000톤 근육 닭 케틀벨 팡팡! — game.js
   준영이 오락실 2호 게임
   - 표지: 카툰 일러스트(assets/thumb_muscle_chicken.png)
   - 게임 속 주인공: 준영이 진짜 손그림 누끼(assets/muscle_hero.png, assets/kettlebell.png)
   - 외부 라이브러리 0 · Web Audio 합성 효과음 · localStorage 최고점
   ========================================================================= */
(() => {
'use strict';

// ---------------------------------------------------------------- 상수 / 유틸
const VW = 1280, VH = 720;
const TAU = Math.PI * 2;
const FONT = '"Noto Sans KR","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic","Jua","sans-serif"';
const SAVE_KEY = 'muscleChickenSlam.v1';
const SKIN_KEY = 'muscleChickenSlam.skin';   // 'illust' | 'hand'

const HERO_X = 640, HERO_FEET = 590;
const HERO_SCALE = 1.5;                    // 1000톤 근육 닭 1.5배 확대 (기존 212 → 318)
const HERO_H = 212 * HERO_SCALE;
const HERO_W = HERO_H * 412 / 640;
const HERO_CY = HERO_FEET - HERO_H * 0.5;  // 431 — 몸통 중심(링·오라·이펙트 기준)
const KETTLE_H = 110;                      // 케틀벨 기본 높이(기존 86 → 약 1.28배)

// PERFECT 타이밍 링 — 1.5배 몸집에 맞춰 비율 유지(PERFECT 도달 시점은 기존과 동일)
const RING_ZONE = 148, RING_HALF = 21, RING_START = 338, RING_END = 63, RING_CYCLE = 2.35;
const RING_LABEL_Y = HERO_FEET - HERO_H - 38;   // 252 — 머리 위 PERFECT 문구
const COMBO_TIME = 3.6, FEVER_MAX = 100;
const SLAM_CD = 0.72, DASH_CD = 0.32;

const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const fmt = (n) => Math.floor(n).toLocaleString('en-US');

const Store = {
  get(key, fallback) {
    try { const v = window.localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  },
  set(key, val) {
    try { window.localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* ignore */ }
  }
};

// ---------------------------------------------------------------- 사운드 (Web Audio 합성)
const Sound = {
  ctx: null, master: null, muted: false, noiseBuf: null,
  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.6);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    } catch (e) { this.ctx = null; }
  },
  unlock() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      try { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
    }
  },
  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
  },
  tone(freq, dur, opt) {
    if (!this.ctx || this.muted) return;
    try {
      const o = opt || {};
      const t0 = this.ctx.currentTime + (o.delay || 0);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
      const v = o.vol == null ? 0.25 : o.vol;
      const a = o.attack == null ? 0.006 : o.attack;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(this.master);
      osc.start(t0); osc.stop(t0 + dur + 0.03);
    } catch (e) { /* ignore */ }
  },
  noise(dur, opt) {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    try {
      const o = opt || {};
      const t0 = this.ctx.currentTime + (o.delay || 0);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = o.type || 'lowpass';
      f.frequency.setValueAtTime(o.freq || 800, t0);
      if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
      f.Q.value = o.q || 0.8;
      const g = this.ctx.createGain();
      const v = o.vol == null ? 0.3 : o.vol;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(v, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    } catch (e) { /* ignore */ }
  },
  boom(power) {
    const k = power || 1;
    this.tone(120 * k, 0.5, { type: 'sine', to: 34, vol: 0.75 });
    this.tone(80 * k, 0.28, { type: 'square', to: 40, vol: 0.22 });
    this.noise(0.45, { type: 'lowpass', freq: 520, to: 110, vol: 0.55 });
    this.noise(0.05, { type: 'highpass', freq: 2500, vol: 0.18 });
  },
  dash() {
    this.noise(0.2, { type: 'bandpass', freq: 420, to: 2200, q: 1.1, vol: 0.3 });
    this.tone(240, 0.14, { type: 'triangle', to: 90, vol: 0.22 });
  },
  pop(p) {
    const k = p || 1;
    this.tone(660 * k, 0.07, { type: 'triangle', vol: 0.3 });
    this.tone(990 * k, 0.09, { type: 'triangle', vol: 0.3, delay: 0.055 });
  },
  tick() { this.tone(1100, 0.045, { type: 'square', vol: 0.12 }); },
  perfect() {
    [880, 1108, 1318, 1760].forEach((f, i) => this.tone(f, 0.14, { type: 'triangle', vol: 0.26, delay: i * 0.055 }));
    this.noise(0.5, { type: 'highpass', freq: 5000, vol: 0.08, delay: 0.05 });
  },
  hurt() {
    this.tone(320, 0.34, { type: 'sawtooth', to: 70, vol: 0.32 });
    this.noise(0.22, { type: 'lowpass', freq: 900, vol: 0.3 });
  },
  fever() {
    [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.16, { type: 'square', vol: 0.16, delay: i * 0.06 }));
  },
  superBoom() {
    this.boom(0.85);
    this.noise(0.9, { type: 'lowpass', freq: 1600, to: 120, vol: 0.55 });
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', vol: 0.2, delay: 0.05 + i * 0.05 }));
  },
  bossSpawn() {
    this.tone(98, 0.6, { type: 'sawtooth', vol: 0.28 });
    this.tone(147, 0.6, { type: 'sawtooth', vol: 0.18, delay: 0.08 });
    this.tone(196, 0.7, { type: 'square', to: 147, vol: 0.14, delay: 0.1 });
  },
  bossDie() {
    this.boom(0.9);
    [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.22, delay: i * 0.07 }));
  },
  gameOver() {
    [523, 440, 349, 294, 196].forEach((f, i) => this.tone(f, 0.28, { type: 'triangle', vol: 0.24, delay: i * 0.14 }));
  },
  click() { this.tone(880, 0.06, { type: 'square', vol: 0.14 }); }
};

// ---------------------------------------------------------------- BGM (Suno 'Kettlebell Thunder Beat' · 67.56초 루프)
const bgm = new Audio('assets/bgm.mp3');
bgm.loop = true; bgm.volume = 0.36; bgm.preload = 'auto';
function bgmSync(restart) {
  if (S.muted || document.hidden || S.state !== 'playing') { try { bgm.pause(); } catch (e) { /* ignore */ } return; }
  if (restart) { try { bgm.currentTime = 0; } catch (e) { /* ignore */ } }
  try { const p = bgm.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------- 캔버스 드로잉 헬퍼
let cv = null, ctx = null;
const IMG = { hero: null, kettle: null, thumb: null };

function rrect(c, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}
function starPath(c, x, y, r1, r2, n, rot) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (rot || 0) + i * Math.PI / n;
    const rr = i % 2 === 0 ? r1 : r2;
    const px = x + Math.sin(a) * rr, py = y - Math.cos(a) * rr;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath();
}
function heartPath(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y + s * 0.9);
  c.bezierCurveTo(x - s * 1.5, y - s * 0.05, x - s * 0.85, y - s * 1.05, x, y - s * 0.38);
  c.bezierCurveTo(x + s * 0.85, y - s * 1.05, x + s * 1.5, y - s * 0.05, x, y + s * 0.9);
  c.closePath();
}
function outText(c, str, x, y, size, fill, stroke, lw, align, weight) {
  c.save();
  c.font = (weight || 900) + ' ' + size + 'px ' + FONT;
  c.textAlign = align || 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.miterLimit = 2;
  if (stroke) {
    c.lineWidth = lw == null ? Math.max(3, size * 0.16) : lw;
    c.strokeStyle = stroke;
    c.strokeText(str, x, y);
  }
  c.fillStyle = fill;
  c.fillText(str, x, y);
  c.restore();
}
function cloud(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = 'rgba(255,255,255,.92)';
  c.beginPath();
  c.arc(-46, 6, 26, 0, TAU); c.arc(-12, -10, 34, 0, TAU); c.arc(28, -4, 28, 0, TAU); c.arc(56, 10, 20, 0, TAU);
  c.rect(-46, 6, 102, 24);
  c.fill();
  c.fillStyle = 'rgba(190,225,250,.55)';
  c.beginPath(); c.ellipse(4, 26, 54, 8, 0, 0, TAU); c.fill();
  c.restore();
}

// ---------------------------------------------------------------- 배경 (야외 헬스장 아레나) 사전 렌더
let bgCanvas = null;
const CROWD_COLS = ['#ff7a8a', '#ffd84d', '#7ddcff', '#a6e56a', '#ffb05c', '#c59cff', '#ffffff'];

function buildBackground() {
  const c = document.createElement('canvas'); c.width = VW; c.height = VH;
  const g = c.getContext('2d');

  // 하늘
  const sky = g.createLinearGradient(0, 0, 0, 520);
  sky.addColorStop(0, '#3fa4f0'); sky.addColorStop(0.55, '#8ed6ff'); sky.addColorStop(1, '#ffeec4');
  g.fillStyle = sky; g.fillRect(0, 0, VW, VH);

  // 해님 + 빛살
  g.save(); g.translate(1010, 108);
  const sg = g.createRadialGradient(0, 0, 8, 0, 0, 200);
  sg.addColorStop(0, 'rgba(255,250,200,1)'); sg.addColorStop(0.25, 'rgba(255,238,150,.75)'); sg.addColorStop(1, 'rgba(255,236,150,0)');
  g.fillStyle = sg; g.beginPath(); g.arc(0, 0, 200, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,242,170,.20)';
  for (let i = 0; i < 14; i++) {
    g.save(); g.rotate(i * TAU / 14); g.beginPath(); g.moveTo(0, 0); g.lineTo(560, -30); g.lineTo(560, 30); g.closePath(); g.fill(); g.restore();
  }
  g.fillStyle = '#fff7cd'; g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.fill();
  g.restore();

  // 구름
  cloud(g, 190, 106, 1.1); cloud(g, 540, 62, 0.8); cloud(g, 790, 178, 0.62); cloud(g, 1200, 244, 0.72);

  // 먼 초원 언덕
  g.fillStyle = '#7fd063';
  g.beginPath(); g.moveTo(0, 470); g.quadraticCurveTo(260, 402, 520, 452);
  g.quadraticCurveTo(800, 505, 1030, 438); g.quadraticCurveTo(1170, 400, 1280, 448);
  g.lineTo(1280, 560); g.lineTo(0, 560); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.16)';
  g.beginPath(); g.moveTo(0, 500); g.quadraticCurveTo(330, 440, 640, 492); g.quadraticCurveTo(950, 540, 1280, 486); g.lineTo(1280, 560); g.lineTo(0, 560); g.closePath(); g.fill();

  // 관중석 (양쪽)
  drawStands(g, 0, 1, 348);
  drawStands(g, VW, -1, 348);

  // 아레나 바닥 (모래 운동장)
  const floor = g.createLinearGradient(0, 500, 0, 720);
  floor.addColorStop(0, '#f7d795'); floor.addColorStop(0.5, '#efc176'); floor.addColorStop(1, '#d99e4e');
  g.fillStyle = floor; g.fillRect(0, 520, VW, 200);
  // 바닥 경계 잔디 띠
  g.fillStyle = '#8bd468'; g.fillRect(0, 512, VW, 16);
  g.fillStyle = 'rgba(60,120,40,.25)'; g.fillRect(0, 524, VW, 4);
  // 중앙 밝은 원
  const cg = g.createRadialGradient(640, 590, 30, 640, 590, 520);
  cg.addColorStop(0, 'rgba(255,240,190,.75)'); cg.addColorStop(1, 'rgba(255,240,190,0)');
  g.fillStyle = cg; g.fillRect(0, 500, VW, 220);
  // 백색 분필 링
  g.save(); g.strokeStyle = 'rgba(255,255,255,.68)'; g.lineWidth = 7;
  g.beginPath(); g.ellipse(640, 600, 440, 100, 0, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = 5;
  g.beginPath(); g.ellipse(640, 600, 240, 54, 0, 0, TAU); g.stroke();
  g.restore();
  // 모래 점무늬
  for (let i = 0; i < 120; i++) {
    const x = (i * 197.3) % VW, y = 534 + ((i * 83.7) % 176);
    g.fillStyle = i % 3 === 0 ? 'rgba(160,105,40,.18)' : 'rgba(255,245,210,.32)';
    g.beginPath(); g.ellipse(x, y, 3 + (i % 4), 1.6, 0, 0, TAU); g.fill();
  }

  // 바닥 운동기구 소품 (왼쪽: 바벨, 오른쪽: 덤벨 랙)
  drawBarbellProp(g, 120, 636, 1);
  drawBarbellProp(g, 1150, 664, -1);
  drawDumbbellProp(g, 262, 560, 0.7);
  drawDumbbellProp(g, 1020, 555, 0.7);

  // 아래쪽 비네트
  const vg = g.createLinearGradient(0, 560, 0, 720);
  vg.addColorStop(0, 'rgba(120,70,10,0)'); vg.addColorStop(1, 'rgba(120,70,10,.28)');
  g.fillStyle = vg; g.fillRect(0, 560, VW, 160);

  bgCanvas = c;
}

function drawStands(g, edgeX, dir, w) {
  g.save();
  g.translate(edgeX, 0);
  g.scale(dir, 1);
  // 지붕 빔
  g.fillStyle = '#9db4c8';
  g.beginPath(); g.moveTo(-10, 268); g.lineTo(w * 0.94, 322); g.lineTo(w * 0.94, 346); g.lineTo(-10, 300); g.closePath(); g.fill();
  g.fillStyle = '#7e96ab'; g.fillRect(-10, 300, w * 0.94 + 10, 8);
  // 계단식 좌석 4단
  for (let i = 0; i < 4; i++) {
    const y = 356 + i * 36, x1 = w * (1 - i * 0.11);
    g.fillStyle = i % 2 ? '#8ea6bb' : '#7b93a9';
    g.fillRect(-10, y, x1 + 10, 30);
    g.fillStyle = '#c9d8e5'; g.fillRect(-10, y, x1 + 10, 5);
    // 관중 점
    const n = 13;
    for (let k = 0; k < n; k++) {
      const cx = 14 + k * (x1 - 26) / (n - 1) + ((k * 17 + i * 9) % 7 - 3);
      g.fillStyle = CROWD_COLS[(k * 3 + i * 5) % CROWD_COLS.length];
      g.beginPath(); g.arc(cx, y - 5, 6.5, 0, TAU); g.fill();
      g.fillStyle = 'rgba(60,40,20,.25)';
      g.beginPath(); g.arc(cx, y - 8, 6.5, Math.PI, TAU); g.fill();
    }
  }
  // 기둥
  g.strokeStyle = '#61788c'; g.lineWidth = 7;
  for (let i = 0; i < 4; i++) {
    const x = 28 + i * w * 0.24;
    g.beginPath(); g.moveTo(x, 296); g.lineTo(x, 512); g.stroke();
  }
  // 깃발
  const flagCols = ['#ff5d5d', '#ffd23e', '#4fc3ff'];
  for (let i = 0; i < 3; i++) {
    const fx = 50 + i * w * 0.3, fy = 232 + i * 24;
    g.strokeStyle = '#e8e2d2'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx, fy + 78); g.stroke();
    g.fillStyle = flagCols[i];
    g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + 52, fy + 14); g.lineTo(fx, fy + 30); g.closePath(); g.fill();
  }
  g.restore();
}

function drawBarbellProp(g, x, y, dir) {
  g.save(); g.translate(x, y); g.scale(dir, 1);
  g.strokeStyle = '#59606e'; g.lineWidth = 8; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-86, 0); g.lineTo(86, 0); g.stroke();
  for (const sx of [-84, 84]) {
    g.fillStyle = '#3f4653'; g.beginPath(); g.arc(sx, 0, 30, 0, TAU); g.fill();
    g.fillStyle = '#6d7787'; g.beginPath(); g.arc(sx - 3, -3, 21, 0, TAU); g.fill();
    g.fillStyle = '#2f353f'; g.beginPath(); g.arc(sx, 0, 9, 0, TAU); g.fill();
  }
  g.fillStyle = 'rgba(70,40,10,.22)'; g.beginPath(); g.ellipse(0, 34, 100, 10, 0, 0, TAU); g.fill();
  g.restore();
}
function drawDumbbellProp(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = 'rgba(70,40,10,.2)'; g.beginPath(); g.ellipse(0, 22, 48, 8, 0, 0, TAU); g.fill();
  g.strokeStyle = '#565e6b'; g.lineWidth = 8; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-26, 0); g.lineTo(26, 0); g.stroke();
  g.fillStyle = '#3f4653';
  rrect(g, -44, -18, 18, 36, 6); g.fill(); rrect(g, 26, -18, 18, 36, 6); g.fill();
  g.fillStyle = '#79828f';
  rrect(g, -42, -15, 6, 30, 3); g.fill(); rrect(g, 28, -15, 6, 30, 3); g.fill();
  g.restore();
}

function buildTitleBg() {
  const c = document.createElement('canvas'); c.width = VW; c.height = VH;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, VW, VH);
  bg.addColorStop(0, '#ffdf6b'); bg.addColorStop(0.5, '#ffd23e'); bg.addColorStop(1, '#ffae2b');
  g.fillStyle = bg; g.fillRect(0, 0, VW, VH);
  // 코믹 방사형 빛살
  g.save(); g.translate(960, 360);
  for (let i = 0; i < 18; i++) {
    g.save(); g.rotate(i * TAU / 18);
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.24)' : 'rgba(255,150,20,.12)';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(900, -70); g.lineTo(900, 70); g.closePath(); g.fill();
    g.restore();
  }
  g.restore();
  // 점무늬
  for (let i = 0; i < 90; i++) {
    const x = (i * 173.1) % VW, y = (i * 97.7) % VH;
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.22)' : 'rgba(210,120,10,.12)';
    g.beginPath(); g.arc(x, y, 3 + (i % 4) * 1.5, 0, TAU); g.fill();
  }
  return c;
}
let titleBg = null;

// ---------------------------------------------------------------- 이미지 로드 · 스킨(✨ 일러스트 ↔ 🎨 손그림)
function loadImage(src) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
}
const SKIN_ORDER = ['illust', 'hand'];
const SKIN_DEFS = {
  illust: { label: '✨ 일러스트', hero: 'assets/muscle_hero_illust.png', kettle: 'assets/kettlebell_illust.png' },
  hand: { label: '🎨 손그림', hero: 'assets/muscle_hero.png', kettle: 'assets/kettlebell.png' }
};
const IMG_CACHE = { illust: {}, hand: {} };
let skinPref = 'illust';
function skinHas(skin) {
  const c = IMG_CACHE[skin];
  return !!(c && c.hero && c.kettle);
}
// pref: 사용자가 고른 스킨. 일러스트 이미지가 없으면 손그림으로 안전하게 대체한다.
function applySkin(pref, save) {
  skinPref = (pref === 'hand') ? 'hand' : 'illust';
  S.skin = (skinPref === 'illust' && skinHas('illust')) ? 'illust' : 'hand';
  const c = IMG_CACHE[S.skin];
  IMG.hero = c.hero || null; IMG.kettle = c.kettle || null;
  if (save) Store.set(SKIN_KEY, skinPref);
}
function toggleSkin() {
  applySkin(skinPref === 'illust' ? 'hand' : 'illust', true);
  Sound.click();
}
function imgAspect(im, fb) {
  return (im && im.naturalWidth && im.naturalHeight) ? im.naturalWidth / im.naturalHeight : fb;
}
async function loadAssets() {
  const res = await Promise.all([
    loadImage(SKIN_DEFS.hand.hero),
    loadImage(SKIN_DEFS.hand.kettle),
    loadImage(SKIN_DEFS.illust.hero),
    loadImage(SKIN_DEFS.illust.kettle),
    loadImage('assets/thumb_muscle_chicken.png')
  ]);
  IMG_CACHE.hand.hero = res[0]; IMG_CACHE.hand.kettle = res[1];
  IMG_CACHE.illust.hero = res[2]; IMG_CACHE.illust.kettle = res[3];
  IMG.thumb = res[4];
  applySkin(Store.get(SKIN_KEY, 'illust'), false);   // 저장된 스킨 복원(기본값 ✨ 일러스트)
  return [!!res[0], !!res[1], !!res[4]];
}
// ---------------------------------------------------------------- 게임 상태
const S = {
  ready: false, loadError: false, state: 'title',
  skin: 'illust',            // 현재 적용 중인 스킨(illus | hand) — 기본값 ✨ 일러스트
  time: 0, t: 0,
  score: 0, best: 0, newBest: false, muted: false,
  combo: 0, maxCombo: 0, comboTimer: 0,
  hearts: 3, invuln: 0,
  fever: 0, feverReady: false,
  ringT: 0,
  shake: 0, flash: 0, flashCol: '#ffffff', hitstop: 0,
  banner: { text: '', sub: '', t: 0, dur: 0, col: '#ffd84d' },
  spawnT: 0.9, hazardT: 7, hazardN: 0,
  boss: null, bossIndex: 0,
  dashCd: 0, slamCd: 0,
  hero: { dashDir: 0, dashT: 0, dashDur: 0.3, slamT: 0, slamDur: 0.5 },
  gameOverT: 0, kills: 0, perfects: 0, bossesBeaten: 0,
};

let enemies = [], particles = [], texts = [], shocks = [], slashes = [];
let enemySeq = 0;
let feverLock = false;   // 황금 충격파로 정리하는 동안에는 피버 게이지가 다시 차지 않는다

const BOSS_DEFS = [
  { combo: 20, kind: 'barbell_king', name: '황금 바벨 킹', hp: 10, score: 1500, side: 1, size: 1.0, speed: 30 },
  { combo: 40, kind: 'giant_pan', name: '거대 프라이팬', hp: 14, score: 2500, side: -1, size: 1.0, speed: 26 },
  { combo: 60, kind: 'barbell_king', name: '황금 바벨 킹 · 각성', hp: 18, score: 4000, side: 1, size: 1.22, speed: 34 }
];

// UI(캔버스 버튼) 좌표 — 그리기와 터치 판정이 같은 값을 쓴다
const UI = {
  titleStart: { x: 86, y: 488, w: 360, h: 88 },
  titleArcade: { x: 86, y: 640, w: 244, h: 40 },
  overRestart: { x: 470, y: 454, w: 340, h: 84 },
  overArcade: { x: 500, y: 556, w: 280, h: 52 },
  pauseResume: { x: 470, y: 356, w: 340, h: 78 },
  pauseRestart: { x: 470, y: 448, w: 340, h: 60 },
  pauseArcade: { x: 470, y: 522, w: 340, h: 52 },
  slam: { x: 462, y: 624, w: 356, h: 88 },
  left: { x: 22, y: 630, w: 228, h: 80 },
  right: { x: 1030, y: 630, w: 228, h: 80 }
};
const PAUSE_BTN = { x: 1170, y: 44, r: 24 };
const MUTE_BTN = { x: 1230, y: 44, r: 24 };
const SKIN_BTN = { x: 1004, y: 24, w: 132, h: 40 };   // 우상단 스킨 전환(✨ 일러스트 ↔ 🎨 손그림)
function inRect(lx, ly, r) { return lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h; }
function inCircle(lx, ly, b) { const dx = lx - b.x, dy = ly - b.y; return dx * dx + dy * dy <= b.r * b.r; }

// ---------------------------------------------------------------- 작은 이펙트 풀
function floatText(str, x, y, col, size, stroke, life) {
  if (texts.length > 48) texts.shift();
  texts.push({ str, x: clamp(x, 90, VW - 90), y: clamp(y, 60, 640), vy: size > 34 ? -34 : -56, life: life || 0.9, maxLife: life || 0.9, col: col || '#fff', size: size || 26, stroke: stroke || '#4a2400' });
}
function fxDot(x, y, vx, vy, life, size, col, g) {
  if (particles.length > 520) return;
  particles.push({ kind: 'dot', x, y, vx, vy, life, maxLife: life, size, col, g: g == null ? 900 : g, rot: 0, vr: 0 });
}
function fxStar(x, y, vx, vy, life, size, col, g) {
  if (particles.length > 520) return;
  particles.push({ kind: 'star', x, y, vx, vy, life, maxLife: life, size, col, g: g == null ? 600 : g, rot: rand(0, TAU), vr: rand(-7, 7) });
}
function fxRing(x, y, r0, r1, life, col, lw) {
  shocks.push({ x, y, r0, r1, t: 0, life, col, lw });
}
function fxSpark(x, y, n, col) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), sp = rand(120, 420);
    fxStar(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 60, rand(0.35, 0.7), rand(6, 13), col || '#ffe14d');
  }
}
function fxDust(x, y, n) {
  for (let i = 0; i < n; i++) {
    fxDot(x + rand(-34, 34), y + rand(-6, 6), rand(-230, 230), rand(-170, -30), rand(0.4, 0.8), rand(9, 19), '#eed4a2', 240);
  }
}
function fxKill(e) {
  if (e.kind === 'jelly') {
    for (let i = 0; i < 12; i++) { const a = rand(0, TAU), sp = rand(90, 330); fxDot(e.x + Math.cos(a) * e.r * 0.4, e.y + Math.sin(a) * e.r * 0.4, Math.cos(a) * sp, Math.sin(a) * sp - 130, rand(0.4, 0.75), rand(5, 11), e.col); }
    fxSpark(e.x, e.y, 5, '#ffffff');
  } else if (e.kind === 'bee') {
    for (let i = 0; i < 9; i++) { const a = rand(0, TAU), sp = rand(80, 280); fxDot(e.x, e.y, Math.cos(a) * sp, Math.sin(a) * sp - 120, rand(0.35, 0.65), rand(5, 10), i % 2 ? '#ffd23e' : '#3a2a10'); }
    fxSpark(e.x, e.y, 5, '#fff7c0');
  } else if (e.kind === 'pan') {
    fxSpark(e.x, e.y, 10, '#ffd23e');
    for (let i = 0; i < 8; i++) { const a = rand(0, TAU), sp = rand(70, 250); fxDot(e.x, e.y, Math.cos(a) * sp, Math.sin(a) * sp - 100, rand(0.4, 0.7), rand(7, 14), '#4b4f5c'); }
  } else {
    fxSpark(e.x, e.y, 6, '#ffffff');
  }
}
function poofEnemy(e) {
  for (let i = 0; i < 8; i++) { const a = rand(0, TAU), sp = rand(50, 200); fxDot(e.x, e.y, Math.cos(a) * sp, Math.sin(a) * sp - 80, rand(0.3, 0.55), rand(6, 12), '#f2e6cf', 500); }
}
function fxExplosion(x, y, r) {
  fxRing(x, y, 10, r, 0.35, '#ff8a3c', 10);
  for (let i = 0; i < 26; i++) { const a = rand(0, TAU), sp = rand(120, 460); fxStar(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 80, rand(0.35, 0.8), rand(7, 16), i % 2 ? '#ff8a3c' : '#ffd84d'); }
  for (let i = 0; i < 12; i++) { const a = rand(0, TAU); fxDot(x, y, Math.cos(a) * rand(60, 220), Math.sin(a) * rand(60, 160) - 100, rand(0.4, 0.8), rand(10, 22), '#8a8078', 300); }
}
function fxBossExplode(x, y) {
  fxRing(x, y, 20, 520, 0.55, '#ffd63a', 20);
  fxRing(x, y, 10, 380, 0.4, '#fff7c2', 10);
  for (let i = 0; i < 46; i++) { const a = rand(0, TAU), sp = rand(160, 700); fxStar(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 160, rand(0.5, 1.0), rand(9, 20), i % 3 === 0 ? '#ffffff' : (i % 3 === 1 ? '#ffd63a' : '#ff8a3c')); }
}
function setBanner(text, dur, col, sub) {
  S.banner = { text: text || '', sub: sub || '', t: 0, dur: dur || 1.6, col: col || '#ffd84d' };
}

// ---------------------------------------------------------------- 적 스폰
function speedFactor() { return 1 + Math.min(0.5, S.t * 0.0045); }
function makeEnemy(kind, props) {
  const e = Object.assign({ id: ++enemySeq, kind, x: 0, y: 0, y0: 0, baseY: 600, r: 30, hp: 1, maxHp: 1, score: 100, feverGain: 7, dir: -1, speed: 70, t: 0, phase: rand(0, TAU), flash: 0, dead: false, stun: 0, state: 'walk', col: '#ff8ac0', cracked: false }, props);
  enemies.push(e);
  return e;
}
const JELLY_COLS = ['#ff8ac0', '#7fe3ff', '#ffd95e', '#a8e86a', '#c59cff', '#ffa66b'];
function spawnJelly(side) {
  const baseY = rand(530, 656);
  const sc = lerp(0.86, 1.18, (baseY - 530) / 126);
  const r = 34 * sc;
  return makeEnemy('jelly', { x: side < 0 ? -70 : VW + 70, baseY, r, y: baseY - r * 0.82, dir: -side, speed: rand(58, 92) * speedFactor(), score: 100, feverGain: 7, col: pick(JELLY_COLS), sc });
}
function spawnBee(side) {
  const y0 = rand(350, 510);
  return makeEnemy('bee', { x: side < 0 ? -60 : VW + 60, y0, y: y0, baseY: y0 + 44, r: 24, dir: -side, speed: rand(112, 152) * speedFactor(), score: 150, feverGain: 7, col: '#ffd23e' });
}
function spawnPan(side) {
  const baseY = rand(566, 648);
  const r = 46;
  return makeEnemy('pan', { x: side < 0 ? -80 : VW + 80, baseY, r, y: baseY - r * 0.8, dir: -side, speed: rand(46, 66) * speedFactor(), hp: 2, maxHp: 2, score: 250, feverGain: 11, col: '#4b4f5c' });
}
function spawnChili(side) {
  const baseY = rand(576, 632);
  return makeEnemy('chili', { x: side < 0 ? -70 : VW + 70, baseY, y: baseY - 22, r: 28, dir: -side, speed: rand(160, 195) * speedFactor(), score: 150, feverGain: 8, col: '#ff3b30' });
}
function spawnBomb() {
  const tx = clamp(HERO_X + rand(-290, 290), 140, VW - 140);
  const baseY = rand(590, 636);
  return makeEnemy('bomb', { x: tx, baseY, y: -46, vy: 0, dir: 0, speed: 0, r: 27, state: 'fall', fuseT: 0, score: 150, feverGain: 8, col: '#2c2c36' });
}
function spawnRandom() {
  const side = Math.random() < 0.5 ? -1 : 1;
  const r = Math.random();
  if (r < 0.46) spawnJelly(side);
  else if (r < 0.76) spawnBee(side);
  else spawnPan(side);
  if (S.t > 28 && Math.random() < 0.22) {
    const s2 = -side, r2 = Math.random();
    if (r2 < 0.5) spawnJelly(s2); else if (r2 < 0.8) spawnBee(s2); else spawnPan(s2);
  }
}
function spawnHazard() {
  S.hazardN++;
  if (S.hazardN === 1 || Math.random() < 0.5) spawnBomb();
  else spawnChili(Math.random() < 0.5 ? -1 : 1);
}

// ---------------------------------------------------------------- 보스
function spawnBoss(i) {
  const def = BOSS_DEFS[i];
  if (!def) return null;
  S.boss = {
    kind: def.kind, name: def.name, x: def.side > 0 ? VW + 190 : -190, baseY: 632, y: 486,
    hp: def.hp, maxHp: def.hp, side: def.side, size: def.size, speed: def.speed, score: def.score,
    t: 0, flash: 0, stun: 0, dead: false, r: 150 * def.size
  };
  S.bossIndex = i + 1;
  setBanner(def.name + ' 등장!!', 2.1, '#ffd84d', '연타 스매시로 날려 버려!!');
  Sound.bossSpawn();
  S.shake = Math.max(S.shake, 10);
  return S.boss;
}
function checkBossSpawn() {
  if (S.boss || S.bossIndex >= BOSS_DEFS.length) return;
  const def = BOSS_DEFS[S.bossIndex];
  if (S.combo >= def.combo) spawnBoss(S.bossIndex);
}
function hitBoss(dmg, perfect, source) {
  const b = S.boss;
  if (!b || b.dead) return;
  b.hp -= dmg; b.flash = 0.16;
  Sound.tick();
  fxSpark(b.x, b.y - 20, 6, '#fff3c0');
  const pts = Math.round(40 * comboMult() * (perfect ? 2 : 1));
  addScore(pts);
  addFever(3);
  floatText('+' + pts, b.x + rand(-40, 40), b.y - 70, '#fff3a0', 24, '#5a2d00', 0.7);
  if (b.hp <= 0) killBoss();
}
function killBoss() {
  const b = S.boss;
  if (!b || b.dead) return;
  b.dead = true;
  S.combo += 3; S.comboTimer = COMBO_TIME;
  if (S.combo > S.maxCombo) S.maxCombo = S.combo;
  const pts = Math.round(b.score * comboMult());
  addScore(pts); addFever(15); S.kills++; S.bossesBeaten++;
  floatText('+' + pts, b.x, b.y - 90, '#fff08a', 42, '#7a3c00', 1.2);
  setBanner('보스 격파!!', 1.9, '#ffd84d', b.name + ' 날려 버렸다!!');
  Sound.bossDie(); S.shake = 24; S.flash = 0.5; S.flashCol = '#fff3a0';
  fxBossExplode(b.x, b.y);
  S.boss = null;
  checkBossSpawn();
}

// ---------------------------------------------------------------- 점수 · 콤보 · 피버
function addScore(n) { S.score += Math.max(0, Math.round(n)); }
function comboMult() { return 1 + Math.min(4, Math.floor(S.combo / 5)); }
function addFever(v) {
  if (feverLock || S.feverReady) return;
  S.fever = Math.min(FEVER_MAX, S.fever + v);
  if (S.fever >= FEVER_MAX) {
    S.feverReady = true;
    Sound.fever();
    setBanner('피버 MAX!!', 1.5, '#ffd84d', '1000톤 쾅! → 초대형 황금 충격파!!');
    fxSpark(HERO_X, HERO_CY, 18, '#ffe14d');
  }
}
function ringR() { return RING_START + (RING_END - RING_START) * (S.ringT / RING_CYCLE); }
function isPerfect() { return Math.abs(ringR() - RING_ZONE) <= RING_HALF; }
function resetRing() { S.ringT = 0; }

// ---------------------------------------------------------------- 공격 판정
function inArea(e, kind, dir) {
  if (e.kind === 'bomb' && e.state === 'flying') return false;
  const dx = e.x - HERO_X;
  if (kind === 'dash') {
    if (dir > 0 ? (dx < -35 || dx > 530) : (dx > 35 || dx < -530)) return false;
  } else {
    if (Math.abs(dx) > 350) return false;
  }
  if (e.kind === 'bee') return Math.abs(e.y - HERO_CY) < (kind === 'dash' ? 230 : 260);
  if (e.kind === 'bomb') return e.y > 120;
  return true;
}
function bossInArea(b, kind, dir) {
  if (!b || b.dead) return false;
  if (kind === 'dash') { const dx = (b.x - HERO_X) * dir; return dx > -110 && dx < 680; }
  return Math.abs(b.x - HERO_X) <= 450;
}
function deflectHazard(e, dir, perfect) {
  if (e.kind === 'bomb') {
    if (e.state === 'flying') return false;
    e.state = 'flying'; e.vx = dir * 430; e.vy = -640; e.harmless = true;
  } else {
    e.dead = true;
  }
  S.combo += 1; S.comboTimer = COMBO_TIME;
  if (S.combo > S.maxCombo) S.maxCombo = S.combo;
  const pts = Math.round(150 * comboMult() * (perfect ? 2 : 1));
  addScore(pts); addFever(8);
  floatText('튕겨냈어! +' + pts, e.x, e.y - 44, '#ffe999', 26, '#7a3c00', 0.95);
  fxSpark(e.x, e.y, 10, '#ffd0a0'); Sound.pop(1.3);
  checkBossSpawn();
  return true;
}
function hitEnemy(e, dmg, perfect, source) {
  if (e.dead) return;
  e.hp -= dmg; e.flash = 0.14;
  if (e.hp <= 0) { killEnemy(e, perfect, source); return; }
  Sound.tick();
  fxSpark(e.x, e.y, 5, '#fff3c0');
  e.x += (e.x < HERO_X ? -1 : 1) * 22;
  e.stun = 0.35;
  if (e.kind === 'pan') e.cracked = true;
}
function killEnemy(e, perfect, source) {
  if (e.dead) return;
  e.dead = true;
  S.combo += (e.kind === 'pan' ? 2 : 1);
  S.comboTimer = COMBO_TIME;
  if (S.combo > S.maxCombo) S.maxCombo = S.combo;
  const pts = Math.round(e.score * comboMult() * (perfect ? 2 : 1));
  addScore(pts);
  floatText('+' + pts, e.x, e.y - 34, perfect ? '#fff08a' : '#ffffff', perfect ? 32 : 26, '#5a2d00');
  addFever(e.feverGain);
  S.kills++;
  fxKill(e);
  Sound.pop((e.kind === 'pan' ? 0.82 : 1.05) + Math.min(0.45, S.combo * 0.012));
  checkBossSpawn();
}
function applyHitArea(kind, dir, perfect) {
  let hits = 0;
  const list = enemies.slice();
  for (const e of list) {
    if (e.dead) continue;
    if (!inArea(e, kind, dir)) continue;
    if (e.kind === 'bomb' || e.kind === 'chili') {
      if (deflectHazard(e, dir || (e.x < HERO_X ? -1 : 1), perfect)) hits++;
    } else {
      hitEnemy(e, kind === 'dash' ? (perfect ? 2 : 1) : (perfect ? 3 : 2), perfect, kind);
      hits++;
    }
  }
  if (S.boss && !S.boss.dead && bossInArea(S.boss, kind, dir)) {
    hitBoss(kind === 'dash' ? (perfect ? 2 : 1) : (perfect ? 3 : 2), perfect, kind);
    hits++;
  }
  if (perfect) {
    resetRing();
    if (hits > 0) {
      S.combo += 1; S.comboTimer = COMBO_TIME; S.perfects++;
      if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      addFever(5);
      Sound.perfect();
      fxSpark(HERO_X, HERO_CY, 22, '#ffe14d');
      floatText('PERFECT!!', HERO_X, HERO_FEET - HERO_H - 62, '#fff3a0', 46, '#b45700', 1.0);
      checkBossSpawn();
    }
  }
  return hits;
}

// ---------------------------------------------------------------- 공격 실행
function doDash(dir) {
  if (S.state !== 'playing' || S.dashCd > 0) return false;
  const perfect = isPerfect();
  S.dashCd = DASH_CD;
  S.hero.dashDir = dir; S.hero.dashT = S.hero.dashDur = 0.3;
  slashes.push({ dir, t: 0, dur: 0.26 });
  Sound.dash();
  applyHitArea('dash', dir, perfect);
  return true;
}
function superSlam() {
  S.fever = 0; S.feverReady = false;
  S.slamCd = 0.85; S.hero.slamT = S.hero.slamDur = 0.78;
  S.shake = 28; S.flash = 0.9; S.flashCol = '#fff2a0'; S.hitstop = 0.06;
  Sound.superBoom();
  setBanner('1000톤!!', 1.6, '#ffe14d', '초대형 황금 충격파!!');
  shocks.push({ x: HERO_X, y: 560, r0: 20, r1: 1000, t: 0, life: 0.7, col: '#ffd63a', lw: 24 });
  shocks.push({ x: HERO_X, y: 560, r0: 10, r1: 860, t: 0, life: 0.55, col: '#fff7c2', lw: 12 });
  for (let i = 0; i < 36; i++) { const a = i * TAU / 36; fxStar(HERO_X + Math.cos(a) * 50, 500 + Math.sin(a) * 40, Math.cos(a) * rand(300, 760), Math.sin(a) * rand(120, 300) - 160, rand(0.5, 0.95), rand(8, 18), i % 2 ? '#ffe14d' : '#fff7c2'); }
  fxDust(HERO_X, 590, 24);
  feverLock = true;
  try {
    const list = enemies.slice();
    for (const e of list) {
      if (e.dead) continue;
      if (e.kind === 'bomb' || e.kind === 'chili') deflectHazard(e, e.x < HERO_X ? -1 : 1, false);
      else hitEnemy(e, 9999, false, 'super');
    }
    if (S.boss && !S.boss.dead) hitBoss(8, false, 'super');
  } finally {
    feverLock = false;
  }
  return true;
}
function doSlam() {
  if (S.state !== 'playing' || S.slamCd > 0) return false;
  if (S.feverReady) return superSlam();
  const perfect = isPerfect();
  S.slamCd = SLAM_CD; S.hero.slamT = S.hero.slamDur = 0.5;
  Sound.boom(); S.shake = Math.max(S.shake, 15);
  shocks.push({ x: HERO_X, y: HERO_FEET - 12, r0: 20, r1: 356, t: 0, life: 0.42, col: '#ffe27a', lw: 14 });
  fxDust(HERO_X, HERO_FEET - 4, 20);
  applyHitArea('slam', 0, perfect);
  return true;
}

// ---------------------------------------------------------------- 플레이어 피격 · 게임오버
function hurtPlayer() {
  if (S.state !== 'playing' || S.invuln > 0) return false;
  S.hearts--;
  S.invuln = 1.5;
  S.combo = 0; S.comboTimer = 0;
  S.shake = Math.max(S.shake, 13); S.flash = 0.35; S.flashCol = '#ff5b5b';
  Sound.hurt();
  floatText('-1 ♥', HERO_X, HERO_FEET - HERO_H - 30, '#ff9a9a', 40, '#5a0000', 0.9);
  fxSpark(HERO_X, HERO_CY, 12, '#ff9a9a');
  if (S.hearts <= 0) { S.hearts = 0; gameOver(); }
  return true;
}
function gameOver() {
  if (S.state === 'gameover') return;
  S.state = 'gameover'; S.gameOverT = 0;
  S.newBest = S.score > S.best;
  if (S.newBest) S.best = S.score;
  saveData();
  Sound.gameOver();
  bgmSync(false);
  clearHeldInput();
}
function saveData() { Store.set(SAVE_KEY, { best: S.best, muted: S.muted }); }
// ---------------------------------------------------------------- 입력
const keys = { left: false, right: false };
const touch = { left: false, right: false, slam: false };
const pointerControls = new Map(); // pointerId -> 'left' | 'right' | 'slam'

function releaseCapture(id) {
  try { if (cv && cv.hasPointerCapture && cv.hasPointerCapture(id)) cv.releasePointerCapture(id); } catch (e) { /* ignore */ }
}
function clearHeldInput() {
  keys.left = false; keys.right = false;
  for (const id of pointerControls.keys()) releaseCapture(id);
  pointerControls.clear();
  touch.left = false; touch.right = false; touch.slam = false;
}
function syncTouch() {
  touch.left = false; touch.right = false; touch.slam = false;
  for (const z of pointerControls.values()) {
    if (z === 'left') touch.left = true;
    else if (z === 'right') touch.right = true;
    else if (z === 'slam') touch.slam = true;
  }
}
function toLogical(clientX, clientY) {
  const r = cv.getBoundingClientRect();
  return { x: (clientX - r.left) / Math.max(1, r.width) * VW, y: (clientY - r.top) / Math.max(1, r.height) * VH };
}
function zoneControl(lx, ly) {
  if (inRect(lx, ly, UI.left) || lx < VW * 0.33) return 'left';
  if (inRect(lx, ly, UI.right) || lx > VW * 0.67) return 'right';
  return 'slam';
}
function goArcade() {
  Sound.click();
  try { window.location.href = '../junyoung_arcade/'; } catch (e) { /* ignore */ }
}
function toggleMute() {
  S.muted = !S.muted;
  Sound.setMuted(S.muted);
  saveData();
  Sound.click();
  bgmSync(false);
}
function togglePause() {
  if (S.state === 'playing') { S.state = 'paused'; clearHeldInput(); Sound.click(); }
  else if (S.state === 'paused') { S.state = 'playing'; Sound.click(); }
  bgmSync(false);
}
function toTitle() {
  S.state = 'title'; clearHeldInput(); S.banner.dur = 0; S.shake = 0; S.flash = 0;
  bgmSync(false);
}
function startGame() {
  Sound.unlock();
  enemies = []; particles = []; texts = []; shocks = []; slashes = [];
  S.state = 'playing'; S.t = 0; S.score = 0; S.newBest = false;
  S.combo = 0; S.maxCombo = 0; S.comboTimer = 0;
  S.hearts = 3; S.invuln = 0; S.fever = 0; S.feverReady = false; S.ringT = 0;
  S.shake = 0; S.flash = 0; S.hitstop = 0;
  S.banner = { text: '', sub: '', t: 0, dur: 0, col: '#ffd84d' };
  S.spawnT = 0.8; S.hazardT = 7.5; S.hazardN = 0;
  S.boss = null; S.bossIndex = 0;
  S.dashCd = 0; S.slamCd = 0;
  S.hero = { dashDir: 0, dashT: 0, dashDur: 0.3, slamT: 0, slamDur: 0.5 };
  S.gameOverT = 0; S.kills = 0; S.perfects = 0; S.bossesBeaten = 0;
  clearHeldInput();
  setBanner('시작!!', 1.3, '#ffd84d', '1000톤 케틀벨로 팡팡 날려 버려!!');
  bgmSync(true);
}

function onPointerDown(ev) {
  if (!S.ready) return;
  ev.preventDefault();
  Sound.unlock();
  const p = toLogical(ev.clientX, ev.clientY);

  if (S.state === 'title') {
    if (inRect(p.x, p.y, SKIN_BTN)) { toggleSkin(); return; }
    if (inRect(p.x, p.y, UI.titleStart)) { Sound.click(); startGame(); return; }
    if (inRect(p.x, p.y, UI.titleArcade)) { goArcade(); return; }
    return;
  }
  if (S.state === 'gameover') {
    if (inRect(p.x, p.y, UI.overRestart)) { Sound.click(); startGame(); return; }
    if (inRect(p.x, p.y, UI.overArcade)) { goArcade(); return; }
    return;
  }
  if (S.state === 'paused') {
    if (inRect(p.x, p.y, SKIN_BTN)) { toggleSkin(); return; }
    if (inCircle(p.x, p.y, PAUSE_BTN)) { togglePause(); return; }
    if (inCircle(p.x, p.y, MUTE_BTN)) { toggleMute(); return; }
    if (inRect(p.x, p.y, UI.pauseResume)) { togglePause(); return; }
    if (inRect(p.x, p.y, UI.pauseRestart)) { Sound.click(); startGame(); return; }
    if (inRect(p.x, p.y, UI.pauseArcade)) { goArcade(); return; }
    return;
  }
  if (S.state !== 'playing') return;
  if (inRect(p.x, p.y, SKIN_BTN)) { toggleSkin(); return; }
  if (inCircle(p.x, p.y, PAUSE_BTN)) { togglePause(); return; }
  if (inCircle(p.x, p.y, MUTE_BTN)) { toggleMute(); return; }

  const zone = zoneControl(p.x, p.y);
  try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
  pointerControls.set(ev.pointerId, zone);
  syncTouch();
  if (zone === 'left') doDash(-1);
  else if (zone === 'right') doDash(1);
  else if (zone === 'slam') doSlam();
}
function onPointerMove(ev) {
  if (!S.ready || S.state !== 'playing' || !pointerControls.has(ev.pointerId)) return;
  const p = toLogical(ev.clientX, ev.clientY);
  const z = zoneControl(p.x, p.y);
  if (pointerControls.get(ev.pointerId) !== z) {
    pointerControls.set(ev.pointerId, z);
    syncTouch();
    if (z === 'left') doDash(-1);
    else if (z === 'right') doDash(1);
  }
}
function onPointerUp(ev) {
  if (pointerControls.has(ev.pointerId)) {
    pointerControls.delete(ev.pointerId);
    syncTouch();
  }
  releaseCapture(ev.pointerId);
}

function onKeyDown(e) {
  if (!S.ready) return;
  const k = e.code;
  if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown' || k === 'Space') e.preventDefault();
  if (k === 'KeyM') { toggleMute(); return; }
  Sound.unlock();
  if (S.state === 'title') {
    if (k === 'Enter' || k === 'Space') { Sound.click(); startGame(); }
    return;
  }
  if (S.state === 'gameover') {
    if (k === 'Enter' || k === 'Space' || k === 'KeyR') { Sound.click(); startGame(); }
    return;
  }
  if (S.state === 'paused') {
    if (k === 'KeyP' || k === 'Escape' || k === 'Enter' || k === 'Space') togglePause();
    return;
  }
  if (S.state === 'playing') {
    if (k === 'KeyP' || k === 'Escape') { togglePause(); return; }
    if (k === 'ArrowLeft' || k === 'KeyA') { keys.left = true; if (!e.repeat) doDash(-1); }
    else if (k === 'ArrowRight' || k === 'KeyD') { keys.right = true; if (!e.repeat) doDash(1); }
    else if (k === 'Space' || k === 'ArrowDown' || k === 'KeyS' || k === 'Enter') { if (!e.repeat) doSlam(); }
  }
}
function onKeyUp(e) {
  const k = e.code;
  if (k === 'ArrowLeft' || k === 'KeyA') keys.left = false;
  if (k === 'ArrowRight' || k === 'KeyD') keys.right = false;
}

// ---------------------------------------------------------------- 업데이트
function update(dt) {
  S.time += dt;
  if (S.state === 'playing') updatePlaying(dt);
  else if (S.state === 'gameover') {
    S.gameOverT += dt;
    updateFx(dt * 0.6);
    S.shake = Math.max(0, S.shake - dt * 46);
    S.flash = Math.max(0, S.flash - dt * 2.2);
    if (S.banner.t < S.banner.dur) S.banner.t += dt;
  } else {
    S.shake = Math.max(0, S.shake - dt * 46);
    S.flash = Math.max(0, S.flash - dt * 2.2);
    if (S.banner.t < S.banner.dur) S.banner.t += dt;
  }
}
function updatePlaying(dt) {
  if (S.hitstop > 0) { S.hitstop -= dt; if (S.hitstop < 0) S.hitstop = 0; }
  S.t += dt;
  S.dashCd = Math.max(0, S.dashCd - dt);
  S.slamCd = Math.max(0, S.slamCd - dt);
  S.invuln = Math.max(0, S.invuln - dt);
  S.shake = Math.max(0, S.shake - dt * 46);
  S.flash = Math.max(0, S.flash - dt * 2.2);
  S.ringT += dt; if (S.ringT >= RING_CYCLE) S.ringT -= RING_CYCLE;

  if (S.combo > 0) {
    S.comboTimer -= dt;
    if (S.comboTimer <= 0) { S.combo = 0; S.comboTimer = 0; }
  }

  const h = S.hero;
  if (h.dashT > 0) h.dashT = Math.max(0, h.dashT - dt);
  if (h.slamT > 0) h.slamT = Math.max(0, h.slamT - dt);

  if (keys.left || touch.left) doDash(-1);
  if (keys.right || touch.right) doDash(1);

  S.spawnT -= dt * (S.boss ? 0.55 : 1);
  if (S.spawnT <= 0) {
    S.spawnT = clamp(1.45 - S.t * 0.007, 0.62, 1.45) * rand(0.85, 1.15);
    spawnRandom();
  }
  S.hazardT -= dt;
  if (S.hazardT <= 0) { S.hazardT = rand(4.8, 7.5); spawnHazard(); }

  updateBoss(dt);
  updateEnemies(dt);
  updateFx(dt);
  if (S.banner.t < S.banner.dur) S.banner.t += dt;
}
function updateBoss(dt) {
  const b = S.boss;
  if (!b || b.dead) return;
  b.t += dt; b.flash = Math.max(0, b.flash - dt);
  if (b.stun > 0) { b.stun -= dt; return; }
  const inField = b.x > 170 && b.x < VW - 170;
  const sp = inField ? b.speed : 260;
  const dirToHero = (HERO_X - b.x) >= 0 ? 1 : -1;
  b.x += dirToHero * sp * dt;
  if (Math.abs(b.x - HERO_X) < 170) {
    hurtPlayer();
    b.x += (b.x >= HERO_X ? 1 : -1) * 175;
    b.stun = 1.1;
  }
}
function updateEnemies(dt) {
  for (const e of enemies) {
    if (e.dead) continue;
    e.t += dt; e.flash = Math.max(0, e.flash - dt);
    if (e.kind === 'jelly') {
      e.x += e.dir * e.speed * dt;
      if (Math.abs(e.x - HERO_X) < 68) { hurtPlayer(); e.dead = true; poofEnemy(e); continue; }
    } else if (e.kind === 'bee') {
      e.x += e.dir * e.speed * dt;
      e.y = e.y0 + Math.sin(e.t * 4.2 + e.phase) * 30;
      const dx = e.x - HERO_X, dy = e.y - HERO_CY;
      if (dx * dx + dy * dy < 86 * 86) { hurtPlayer(); e.dead = true; poofEnemy(e); continue; }
    } else if (e.kind === 'pan') {
      if (e.stun > 0) e.stun -= dt;
      else e.x += e.dir * e.speed * dt;
      e.y = e.baseY - e.r * 0.8 + Math.sin(e.t * 3 + e.phase) * 6;
      if (Math.abs(e.x - HERO_X) < 82) {
        const hit = hurtPlayer();
        if (hit) { e.dead = true; poofEnemy(e); }
        else { e.x += (e.x > HERO_X ? 1 : -1) * 120; e.stun = 0.6; }
        continue;
      }
    } else if (e.kind === 'chili') {
      e.x += e.dir * e.speed * dt;
      e.y = e.baseY - 22 + Math.abs(Math.sin(e.t * 10 + e.phase)) * 20;
      if (Math.abs(e.x - HERO_X) < 62) { hurtPlayer(); e.dead = true; poofEnemy(e); continue; }
    } else if (e.kind === 'bomb') {
      if (e.state === 'fall') {
        e.vy += 1500 * dt; e.y += e.vy * dt;
        if (e.y >= e.baseY - 26) { e.y = e.baseY - 26; e.state = 'armed'; e.fuseT = 1.5; Sound.tick(); }
      } else if (e.state === 'armed') {
        e.fuseT -= dt;
        if (e.fuseT <= 0) {
          e.dead = true;
          fxExplosion(e.x, e.y, 150);
          S.shake = Math.max(S.shake, 14);
          Sound.boom(1.15);
          const dx = e.x - HERO_X, dy = e.y - 520;
          if (dx * dx + dy * dy < 160 * 160) hurtPlayer();
        }
      } else if (e.state === 'flying') {
        e.vy += 1200 * dt; e.x += e.vx * dt; e.y += e.vy * dt;
        if (e.y > 780 || e.x < -140 || e.x > VW + 140) e.dead = true;
      }
    }
    if (e.x < -230 || e.x > VW + 230) e.dead = true;
  }
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1);
}
function updateFx(dt) {
  for (const p of particles) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.vy += p.g * dt; p.vx *= Math.max(0, 1 - 1.2 * dt);
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
  }
  particles = particles.filter((p) => p.life > 0);
  for (const t of texts) { t.life -= dt; t.y += t.vy * dt; t.vy *= Math.max(0, 1 - 1.6 * dt); }
  texts = texts.filter((t) => t.life > 0);
  for (const s of shocks) s.t += dt;
  shocks = shocks.filter((s) => s.t < s.life);
  for (const sl of slashes) sl.t += dt;
  slashes = slashes.filter((sl) => sl.t < sl.dur);
}

// ---------------------------------------------------------------- 크기 조절
function resize() {
  if (!cv) return;
  const sc = Math.min(window.innerWidth / VW, window.innerHeight / VH);
  const cw = Math.max(1, Math.floor(VW * sc)), ch = Math.max(1, Math.floor(VH * sc));
  cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const bw = Math.max(1, Math.round(cw * dpr)), bh = Math.max(1, Math.round(ch * dpr));
  if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
}
// ---------------------------------------------------------------- 색상 헬퍼
function shadeColor(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (amt >= 0) { r = Math.round(r + (255 - r) * amt); g = Math.round(g + (255 - g) * amt); b = Math.round(b + (255 - b) * amt); }
  else { const k = 1 + amt; r = Math.round(r * k); g = Math.round(g * k); b = Math.round(b * k); }
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function sparkle(c, x, y, s, col) {
  c.save(); c.translate(x, y); c.fillStyle = col;
  path: {
    c.beginPath();
    c.moveTo(0, -s); c.quadraticCurveTo(s * 0.16, -s * 0.16, s, 0); c.quadraticCurveTo(s * 0.16, s * 0.16, 0, s);
    c.quadraticCurveTo(-s * 0.16, s * 0.16, -s, 0); c.quadraticCurveTo(-s * 0.16, -s * 0.16, 0, -s);
    c.closePath(); c.fill();
  }
  c.restore();
}
function drawHouse(x, y, s, col) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-11, -1); ctx.lineTo(0, -11); ctx.lineTo(11, -1); ctx.lineTo(8, -1); ctx.lineTo(8, 9); ctx.lineTo(-8, 9); ctx.lineTo(-8, -1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff9e8'; ctx.fillRect(-2.5, 2, 5, 7);
  ctx.restore();
}
function drawStarBadge(x, y, r, col) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = col; starPath(ctx, 0, 0, r, r * 0.78, 12, 0); ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#3a2610'; starPath(ctx, 0, 0, r, r * 0.78, 12, 0); ctx.stroke();
  ctx.restore();
}
function drawButton(r, o) {
  ctx.save();
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  if (o.scale) { ctx.translate(cx, cy); ctx.scale(o.scale, o.scale); ctx.translate(-cx, -cy); }
  const rad = o.radius == null ? Math.min(26, r.h / 2) : o.radius;
  ctx.save();
  ctx.shadowColor = 'rgba(60,25,0,.35)'; ctx.shadowBlur = o.shadowBlur == null ? 12 : o.shadowBlur; ctx.shadowOffsetY = 5;
  rrect(ctx, r.x, r.y, r.w, r.h, rad);
  if (o.grad) { const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h); g.addColorStop(0, o.grad[0]); g.addColorStop(1, o.grad[1]); ctx.fillStyle = g; }
  else ctx.fillStyle = o.fill || '#fff9e8';
  ctx.fill();
  ctx.restore();
  rrect(ctx, r.x, r.y, r.w, r.h, rad);
  ctx.lineWidth = o.lw || 5; ctx.strokeStyle = o.stroke || '#3a2610'; ctx.stroke();
  if (o.label) outText(ctx, o.label, cx, cy + (o.sub ? -9 : 1), o.size || 32, o.col || '#4a2b0c', o.textStroke || null, o.textLw || 0, 'center');
  if (o.sub) outText(ctx, o.sub, cx, r.y + r.h - 15, o.subSize || 14, o.subCol || 'rgba(74,43,12,.75)', null, 0, 'center', 700);
  ctx.restore();
}

// ---------------------------------------------------------------- 메인 렌더
function render() {
  if (!ctx) return;
  const px = cv.width / VW;
  ctx.setTransform(px, 0, 0, px, 0, 0);
  ctx.clearRect(0, 0, VW, VH);
  const sh = S.shake;
  const sx = sh > 0 ? rand(-1, 1) * sh : 0, sy = sh > 0 ? rand(-1, 1) * sh : 0;
  ctx.save(); ctx.translate(sx, sy);
  if (S.state === 'title') {
    drawTitle();
    ctx.restore();
    drawFlash();
    return;
  }
  // 아레나
  if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, VW, VH);
  else { ctx.fillStyle = '#8ed6ff'; ctx.fillRect(0, 0, VW, VH); ctx.fillStyle = '#e2ae5e'; ctx.fillRect(0, 520, VW, 200); }
  if (S.state === 'playing' || S.state === 'paused') drawRangeFx();
  drawActors();
  drawTopFx();
  ctx.restore();
  drawFlash();
  if (S.state === 'playing' || S.state === 'paused') { drawHUD(); drawBanner(); }
  else if (S.state === 'gameover') { drawBanner(); drawGameOver(); }
  if (S.state === 'paused') drawPause();
}
function drawFlash() {
  if (S.flash > 0) {
    ctx.save(); ctx.globalAlpha = Math.min(0.85, S.flash); ctx.fillStyle = S.flashCol; ctx.fillRect(0, 0, VW, VH); ctx.restore();
  }
}

// ---------------------------------------------------------------- 타이틀
function drawTitle() {
  if (titleBg) ctx.drawImage(titleBg, 0, 0, VW, VH);
  else { ctx.fillStyle = '#ffd23e'; ctx.fillRect(0, 0, VW, VH); }

  // 왼쪽 크림 카드
  ctx.save(); ctx.shadowColor = 'rgba(90,40,0,.35)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 12;
  rrect(ctx, 32, 24, 600, 672, 40); ctx.fillStyle = '#fff9e8'; ctx.fill(); ctx.restore();
  rrect(ctx, 32, 24, 600, 672, 40); ctx.lineWidth = 7; ctx.strokeStyle = '#3a2610'; ctx.stroke();

  // 배지
  rrect(ctx, 76, 48, 258, 42, 21); ctx.fillStyle = '#ff6b3d'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#3a2610'; ctx.stroke();
  outText(ctx, '★ 준영이 오락실 2호 게임', 205, 70, 21, '#ffffff', '#3a2610', 0, 'center', 800);

  // 타이틀 3줄
  outText(ctx, '1000톤', 330, 150, 104, '#ffd23e', '#4a2608', 16, 'center');
  outText(ctx, '근육 닭', 330, 252, 104, '#ff8a3c', '#4a2608', 16, 'center');
  ctx.save(); ctx.translate(330, 346); ctx.rotate(Math.sin(S.time * 3) * 0.025);
  outText(ctx, '케틀벨 팡팡!', 0, 0, 78, '#ffd23e', '#4a2608', 13, 'center');
  ctx.restore();
  sparkle(ctx, 90, 128, 15, '#ffd23e'); sparkle(ctx, 566, 196, 12, '#ff8a3c'); sparkle(ctx, 92, 312, 11, '#ff8a3c'); sparkle(ctx, 566, 322, 14, '#ffd23e');

  // 부제
  outText(ctx, '사방에서 몰려오는 젤리·벌·프라이팬 악당을', 332, 398, 20, '#5a3412', null, 0, 'center', 800);
  outText(ctx, '1000톤 케틀벨로 팡팡 날려 버려!!', 332, 426, 20, '#5a3412', null, 0, 'center', 800);

  // 최고점 배지
  rrect(ctx, 166, 444, 332, 36, 18); ctx.fillStyle = '#ffe9b0'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#3a2610'; ctx.stroke();
  outText(ctx, '★ 최고점  ' + fmt(S.best), 332, 462, 22, '#7a3c00', null, 0, 'center', 900);

  // 게임 시작 버튼
  const pulse = 1 + 0.028 * Math.sin(S.time * 4.2);
  drawButton(UI.titleStart, { grad: ['#ff9a3c', '#ff5a2c'], lw: 6, radius: 30, scale: pulse, label: '게임 시작!', size: 46, col: '#ffffff', textStroke: '#5a1f00', textLw: 10, sub: '누르거나 Enter / Space', subCol: 'rgba(255,255,255,.9)', subSize: 14 });

  // 조작 안내
  outText(ctx, 'PC: ← → 돌진 · Space 쾅! · P 일시정지 · M 음소거', 332, 594, 15, '#6b4a26', null, 0, 'center', 700);
  outText(ctx, '폰: 화면 왼쪽 / 가운데 / 오른쪽을 터치!', 332, 615, 15, '#6b4a26', null, 0, 'center', 700);

  // 오락실로 돌아가기
  drawButton(UI.titleArcade, { fill: '#ffe9b0', lw: 3.5, radius: 20 });
  drawHouse(112, 660, 1.05, '#4a2b0c');
  outText(ctx, '오락실로 돌아가기', 132, 660, 19, '#4a2b0c', null, 0, 'left', 800);

  // 오른쪽 일러스트 카드
  const bobY = Math.sin(S.time * 1.5) * 6;
  const tx = 656, ty = 70 + bobY, ts = 560;
  ctx.save(); ctx.shadowColor = 'rgba(90,40,0,.4)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 16;
  rrect(ctx, tx - 10, ty - 10, ts + 20, ts + 20, 46); ctx.fillStyle = '#fffdf3'; ctx.fill(); ctx.restore();
  ctx.save(); rrect(ctx, tx, ty, ts, ts, 36); ctx.clip();
  if (IMG.thumb) ctx.drawImage(IMG.thumb, tx, ty, ts, ts);
  else { const g = ctx.createLinearGradient(tx, ty, tx, ty + ts); g.addColorStop(0, '#8ed6ff'); g.addColorStop(1, '#f7d795'); ctx.fillStyle = g; ctx.fillRect(tx, ty, ts, ts); outText(ctx, '1000톤', tx + ts / 2, ty + ts / 2 - 40, 90, '#ffd23e', '#4a2608', 14); outText(ctx, '근육 닭', tx + ts / 2, ty + ts / 2 + 60, 90, '#ff8a3c', '#4a2608', 14); }
  ctx.restore();
  rrect(ctx, tx, ty, ts, ts, 36); ctx.lineWidth = 8; ctx.strokeStyle = '#3a2610'; ctx.stroke();

  // NEW 배지
  ctx.save(); ctx.translate(tx + 36, ty + 40); ctx.rotate(-0.22);
  drawStarBadge(0, 0, 46, '#ff4d3d');
  outText(ctx, 'NEW', 0, -2, 26, '#ffffff', '#5a1200', 6, 'center');
  ctx.restore();

  // 준영이 손그림 스티커 (하이브리드 연결)
  const hh = 156, hw = hh * imgAspect(IMG.hero, 412 / 640), hx = 648, hy = 694;
  drawShadow(hx, hy, 56, 12);
  if (IMG.hero) { ctx.save(); ctx.filter = 'drop-shadow(0 4px 4px rgba(70,35,0,.45))'; ctx.drawImage(IMG.hero, hx - hw / 2, hy - hh, hw, hh); ctx.restore(); }
  else drawHeroFallback(hx - hw / 2, hy - hh, hw, hh);
  const kh = 118 + Math.sin(S.time * 2.2 + 1) * 6, kw = kh * imgAspect(IMG.kettle, 253 / 330);
  ctx.save(); ctx.translate(1192, 640); ctx.rotate(Math.sin(S.time * 1.7) * 0.08);
  if (IMG.kettle) { ctx.save(); ctx.filter = 'drop-shadow(0 4px 4px rgba(70,35,0,.45))'; ctx.drawImage(IMG.kettle, -kw / 2, -kh / 2, kw, kh); ctx.restore(); }
  else drawKettleFallback(kw, kh);
  ctx.restore();

  // 아래쪽 안내
  outText(ctx, '폰은 가로로 들면 더 시원해요!', 944, 672, 18, '#5a3412', null, 0, 'center', 800);

  drawSkinBtn();
}

function drawHeroFallback(x, y, w, h) {
  if (w == null) { w = HERO_W; h = HERO_H; x = HERO_X - HERO_W / 2; y = HERO_FEET - HERO_H; }
  ctx.save(); ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#4a3a2a'; ctx.lineWidth = 4;
  rrect(ctx, x + w * 0.18, y + h * 0.25, w * 0.64, h * 0.7, 16); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + w * 0.5, y + h * 0.16, w * 0.24, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ff8a3c'; ctx.beginPath(); ctx.moveTo(x + w * 0.44, y + h * 0.02); ctx.lineTo(x + w * 0.56, y + h * 0.02); ctx.lineTo(x + w * 0.5, y - h * 0.06); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawKettleFallback(w, h) {
  if (w == null) { w = 64; h = 84; }
  ctx.save(); ctx.fillStyle = '#8b8f99'; ctx.strokeStyle = '#33363f'; ctx.lineWidth = 4;
  rrect(ctx, -w / 2, -h * 0.1, w, h * 0.6, w * 0.3); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -h * 0.1, w * 0.34, Math.PI, TAU); ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- 아레나 바닥 이펙트(링·충격파)
function drawRangeFx() {
  // 황금 타이밍 링
  const cx = HERO_X, cy = HERO_CY;
  const r = ringR();
  const inZone = isPerfect();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, RING_ZONE, 0, TAU);
  ctx.lineWidth = RING_HALF * 2; ctx.strokeStyle = inZone ? 'rgba(255,240,130,.58)' : 'rgba(255,215,80,.22)'; ctx.stroke();
  ctx.lineWidth = 2.5; ctx.strokeStyle = inZone ? 'rgba(255,252,210,.95)' : 'rgba(255,225,120,.7)';
  ctx.beginPath(); ctx.arc(cx, cy, RING_ZONE - RING_HALF, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, RING_ZONE + RING_HALF, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU);
  ctx.lineWidth = 7; ctx.strokeStyle = inZone ? '#fffbe0' : '#ffe14d';
  ctx.shadowColor = '#ffcc00'; ctx.shadowBlur = 16; ctx.stroke(); ctx.shadowBlur = 0;
  ctx.fillStyle = inZone ? '#fffbe0' : '#ffe14d'; ctx.beginPath(); ctx.arc(cx, cy - r, 7.5, 0, TAU); ctx.fill();
  // 배너가 떠 있는 동안에는 머리 위 문구가 배너와 겹치므로 숨긴다(링 자체는 그대로)
  const bannerOn = !!(S.banner && S.banner.text && S.banner.t < S.banner.dur);
  if (!bannerOn) {
    if (inZone) outText(ctx, 'PERFECT!', cx, RING_LABEL_Y, 26, '#fff7b0', '#7a3c00', 8, 'center');
    else outText(ctx, 'PERFECT', cx, RING_LABEL_Y, 17, 'rgba(255,242,180,.9)', 'rgba(90,45,0,.8)', 5, 'center');
  }
  ctx.restore();

  // 충격파 링
  for (const s of shocks) {
    const p = clamp(s.t / s.life, 0, 1);
    const rr = lerp(s.r0, s.r1, easeOut(p));
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - p);
    ctx.strokeStyle = s.col; ctx.lineWidth = Math.max(1, s.lw * (1 - p * 0.6));
    ctx.beginPath(); ctx.ellipse(s.x, s.y, rr, rr * 0.46, 0, 0, TAU); ctx.stroke();
    ctx.globalAlpha = Math.max(0, 0.6 * (1 - p)); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, s.lw * 0.3 * (1 - p));
    ctx.beginPath(); ctx.ellipse(s.x, s.y, rr * 0.86, rr * 0.4, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
}

// ---------------------------------------------------------------- 액터(적·보스·주인공)
function drawShadow(x, y, rx, ry) {
  ctx.save(); ctx.fillStyle = 'rgba(80,45,10,.22)'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill(); ctx.restore();
}
function drawActors() {
  const list = [];
  for (const e of enemies) {
    if (e.dead) continue;
    let key = e.baseY;
    if (e.kind === 'bee') key = e.y + 70;
    else if (e.kind === 'bomb' && e.state === 'fall') key = 300;
    else if (e.kind === 'bomb' && e.state === 'flying') key = 520;
    list.push({ key, fn: () => drawEnemy(e) });
  }
  if (S.boss && !S.boss.dead) list.push({ key: S.boss.baseY, fn: () => drawBoss(S.boss) });
  list.push({ key: HERO_FEET, fn: drawHero });
  list.sort((a, b) => a.key - b.key);
  for (const d of list) d.fn();
}
function drawEnemy(e) {
  if (e.kind === 'jelly') drawJelly(e);
  else if (e.kind === 'bee') drawBee(e);
  else if (e.kind === 'pan') drawPan(e);
  else if (e.kind === 'chili') drawChili(e);
  else if (e.kind === 'bomb') drawBomb(e);
}
function drawJelly(e) {
  const bob = Math.sin(e.t * 6 + e.phase) * 3;
  drawShadow(e.x, e.baseY, e.r * 1.05, e.r * 0.3);
  const r = e.r, wob = Math.sin(e.t * 7 + e.phase) * 0.06;
  ctx.save(); ctx.translate(e.x, e.y + bob); ctx.scale(1 + wob, 1 - wob);
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.45, r * 0.12, 0, 0, r * 1.2);
  g.addColorStop(0, shadeColor(e.col, 0.45)); g.addColorStop(0.55, e.col); g.addColorStop(1, shadeColor(e.col, -0.18));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-r, r * 0.5);
  ctx.bezierCurveTo(-r * 1.2, r * 0.02, -r * 1.0, -r * 0.92, 0, -r * 0.95);
  ctx.bezierCurveTo(r * 1.0, -r * 0.92, r * 1.2, r * 0.02, r, r * 0.5);
  ctx.quadraticCurveTo(r * 0.72, r * 0.9, 0, r * 0.82);
  ctx.quadraticCurveTo(-r * 0.72, r * 0.9, -r, r * 0.5);
  ctx.closePath(); ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#4a2a12'; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(-r * 0.42, -r * 0.45, r * 0.22, r * 0.14, -0.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2c1a0c'; ctx.beginPath(); ctx.arc(-r * 0.34, -r * 0.1, r * 0.13, 0, TAU); ctx.arc(r * 0.34, -r * 0.1, r * 0.13, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-r * 0.30, -r * 0.15, r * 0.045, 0, TAU); ctx.arc(r * 0.38, -r * 0.15, r * 0.045, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,90,110,.5)'; ctx.beginPath(); ctx.ellipse(-r * 0.62, r * 0.16, r * 0.14, r * 0.09, 0, 0, TAU); ctx.ellipse(r * 0.62, r * 0.16, r * 0.14, r * 0.09, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#2c1a0c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, r * 0.06, r * 0.2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  if (e.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(1, e.flash * 5) + ')'; ctx.beginPath(); ctx.arc(0, 0, r * 1.05, 0, TAU); ctx.fill(); }
  ctx.restore();
}
function drawBee(e) {
  drawShadow(e.x, e.baseY, 22, 6);
  const bob = Math.sin(e.t * 9 + e.phase) * 3;
  ctx.save(); ctx.translate(e.x, e.y + bob); ctx.scale(e.dir >= 0 ? 1 : -1, 1);
  const flap = Math.sin(e.t * 38 + e.phase) * 0.5;
  ctx.fillStyle = 'rgba(255,255,255,.78)'; ctx.strokeStyle = 'rgba(120,150,190,.6)'; ctx.lineWidth = 2;
  ctx.save(); ctx.translate(-4, -16); ctx.rotate(-0.5 + flap); ctx.beginPath(); ctx.ellipse(0, -14, 10, 20, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.save(); ctx.translate(9, -16); ctx.rotate(0.35 - flap); ctx.beginPath(); ctx.ellipse(0, -14, 10, 20, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.beginPath(); ctx.ellipse(0, 0, 27, 20, 0, 0, TAU); ctx.fillStyle = '#ffd23e'; ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 27, 20, 0, 0, TAU); ctx.clip();
  ctx.fillStyle = '#3a2a12'; ctx.fillRect(-13, -22, 8, 44); ctx.fillRect(3, -22, 8, 44); ctx.restore();
  ctx.lineWidth = 4; ctx.strokeStyle = '#3a2210'; ctx.beginPath(); ctx.ellipse(0, 0, 27, 20, 0, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#3a2210'; ctx.beginPath(); ctx.moveTo(-26, -4); ctx.lineTo(-40, 0); ctx.lineTo(-26, 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(12, -4, 7, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(23, -3, 5.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#241408'; ctx.beginPath(); ctx.arc(13, -3, 3.4, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(24, -2, 2.8, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#3a2210'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(15, -17); ctx.lineTo(21, -29); ctx.moveTo(7, -19); ctx.lineTo(8, -31); ctx.stroke();
  if (e.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(1, e.flash * 5) + ')'; ctx.beginPath(); ctx.ellipse(0, 0, 32, 25, 0, 0, TAU); ctx.fill(); }
  ctx.restore();
}
function drawPan(e) {
  const bob = Math.sin(e.t * 3 + e.phase) * 6;
  drawShadow(e.x, e.baseY, e.r * 0.95, e.r * 0.26);
  ctx.save(); ctx.translate(e.x, e.y + bob);
  ctx.save(); ctx.rotate(-0.62); ctx.fillStyle = '#33363f'; rrect(ctx, e.r - 6, -9, 72, 18, 9); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#1c1d24'; rrect(ctx, e.r - 6, -9, 72, 18, 9); ctx.stroke(); ctx.fillStyle = '#555b68'; ctx.beginPath(); ctx.arc(e.r + 52, 0, 4, 0, TAU); ctx.fill(); ctx.restore();
  const g = ctx.createRadialGradient(-e.r * 0.3, -e.r * 0.35, e.r * 0.15, 0, 0, e.r * 1.05);
  g.addColorStop(0, '#7b8294'); g.addColorStop(1, '#3a3d48');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, e.r, 0, TAU); ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = '#1e1f27'; ctx.beginPath(); ctx.arc(0, 0, e.r, 0, TAU); ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.26)'; ctx.beginPath(); ctx.arc(0, 0, e.r - 12, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-e.r * 0.3, -e.r * 0.12, e.r * 0.2, 0, TAU); ctx.arc(e.r * 0.3, -e.r * 0.12, e.r * 0.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1c1c24'; ctx.beginPath(); ctx.arc(-e.r * 0.26, -e.r * 0.1, e.r * 0.09, 0, TAU); ctx.arc(e.r * 0.26, -e.r * 0.1, e.r * 0.09, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#15151c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-e.r * 0.52, -e.r * 0.42); ctx.lineTo(-e.r * 0.12, -e.r * 0.26); ctx.moveTo(e.r * 0.52, -e.r * 0.42); ctx.lineTo(e.r * 0.12, -e.r * 0.26); ctx.stroke();
  ctx.fillStyle = e.cracked ? '#7a1f1f' : '#231a14'; ctx.beginPath(); ctx.ellipse(0, e.r * 0.32, e.r * 0.26, e.r * 0.18, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ff8a8a'; ctx.beginPath(); ctx.ellipse(0, e.r * 0.38, e.r * 0.14, e.r * 0.07, 0, 0, TAU); ctx.fill();
  if (e.cracked) {
    ctx.save(); ctx.rotate(0.5); ctx.fillStyle = '#ffe2b0'; rrect(ctx, e.r * 0.28, -e.r * 0.5, e.r * 0.62, e.r * 0.24, 6); ctx.fill(); ctx.strokeStyle = '#b98c4a'; ctx.lineWidth = 2; rrect(ctx, e.r * 0.28, -e.r * 0.5, e.r * 0.62, e.r * 0.24, 6); ctx.stroke(); ctx.restore();
  }
  if (e.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(1, e.flash * 5) + ')'; ctx.beginPath(); ctx.arc(0, 0, e.r, 0, TAU); ctx.fill(); }
  ctx.restore();
}
function drawChili(e) {
  const bob = Math.abs(Math.sin(e.t * 10 + e.phase)) * 10;
  drawShadow(e.x, e.baseY, 26, 8);
  ctx.save(); ctx.translate(e.x, e.y - bob + 10); ctx.scale(e.dir >= 0 ? 1 : -1, 1);
  const fl = Math.sin(e.t * 22) * 0.3;
  for (let i = 0; i < 3; i++) {
    ctx.save(); ctx.translate(-28 - i * 12, -2 + i * 4); ctx.rotate(Math.PI / 2 + fl * (i % 2 ? 1 : -1));
    ctx.fillStyle = i % 2 ? '#ffd23e' : '#ff9a1f';
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.quadraticCurveTo(10, 0, 0, 16); ctx.quadraticCurveTo(-10, 0, 0, -14); ctx.fill(); ctx.restore();
  }
  const g = ctx.createLinearGradient(-20, -20, 20, 20); g.addColorStop(0, '#ff6a5a'); g.addColorStop(1, '#c91414');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(22, 2); ctx.bezierCurveTo(18, -22, -8, -24, -20, -6); ctx.bezierCurveTo(-28, 8, -18, 22, 0, 22); ctx.bezierCurveTo(14, 22, 24, 14, 22, 2); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#5a0c0c'; ctx.stroke();
  ctx.strokeStyle = '#2f8a2a'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(16, -14); ctx.quadraticCurveTo(24, -28, 34, -26); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(2, -6, 6, 0, TAU); ctx.arc(16, -4, 5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#22100a'; ctx.beginPath(); ctx.arc(3, -5, 3, 0, TAU); ctx.arc(17, -3, 2.6, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#5a0c0c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-4, -14); ctx.lineTo(5, -10); ctx.moveTo(22, -12); ctx.lineTo(14, -9); ctx.stroke();
  ctx.beginPath(); ctx.arc(8, 8, 6, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
  if (e.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(1, e.flash * 5) + ')'; ctx.beginPath(); ctx.arc(4, 0, 34, 0, TAU); ctx.fill(); }
  ctx.restore();
}
function drawBomb(e) {
  if (e.state === 'fall') {
    const t = clamp(e.y / (e.baseY - 26), 0, 1);
    ctx.save(); ctx.strokeStyle = 'rgba(255,60,40,' + (0.35 + 0.5 * t) + ')'; ctx.lineWidth = 5; ctx.setLineDash([12, 8]);
    ctx.beginPath(); ctx.ellipse(e.x, e.baseY, 62 + 32 * t, 20 + 10 * t, 0, 0, TAU); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.strokeStyle = 'rgba(255,60,40,.5)'; ctx.lineWidth = 3; ctx.setLineDash([6, 10]);
    ctx.beginPath(); ctx.moveTo(e.x, e.y + 26); ctx.lineTo(e.x, e.baseY); ctx.stroke(); ctx.restore();
  }
  if (e.state === 'armed') {
    const pulse = 0.5 + 0.5 * Math.sin(S.time * 30);
    ctx.save(); ctx.strokeStyle = 'rgba(255,70,40,' + (0.4 + 0.5 * pulse) + ')'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(e.x, e.baseY, 78, 26, 0, 0, TAU); ctx.stroke(); ctx.restore();
    drawShadow(e.x, e.baseY, 30, 9);
  }
  ctx.save(); ctx.translate(e.x, e.y);
  if (e.state === 'flying') ctx.rotate(e.t * 10);
  else if (e.state === 'armed') { const shk = Math.sin(S.time * 40) * (e.fuseT < 0.6 ? 2.6 : 1); ctx.translate(shk, 0); }
  const g = ctx.createRadialGradient(-8, -10, 4, 0, 0, 30); g.addColorStop(0, '#6a6a7c'); g.addColorStop(0.5, '#34343f'); g.addColorStop(1, '#1c1c24');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 27, 0, TAU); ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#121218'; ctx.beginPath(); ctx.arc(0, 0, 27, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, 0, 19, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  ctx.fillStyle = '#3a3a46'; rrect(ctx, -9, -38, 18, 14, 4); ctx.fill();
  ctx.strokeStyle = '#c8a26a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, -38); ctx.quadraticCurveTo(10, -52, 4, -60); ctx.stroke();
  const sp = 5 + Math.sin(S.time * 30) * 3;
  ctx.fillStyle = '#ffd23e'; starPath(ctx, 4, -62, sp + 4, sp * 0.5, 8, S.time * 5); ctx.fill();
  ctx.fillStyle = '#ff8a1f'; starPath(ctx, 4, -62, sp, sp * 0.4, 8, S.time * 5); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-9, -2, 7, 0, TAU); ctx.arc(9, -2, 7, 0, TAU); ctx.fill();
  ctx.fillStyle = '#141418'; ctx.beginPath(); ctx.arc(-8, -1, 3.6, 0, TAU); ctx.arc(10, -1, 3.6, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-16, -13); ctx.lineTo(-4, -9); ctx.moveTo(16, -13); ctx.lineTo(4, -9); ctx.stroke();
  if (e.state === 'flying') { ctx.strokeStyle = '#9be7ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 4, 8, 0, Math.PI); ctx.stroke(); }
  else { ctx.strokeStyle = '#ffd7c0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 6, 7, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke(); }
  if (e.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(1, e.flash * 5) + ')'; ctx.beginPath(); ctx.arc(0, 0, 30, 0, TAU); ctx.fill(); }
  ctx.restore();
}

// ---------------------------------------------------------------- 보스 그리기
function drawBoss(b) {
  const bob = Math.sin(b.t * 2.2) * 8;
  drawShadow(b.x, b.baseY, 168 * b.size, 34 * b.size);
  ctx.save(); ctx.translate(b.x, b.y + bob); ctx.scale(b.size, b.size);
  if (b.kind === 'barbell_king') drawBarbellKing(b); else drawGiantPan(b);
  if (b.flash > 0) { ctx.globalAlpha = Math.min(0.6, b.flash * 4); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 170, 0, TAU); ctx.fill(); }
  ctx.restore();
}
function drawCrown(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = '#ffd23e'; c.strokeStyle = '#7a4400'; c.lineWidth = 6; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(-46, 22); c.lineTo(-54, -22); c.lineTo(-24, 2); c.lineTo(0, -32); c.lineTo(24, 2); c.lineTo(54, -22); c.lineTo(46, 22); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#ff4d6d'; c.beginPath(); c.arc(0, 8, 7, 0, TAU); c.fill();
  c.fillStyle = '#4fc3ff'; c.beginPath(); c.arc(-26, 10, 5, 0, TAU); c.arc(26, 10, 5, 0, TAU); c.fill();
  c.restore();
}
function drawBarbellKing(b) {
  // 황금 바벨 (가운데 원판에 얼굴)
  const gBar = ctx.createLinearGradient(0, -20, 0, 20); gBar.addColorStop(0, '#fff0a0'); gBar.addColorStop(0.5, '#ffc82e'); gBar.addColorStop(1, '#c98a10');
  ctx.fillStyle = gBar; rrect(ctx, -210, -18, 420, 36, 14); ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#7a4400'; rrect(ctx, -210, -18, 420, 36, 14); ctx.stroke();
  // 양쪽 원판 스택
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const px = sx * (150 + i * 30), hgt = 190 - i * 34;
      const gp = ctx.createLinearGradient(px - 16, 0, px + 16, 0); gp.addColorStop(0, '#ffe98a'); gp.addColorStop(0.5, '#ffc82e'); gp.addColorStop(1, '#b87708');
      ctx.fillStyle = gp; rrect(ctx, px - 15, -hgt / 2, 30, hgt, 12); ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#7a4400'; rrect(ctx, px - 15, -hgt / 2, 30, hgt, 12); ctx.stroke();
    }
  }
  // 가운데 원판
  const gC = ctx.createRadialGradient(-25, -30, 10, 0, 0, 108); gC.addColorStop(0, '#fff5b0'); gC.addColorStop(0.5, '#ffc82e'); gC.addColorStop(1, '#c4860c');
  ctx.fillStyle = gC; ctx.beginPath(); ctx.arc(0, 0, 100, 0, TAU); ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#7a4400'; ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(0, 0, 82, 0, TAU); ctx.stroke();
  // 얼굴
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-32, -22, 21, 0, TAU); ctx.arc(32, -22, 21, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2a1608'; ctx.beginPath(); ctx.arc(-28, -18, 10, 0, TAU); ctx.arc(28, -18, 10, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-31, -22, 3.5, 0, TAU); ctx.arc(25, -22, 3.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#5a2e00'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-58, -52); ctx.lineTo(-14, -38); ctx.moveTo(58, -52); ctx.lineTo(14, -38); ctx.stroke();
  // 콧수염 + 입
  ctx.fillStyle = '#7a3a00'; ctx.beginPath(); ctx.moveTo(0, 16); ctx.quadraticCurveTo(-34, 6, -44, 24); ctx.quadraticCurveTo(-20, 30, 0, 24); ctx.quadraticCurveTo(20, 30, 44, 24); ctx.quadraticCurveTo(34, 6, 0, 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3a1a06'; ctx.beginPath(); ctx.ellipse(0, 44, 26, 15, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(-11, 39, 6, 5, 0, 0, TAU); ctx.ellipse(11, 39, 6, 5, 0, 0, TAU); ctx.fill();
  // 왕관
  drawCrown(ctx, 0, -128, 1.05);
  sparkle(ctx, -136, -70, 16, '#fff7c0'); sparkle(ctx, 138, -64, 13, '#fff7c0');
}
function drawGiantPan(b) {
  // 거대 프라이팬
  ctx.save(); ctx.rotate(-0.55);
  const gH = ctx.createLinearGradient(120, 0, 300, 0); gH.addColorStop(0, '#3a3d48'); gH.addColorStop(1, '#1f2129');
  ctx.fillStyle = gH; rrect(ctx, 115, -20, 190, 40, 20); ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = '#14151b'; rrect(ctx, 115, -20, 190, 40, 20); ctx.stroke();
  ctx.fillStyle = '#ffd23e'; ctx.beginPath(); ctx.arc(280, 0, 8, 0, TAU); ctx.fill();
  ctx.restore();
  // 불꽃 숨결
  for (let i = 0; i < 5; i++) {
    const fl = Math.sin(b.t * 9 + i * 1.3) * 12;
    ctx.fillStyle = i % 2 ? 'rgba(255,170,40,.85)' : 'rgba(255,90,30,.8)';
    ctx.beginPath(); ctx.ellipse(-96 + i * 48, -128 - fl, 22, 36 + fl * 0.5, 0, 0, TAU); ctx.fill();
  }
  const g = ctx.createRadialGradient(-35, -40, 15, 0, 0, 140); g.addColorStop(0, '#7b8294'); g.addColorStop(0.6, '#434653'); g.addColorStop(1, '#22232b');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 122, 0, TAU); ctx.fill();
  ctx.lineWidth = 12; ctx.strokeStyle = '#ffc82e'; ctx.beginPath(); ctx.arc(0, 0, 122, 0, TAU); ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = '#7a4400'; ctx.beginPath(); ctx.arc(0, 0, 131, 0, TAU); ctx.stroke();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.arc(0, 0, 100, 0, TAU); ctx.stroke();
  // 얼굴
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-40, -28, 25, 0, TAU); ctx.arc(40, -28, 25, 0, TAU); ctx.fill();
  ctx.fillStyle = '#16161c'; ctx.beginPath(); ctx.arc(-34, -24, 12, 0, TAU); ctx.arc(34, -24, 12, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#111116'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-72, -68); ctx.lineTo(-14, -48); ctx.moveTo(72, -68); ctx.lineTo(14, -48); ctx.stroke();
  ctx.fillStyle = '#4a1212'; ctx.beginPath(); ctx.ellipse(0, 46, 46, 30, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ff8a8a'; ctx.beginPath(); ctx.ellipse(0, 56, 26, 12, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-34 + i * 20, 22); ctx.lineTo(-24 + i * 20, 22); ctx.lineTo(-29 + i * 20, 36); ctx.closePath(); ctx.fill(); }
  sparkle(ctx, -128, -80, 15, '#fff7c0'); sparkle(ctx, 120, -92, 12, '#fff7c0');
}

// ---------------------------------------------------------------- 주인공 (준영이 손그림)
function drawHero() {
  const h = S.hero;
  const bob = Math.sin(S.time * 3.2) * 3;
  let offX = 0, tilt = 0, p = 0;
  if (h.dashT > 0) {
    p = 1 - h.dashT / h.dashDur;
    offX = h.dashDir * 128 * Math.sin(Math.PI * p);
    tilt = h.dashDir * 0.17 * Math.sin(Math.PI * p);
  }
  const hx = HERO_X + offX, feet = HERO_FEET;
  const blink = S.invuln > 0 && Math.floor(S.time * 16) % 2 === 0;
  drawShadow(hx, feet + 4, 100, 22);
  const pulse = 0.85 + 0.15 * Math.sin(S.time * 4);
  const auraR = HERO_H * 0.78;
  const aura = ctx.createRadialGradient(hx, HERO_CY, 16, hx, HERO_CY, auraR);
  aura.addColorStop(0, 'rgba(255,250,220,' + (0.8 * pulse) + ')');
  aura.addColorStop(0.55, 'rgba(255,226,140,' + (0.32 * pulse) + ')');
  aura.addColorStop(1, 'rgba(255,226,140,0)');
  ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(hx, HERO_CY, auraR, 0, TAU); ctx.fill();

  ctx.save();
  if (blink) ctx.globalAlpha = 0.42;
  ctx.save(); ctx.translate(hx, feet); ctx.rotate(tilt); ctx.translate(-hx, -feet);
  if (IMG.hero) { ctx.save(); ctx.filter = 'drop-shadow(0 4px 4px rgba(70,35,0,.5))'; const hw = HERO_H * imgAspect(IMG.hero, 412 / 640); ctx.drawImage(IMG.hero, hx - hw / 2, feet - HERO_H + bob, hw, HERO_H); ctx.restore(); }
  else drawHeroFallback(hx - HERO_W / 2, feet - HERO_H + bob, HERO_W, HERO_H);
  ctx.restore();
  drawHeroKettle(hx, feet, p);
  ctx.restore();
}
function drawHeroKettle(hx, feet, dashP) {
  const h = S.hero;
  if (h.slamT > 0) {
    const q = 1 - h.slamT / h.slamDur;
    if (q < 0.22) {
      const k = easeOut(q / 0.22);
      const kx = lerp(hx + 132, HERO_X, k), ky = lerp(feet - 180, 186, k), ks = lerp(1, 1.5, k), krot = lerp(0, -0.18, k);
      drawKettleAt(kx, ky, ks, krot);
    } else if (q < 0.4) {
      const k = (q - 0.22) / 0.18;
      drawKettleAt(HERO_X, lerp(186, feet - 46, k * k), lerp(1.5, 1.9, k), 0.1);
    } else {
      const k = (q - 0.4) / 0.6;
      drawKettleAt(HERO_X, feet - 44, lerp(1.9, 1.62, Math.min(1, k * 3)), 0);
    }
    return;
  }
  if (h.dashT > 0) {
    const s = Math.sin(Math.PI * dashP);
    drawKettleAt(hx + h.dashDir * 138 * s, feet - 210 - 39 * s, 1.15, h.dashDir * (0.6 + 1.7 * dashP) * s);
    return;
  }
  drawKettleAt(hx + 132, feet - 180 + Math.sin(S.time * 3.2 + 1) * 10, 1, Math.sin(S.time * 2.4) * 0.06);
}
function drawKettleAt(kx, ky, ks, krot) {
  const kh = KETTLE_H * ks, kw = KETTLE_H * imgAspect(IMG.kettle, 253 / 330) * ks;
  ctx.save(); ctx.translate(kx, ky); ctx.rotate(krot);
  if (IMG.kettle) { ctx.save(); ctx.filter = 'drop-shadow(0 4px 4px rgba(70,35,0,.5))'; ctx.drawImage(IMG.kettle, -kw / 2, -kh / 2, kw, kh); ctx.restore(); }
  else drawKettleFallback(kw, kh);
  ctx.restore();
}

// ---------------------------------------------------------------- 전경 이펙트
function drawTopFx() {
  for (const sl of slashes) {
    const p = clamp(sl.t / sl.dur, 0, 1);
    const cx = HERO_X + sl.dir * 50, cy = HERO_CY + 8;
    const rad = 165 + 88 * easeOut(p);
    const a0 = sl.dir > 0 ? -0.95 : Math.PI - 0.95;
    const a1 = sl.dir > 0 ? 0.95 : Math.PI + 0.95;
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - p); ctx.lineCap = 'round';
    ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 20 * (1 - p * 0.5);
    ctx.beginPath(); ctx.arc(cx, cy, rad, a0, a1); ctx.stroke();
    ctx.strokeStyle = '#fffbe0'; ctx.lineWidth = 8 * (1 - p * 0.5);
    ctx.beginPath(); ctx.arc(cx, cy, rad + 12, a0 + 0.12, a1 - 0.12); ctx.stroke();
    ctx.restore();
  }
  for (const p of particles) {
    const a = clamp(p.life / p.maxLife * 1.5, 0, 1);
    ctx.globalAlpha = a;
    if (p.kind === 'star') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.col;
      starPath(ctx, 0, 0, p.size, p.size * 0.45, 4, 0); ctx.fill(); ctx.restore();
    } else {
      ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, p.size * (0.5 + 0.5 * a)), 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  for (const t of texts) {
    ctx.globalAlpha = clamp(t.life / t.maxLife * 1.8, 0, 1);
    outText(ctx, t.str, t.x, t.y, t.size, t.col, t.stroke, Math.max(4, t.size * 0.22), 'center');
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- HUD
function drawHUD() {
  // 하트 3개
  for (let i = 0; i < 3; i++) {
    const hx = 46 + i * 46, hy = 46;
    heartPath(ctx, hx, hy, 17);
    ctx.fillStyle = i < S.hearts ? '#ff5470' : 'rgba(255,255,255,.28)';
    ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = i < S.hearts ? '#5a1608' : 'rgba(90,50,20,.5)'; ctx.stroke();
    if (i < S.hearts) { ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.ellipse(hx - 6, hy - 6, 4, 2.6, -0.5, 0, TAU); ctx.fill(); }
  }
  // 점수
  outText(ctx, '점수', 36, 90, 18, '#ffe9a8', '#4a2a08', 5, 'left');
  outText(ctx, fmt(S.score), 36, 122, 42, '#ffffff', '#4a2a08', 9, 'left');
  outText(ctx, '★ 최고 ' + fmt(Math.max(S.best, S.score)), 36, 158, 20, '#fff5cc', '#4a2a08', 6, 'left');

  // 콤보
  if (S.combo >= 2) {
    const cx = 640, cy = 62;
    const pop = S.comboTimer < 0.6 ? 1 + 0.06 * Math.sin(S.time * 30) : 1;
    const mult = comboMult();
    ctx.save(); ctx.translate(cx, cy); ctx.scale(pop, pop);
    outText(ctx, '콤보 ' + S.combo, -46, 0, 42, '#fff4b0', '#7a2e00', 11, 'center');
    outText(ctx, 'x' + mult, 110, 4, 50, mult >= 5 ? '#ff5a3c' : '#ffd84d', '#7a2e00', 11, 'center');
    ctx.restore();
    const bw = 220;
    ctx.fillStyle = 'rgba(60,30,0,.45)'; rrect(ctx, cx - bw / 2, cy + 30, bw, 10, 5); ctx.fill();
    ctx.fillStyle = mult >= 5 ? '#ff6a3c' : '#ffd84d'; rrect(ctx, cx - bw / 2, cy + 30, bw * clamp(S.comboTimer / COMBO_TIME, 0, 1), 10, 5); ctx.fill();
  }

  // 보스 HP 바
  if (S.boss && !S.boss.dead) {
    const b = S.boss, bx = 410, by = 140, bw = 460, bh = 20;
    outText(ctx, '👑 ' + b.name, 640, 120, 24, '#fff2b0', '#5a2200', 8, 'center');
    rrect(ctx, bx, by, bw, bh, 10); ctx.fillStyle = 'rgba(40,15,0,.62)'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#3a1c04'; ctx.stroke();
    const pct = clamp(b.hp / b.maxHp, 0, 1);
    if (pct > 0) { const g = ctx.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, '#ff5a3c'); g.addColorStop(1, '#ffd84d'); rrect(ctx, bx + 3, by + 3, Math.max(8, (bw - 6) * pct), bh - 6, 7); ctx.fillStyle = g; ctx.fill(); }
    outText(ctx, b.hp + ' / ' + b.maxHp, bx + bw + 34, by + bh / 2 + 1, 18, '#fff', '#4a2200', 5, 'center');
  }

  // 피버 게이지
  const gx = 470, gy = 597, gw = 340, gh = 16;
  outText(ctx, '피버', gx - 12, gy + gh / 2, 17, '#ffe9a8', '#4a2a08', 5, 'right');
  rrect(ctx, gx, gy, gw, gh, 8); ctx.fillStyle = 'rgba(55,28,0,.62)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#3a1c04'; ctx.stroke();
  const fp = clamp(S.fever / FEVER_MAX, 0, 1);
  if (fp > 0) {
    const g = ctx.createLinearGradient(gx, 0, gx + gw, 0); g.addColorStop(0, S.feverReady ? '#ffe14d' : '#ff8a3c'); g.addColorStop(1, S.feverReady ? '#fff7c2' : '#ffe14d');
    rrect(ctx, gx + 2, gy + 2, Math.max(4, (gw - 4) * fp), gh - 4, 6); ctx.fillStyle = g; ctx.fill();
  }
  if (S.feverReady) {
    ctx.save(); ctx.globalAlpha = 0.5 + 0.5 * Math.sin(S.time * 12); outText(ctx, 'MAX!', gx + gw + 24, gy + gh / 2, 18, '#fff7c2', '#7a3c00', 5, 'center'); ctx.restore();
  }

  // 돌진 버튼 (좌·우)
  const lp = touch.left || keys.left, rp = touch.right || keys.right;
  drawButton(UI.left, { fill: lp ? '#ffe27a' : 'rgba(255,252,240,.88)', lw: 5, radius: 24, label: '◀ 돌진', size: 32, col: '#4a2b0c', sub: '← / 왼쪽 화면', subSize: 13 });
  drawButton(UI.right, { fill: rp ? '#ffe27a' : 'rgba(255,252,240,.88)', lw: 5, radius: 24, label: '돌진 ▶', size: 32, col: '#4a2b0c', sub: '→ / 오른쪽 화면', subSize: 13 });

  // 1000톤 쾅 버튼
  const ready = S.feverReady;
  const cdMax = ready ? 0.85 : SLAM_CD;
  const cd = clamp(S.slamCd / cdMax, 0, 1);
  const sc = (ready ? 1 + 0.035 * Math.sin(S.time * 10) : 1) * (touch.slam ? 0.97 : 1);
  drawButton(UI.slam, { grad: ready ? ['#ffe95a', '#ff9a1f'] : ['#ffb43c', '#ff7a1f'], lw: 6, radius: 28, scale: sc, label: ready ? '★ 황금 충격파! ★' : '1000톤 쾅!', size: ready ? 35 : 40, col: '#ffffff', textStroke: '#7a2c00', textLw: 9, sub: ready ? '피버 MAX 폭발!!' : 'Space / 가운데 터치', subCol: 'rgba(255,255,255,.92)', subSize: 13 });
  if (cd > 0) { rrect(ctx, UI.slam.x, UI.slam.y, UI.slam.w, UI.slam.h, 28); ctx.fillStyle = 'rgba(40,20,0,' + (0.32 * cd) + ')'; ctx.fill(); }

  // 우상단 일시정지·음소거·스킨 전환
  drawIconButton(PAUSE_BTN, 'pause', S.state === 'paused');
  drawIconButton(MUTE_BTN, 'mute', S.muted);
  drawSkinBtn();
}
function drawSkinBtn() {
  const b = SKIN_BTN;
  const ill = (S.skin === 'illust');
  const label = ill ? '✨ 일러스트' : '🎨 손그림';
  ctx.save();
  ctx.shadowColor = 'rgba(60,25,0,.3)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  rrect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
  ctx.fillStyle = ill ? '#fff9e8' : '#4a3320'; ctx.fill();
  ctx.restore();
  rrect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
  ctx.lineWidth = 4; ctx.strokeStyle = ill ? '#3a2610' : '#ffe9b0'; ctx.stroke();
  outText(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 1, 20, ill ? '#4a2b0c' : '#fff3cf', null, 0, 'center', 800);
}
function drawIconButton(b, kind, active) {
  ctx.save();
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fillStyle = active ? '#ffe27a' : 'rgba(255,252,240,.9)'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#4a2b0c'; ctx.stroke();
  ctx.fillStyle = '#4a2b0c';
  if (kind === 'pause') {
    if (S.state === 'paused' || active === true && S.state === 'paused') {
      ctx.beginPath(); ctx.moveTo(b.x - 7, b.y - 11); ctx.lineTo(b.x + 11, b.y); ctx.lineTo(b.x - 7, b.y + 11); ctx.closePath(); ctx.fill();
    } else {
      rrect(ctx, b.x - 9, b.y - 11, 6, 22, 2); ctx.fill(); rrect(ctx, b.x + 3, b.y - 11, 6, 22, 2); ctx.fill();
    }
  } else {
    // 스피커
    ctx.beginPath(); ctx.moveTo(b.x - 13, b.y - 5); ctx.lineTo(b.x - 6, b.y - 5); ctx.lineTo(b.x + 2, b.y - 12); ctx.lineTo(b.x + 2, b.y + 12); ctx.lineTo(b.x - 6, b.y + 5); ctx.lineTo(b.x - 13, b.y + 5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4a2b0c'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    if (active) { ctx.beginPath(); ctx.moveTo(b.x + 7, b.y - 7); ctx.lineTo(b.x + 15, b.y + 7); ctx.moveTo(b.x + 15, b.y - 7); ctx.lineTo(b.x + 7, b.y + 7); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(b.x + 4, b.y, 8, -0.7, 0.7); ctx.stroke(); ctx.beginPath(); ctx.arc(b.x + 4, b.y, 14, -0.7, 0.7); ctx.stroke(); }
  }
  ctx.restore();
}
function drawBanner() {
  const b = S.banner;
  if (!b || !b.text || b.t >= b.dur) return;
  const p = b.t / b.dur;
  const sc = p < 0.16 ? easeOut(p / 0.16) * 1.08 : 1 - Math.min(1, (p - 0.16) * 0.25) * 0.06;
  const alpha = p > 0.78 ? clamp((1 - p) / 0.22, 0, 1) : 1;
  // 1.5배 근육 닭 머리 위·보스 HP 바 아래로 들어오는 높이(상단 콤보·보스바와 1.5배 영웅 사이)
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(640, 196); ctx.scale(sc, sc);
  outText(ctx, b.text, 0, 0, 56, b.col, '#4a2200', 12, 'center');
  if (b.sub) outText(ctx, b.sub, 0, 40, 18, '#fff7d6', '#4a2200', 7, 'center');
  ctx.restore();
}

// ---------------------------------------------------------------- 일시정지 · 게임오버
function drawPause() {
  ctx.save(); ctx.fillStyle = 'rgba(40,20,0,.55)'; ctx.fillRect(0, 0, VW, VH); ctx.restore();
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
  rrect(ctx, 400, 220, 480, 400, 36); ctx.fillStyle = '#fff9e8'; ctx.fill(); ctx.restore();
  rrect(ctx, 400, 220, 480, 400, 36); ctx.lineWidth = 7; ctx.strokeStyle = '#3a2610'; ctx.stroke();
  outText(ctx, '일시정지', 640, 292, 54, '#ff8a3c', '#4a2608', 12, 'center');
  drawButton(UI.pauseResume, { grad: ['#ff9a3c', '#ff5a2c'], lw: 5, radius: 24, label: '계속하기', size: 36, col: '#ffffff', textStroke: '#5a1f00', textLw: 8 });
  drawButton(UI.pauseRestart, { fill: '#ffe9b0', lw: 4, radius: 20, label: '다시 시작', size: 28, col: '#4a2b0c' });
  drawButton(UI.pauseArcade, { fill: '#fff3cf', lw: 3.5, radius: 18 });
  drawHouse(540, 548, 0.95, '#4a2b0c');
  outText(ctx, '오락실로 돌아가기', 558, 548, 22, '#4a2b0c', null, 0, 'left', 800);
  if (S.banner && S.banner.text && S.banner.t < S.banner.dur) { /* paused banner is covered */ }
}
function drawGameOver() {
  ctx.save(); ctx.fillStyle = 'rgba(40,20,0,' + Math.min(0.68, 0.68 * Math.min(1, S.gameOverT * 3 + 0.3)) + ')'; ctx.fillRect(0, 0, VW, VH); ctx.restore();
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 32; ctx.shadowOffsetY = 14;
  rrect(ctx, 330, 84, 620, 566, 40); ctx.fillStyle = '#fff9e8'; ctx.fill(); ctx.restore();
  rrect(ctx, 330, 84, 620, 566, 40); ctx.lineWidth = 7; ctx.strokeStyle = '#3a2610'; ctx.stroke();
  outText(ctx, '게임 오버!', 640, 156, 64, '#ff5a3c', '#4a2608', 14, 'center');
  if (S.newBest) {
    ctx.save(); ctx.translate(640, 208); ctx.rotate(Math.sin(S.time * 5) * 0.04);
    drawStarBadge(0, 0, 34, '#ffd23e');
    outText(ctx, '★ 새 최고점!! ★', 0, 0, 23, '#7a3c00', '#fff3b0', 5, 'center'); ctx.restore();
  }
  outText(ctx, '점수', 640, 246, 20, '#7a5a32', null, 0, 'center', 800);
  outText(ctx, fmt(S.score), 640, 302, 74, '#ffd23e', '#4a2608', 14, 'center');
  outText(ctx, '최고점 ' + fmt(S.best), 640, 358, 26, '#5a3412', null, 0, 'center', 900);
  outText(ctx, '최대 콤보 ' + S.maxCombo + ' · 격파 ' + S.kills + ' · PERFECT ' + S.perfects, 640, 398, 19, '#7a5a32', null, 0, 'center', 700);
  drawButton(UI.overRestart, { grad: ['#ff9a3c', '#ff5a2c'], lw: 6, radius: 28, label: '다시 하기!', size: 40, col: '#ffffff', textStroke: '#5a1f00', textLw: 9 });
  drawButton(UI.overArcade, { fill: '#ffe9b0', lw: 3.5, radius: 20 });
  drawHouse(552, 582, 0.95, '#4a2b0c');
  outText(ctx, '오락실로 돌아가기', 570, 582, 22, '#4a2b0c', null, 0, 'left', 800);
  outText(ctx, 'Enter / Space 로도 다시 시작!', 640, 626, 16, '#8a6a44', null, 0, 'center', 700);
}
// ---------------------------------------------------------------- 초기화 / 루프
let lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!S.ready) return;
  let dt = lastTs ? (ts - lastTs) / 1000 : 0.016;
  lastTs = ts;
  if (dt > 0.05) dt = 0.05;
  if (dt < 0) dt = 0;
  update(dt);
  render();
}

async function init() {
  cv = document.getElementById('game');
  if (!cv) return;
  ctx = cv.getContext('2d');
  const saved = Store.get(SAVE_KEY, null);
  if (saved && typeof saved === 'object') {
    S.best = Number(saved.best) || 0;
    S.muted = !!saved.muted;
  }
  Sound.muted = S.muted;
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 120));
  cv.addEventListener('pointerdown', onPointerDown);
  cv.addEventListener('pointermove', onPointerMove);
  cv.addEventListener('pointerup', onPointerUp);
  cv.addEventListener('pointercancel', onPointerUp);
  cv.addEventListener('lostpointercapture', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearHeldInput);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (S.state === 'playing') togglePause(); clearHeldInput(); }
  });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  buildBackground();
  titleBg = buildTitleBg();
  requestAnimationFrame(frame);
  const res = await loadAssets();
  S.loadError = res.some((ok) => !ok);
  S.state = 'title';
  S.ready = true;
}

// ---------------------------------------------------------------- 디버그/테스트 API
window.__game = {
  version: '1.1.0',
  get ready() { return S.ready; },
  get state() { return S.state; },
  get skin() { return S.skin; },
  get skinPref() { return skinPref; },
  setSkin(p) { applySkin(p, true); return S.skin; },
  toggleSkin,
  S, Sound, bgm, bgmSync,
  get enemies() { return enemies; },
  get boss() { return S.boss; },
  get texts() { return texts; },
  get particles() { return particles; },
  get touch() { return { left: touch.left, right: touch.right, slam: touch.slam }; },
  get keys() { return { left: keys.left, right: keys.right }; },
  get pointerCount() { return pointerControls.size; },
  ringR, isPerfect, comboMult,
  start() { startGame(); },
  restart() { startGame(); },
  pause: togglePause,
  resume: togglePause,
  toTitle,
  mute: toggleMute,
  dash: doDash,
  slam: doSlam,
  spawn(type, props) {
    const side = props && props.side != null ? props.side : -1;
    if (type === 'jelly') return spawnJelly(side);
    if (type === 'bee') return spawnBee(side);
    if (type === 'pan') return spawnPan(side);
    if (type === 'chili') return spawnChili(side);
    if (type === 'bomb') return spawnBomb();
    return null;
  },
  addEnemy(kind, x, opts) {
    if (kind === 'bomb') return makeEnemy('bomb', Object.assign({ x, baseY: 600, y: 300, vy: 0, dir: 0, speed: 0, r: 27, state: 'armed', fuseT: 99, score: 150, feverGain: 8, col: '#2c2c36' }, opts || {}));
    if (kind === 'chili') return makeEnemy('chili', Object.assign({ x, baseY: 600, y: 578, r: 28, dir: -1, speed: 60, score: 150, feverGain: 8, col: '#ff3b30' }, opts || {}));
    if (kind === 'bee') return makeEnemy('bee', Object.assign({ x, y0: 450, y: 450, baseY: 494, r: 24, dir: -1, speed: 40, score: 150, feverGain: 7, col: '#ffd23e' }, opts || {}));
    if (kind === 'pan') return makeEnemy('pan', Object.assign({ x, baseY: 600, y: 563, r: 46, dir: -1, speed: 30, hp: 2, maxHp: 2, score: 250, feverGain: 11, col: '#4b4f5c' }, opts || {}));
    return makeEnemy('jelly', Object.assign({ x, baseY: 600, y: 572, r: 34, dir: -1, speed: 30, score: 100, feverGain: 7, col: '#ff8ac0' }, opts || {}));
  },
  spawnBoss(i) { S.boss = null; S.bossIndex = i == null ? 0 : i; return spawnBoss(S.bossIndex); },
  setCombo(n) { S.combo = n; S.comboTimer = COMBO_TIME; if (n > S.maxCombo) S.maxCombo = n; },
  setRing(r) {
    const target = r == null ? RING_ZONE : r;
    S.ringT = clamp((RING_START - target) / (RING_START - RING_END) * RING_CYCLE, 0, RING_CYCLE - 0.001);
  },
  setFever(v, ready) { S.fever = clamp(v == null ? FEVER_MAX : v, 0, FEVER_MAX); S.feverReady = ready == null ? S.fever >= FEVER_MAX : !!ready; },
  setHearts(n) { S.hearts = n; },
  setInvuln(v) { S.invuln = v; },
  hurt() { return hurtPlayer(); },
  clearEnemies() { enemies.length = 0; },
  clearBoss() { S.boss = null; },
  resetRing, setBanner,
  forceKillAll() {
    for (const e of enemies.slice()) {
      if (e.dead) continue;
      if (e.kind === 'bomb' || e.kind === 'chili') deflectHazard(e, -1, false);
      else hitEnemy(e, 9999, false, 'debug');
    }
  },
  cheatCombo(n) { S.combo = n; S.comboTimer = COMBO_TIME; if (n > S.maxCombo) S.maxCombo = n; checkBossSpawn(); }
};
window.__mcs = window.__game;

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
})();
