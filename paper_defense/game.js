/* =========================================================================
   종이왕국 디펜스 (Paper Kingdom Defense) — 준영이 오락실 3호
   가로형 라인 디펜스 · 스케치북 종이 컷아웃 스타일 · Web Audio 합성 효과음
   외부 라이브러리 0개 (그래픽: 캔버스 절차 드로잉 + 표지 일러스트 1장)
   ========================================================================= */
(() => {
'use strict';

/* ============================ 0. 상수 & 유틸 ============================ */
const W = 1280, H = 720;
const GROUND_Y = 566;
const BASE_FRONT = 176;
const SPAWN_X = 1300;
const TAU = Math.PI * 2;
const SNAP_MOMENT = 0.52;
const SNAP_DURATION = 2.05;
const FONT = '"Noto Sans KR","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
const KEY_BEST = 'paperDefense.v1.best';
const KEY_MUTE = 'paperDefense.v1.muted';

const clamp = (v, a, b) => (v < a ? a : (v > b ? b : v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = a => a[(Math.random() * a.length) | 0];
const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; t = clamp(t, 0, 1); return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
function mulberry32(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const $ = id => document.getElementById(id);

/* localStorage 안전 래퍼 */
const store = {
  get(k, d){ try { const v = window.localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v){ try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
};

/* ============================ 1. 사운드 (Web Audio 합성) ============================ */
const Sound = (() => {
  let ac = null, master = null, noiseBuf = null;
  let muted = !!store.get(KEY_MUTE, false);

  function ensure(){
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ac = new AC(); } catch (e) { ac = null; return null; }
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ac.destination);
    const len = ac.sampleRate;
    noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return ac;
  }
  function unlock(){
    const a = ensure();
    if (a && a.state === 'suspended') { try { a.resume(); } catch (e) {} }
  }
  function setMuted(m){
    muted = !!m; store.set(KEY_MUTE, muted);
    if (master && ac) { try { master.gain.setTargetAtTime(muted ? 0 : 0.55, ac.currentTime, 0.02); } catch (e) {} }
  }
  function toggle(){ setMuted(!muted); return muted; }

  function osc(o){
    if (muted) return;
    const c = ensure(); if (!c) return;
    const t0 = c.currentTime + Math.max(0, o.delay || 0);
    const dur = Math.max(0.02, o.dur || 0.12);
    const o1 = c.createOscillator(), g = c.createGain();
    o1.type = o.type || 'sine';
    o1.frequency.setValueAtTime(Math.max(20, o.freq || 440), t0);
    if (o.to) o1.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0003, o.vol || 0.2), t0 + (o.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o1.connect(g); g.connect(master);
    o1.start(t0); o1.stop(t0 + dur + 0.05);
  }
  function noise(o){
    if (muted) return;
    const c = ensure(); if (!c || !noiseBuf) return;
    const t0 = c.currentTime + Math.max(0, o.delay || 0);
    const dur = Math.max(0.02, o.dur || 0.15);
    const src = c.createBufferSource();
    src.buffer = noiseBuf; src.loop = true;
    const f = c.createBiquadFilter();
    f.type = o.type || 'bandpass'; f.Q.value = o.q == null ? 0.8 : o.q;
    f.frequency.setValueAtTime(Math.max(30, o.freq || 1200), t0);
    if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.sweepTo), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0003, o.vol || 0.2), t0 + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.06);
  }

  const fx = {
    click(){ osc({ freq: 620, to: 780, dur: 0.06, type: 'triangle', vol: 0.18 }); },
    place(){ osc({ freq: 430, to: 700, dur: 0.1, type: 'triangle', vol: 0.24 }); osc({ freq: 900, dur: 0.09, type: 'sine', vol: 0.13, delay: 0.07 }); },
    deny(){ osc({ freq: 210, to: 150, dur: 0.13, type: 'square', vol: 0.08 }); osc({ freq: 190, to: 140, dur: 0.13, type: 'square', vol: 0.08, delay: 0.12 }); },
    slash(){ noise({ dur: 0.09, vol: 0.22, freq: 2600, q: 1.1, type: 'highpass', sweepTo: 900 }); },
    laser(){ osc({ freq: 1250, to: 280, dur: 0.11, type: 'sawtooth', vol: 0.1 }); osc({ freq: 2100, to: 600, dur: 0.07, type: 'square', vol: 0.045 }); },
    rocket(){ noise({ dur: 0.4, vol: 0.2, freq: 500, q: 0.9, type: 'lowpass', sweepTo: 1600 }); osc({ freq: 160, to: 420, dur: 0.3, type: 'sawtooth', vol: 0.07 }); },
    boom(){ noise({ dur: 0.42, vol: 0.4, freq: 900, q: 0.6, type: 'lowpass', sweepTo: 120 }); osc({ freq: 150, to: 44, dur: 0.36, type: 'sine', vol: 0.32 }); osc({ freq: 90, to: 38, dur: 0.4, type: 'triangle', vol: 0.2, delay: 0.02 }); },
    water(){ noise({ dur: 0.55, vol: 0.26, freq: 900, q: 0.7, type: 'bandpass', sweepTo: 2200 }); for (let i = 0; i < 4; i++) osc({ freq: 700 + Math.random() * 500, to: 1200 + Math.random() * 600, dur: 0.07, type: 'sine', vol: 0.07, delay: 0.08 + i * 0.09 }); },
    pop(){ osc({ freq: 330, to: 560, dur: 0.08, type: 'triangle', vol: 0.2 }); },
    unitDown(){ osc({ freq: 420, to: 110, dur: 0.3, type: 'triangle', vol: 0.18 }); noise({ dur: 0.2, vol: 0.14, freq: 500, type: 'lowpass' }); },
    baseHit(){ osc({ freq: 130, to: 70, dur: 0.18, type: 'sawtooth', vol: 0.2 }); noise({ dur: 0.15, vol: 0.2, freq: 300, q: 0.6, type: 'lowpass' }); },
    full(){ [784, 988, 1175, 1568].forEach((f, i) => osc({ freq: f, dur: 0.16, type: 'triangle', vol: 0.16, delay: i * 0.06 })); },
    wave(){ [523, 659, 784, 1047].forEach((f, i) => { osc({ freq: f, dur: 0.2, type: 'triangle', vol: 0.18, delay: i * 0.09 }); osc({ freq: f * 2, dur: 0.16, type: 'sine', vol: 0.08, delay: i * 0.09 }); }); },
    roar(){ osc({ freq: 120, to: 62, dur: 0.6, type: 'sawtooth', vol: 0.24 }); osc({ freq: 90, to: 48, dur: 0.65, type: 'square', vol: 0.1, delay: 0.04 }); noise({ dur: 0.6, vol: 0.22, freq: 260, q: 0.7, type: 'lowpass', sweepTo: 90 }); },
    crab(){ osc({ freq: 520, to: 760, dur: 0.07, type: 'square', vol: 0.07 }); osc({ freq: 760, to: 520, dur: 0.07, type: 'square', vol: 0.07, delay: 0.09 }); },
    snap(){
      /* 아빠 손가락 "딱!" — 짧고 쨍한 핑거스냅 클릭 */
      noise({ dur: 0.03, vol: 0.5, freq: 3800, q: 0.6, type: 'highpass' });
      osc({ freq: 1900, to: 520, dur: 0.05, type: 'sine', vol: 0.3 });
      osc({ freq: 95, to: 55, dur: 0.12, type: 'sine', vol: 0.28, delay: 0.005 });
      noise({ dur: 0.18, vol: 0.25, freq: 1600, q: 0.4, type: 'bandpass', sweepTo: 5200, delay: 0.01 });
    },
    purify(){ [1047, 1319, 1568, 2093, 2637, 3136].forEach((f, i) => osc({ freq: f, dur: 0.32, type: 'sine', vol: 0.14, delay: 0.05 + i * 0.055 })); [523, 659, 784].forEach(f => osc({ freq: f, dur: 0.7, type: 'triangle', vol: 0.11, delay: 0.05 })); },
    over(){ [440, 392, 330, 262, 196].forEach((f, i) => osc({ freq: f, dur: 0.32, type: 'triangle', vol: 0.2, delay: i * 0.16 })); },
    clear(){ [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => osc({ freq: f, dur: 0.3, type: 'triangle', vol: 0.18, delay: i * 0.1 })); noise({ dur: 0.5, vol: 0.12, freq: 4000, q: 0.4, type: 'highpass', delay: 0.1 }); }
  };

  return { unlock, toggle, setMuted, get muted(){ return muted; }, fx };
})();

/* ============================ 2. 게임 데이터 ============================ */
const UNIT_DEF = {
  sword: { cost: 50, hp: 95, dmg: 20, cd: 0.62, label: '칼 스틱맨', max: 5, slots: [506, 468, 430, 392, 354] },
  laser: { cost: 80, hp: 62, dmg: 15, cd: 0.82, label: '레이저 스틱맨', max: 5, slots: [312, 276, 240, 204, 168] },
  rocket: { cost: 55, dmg: 70, radius: 126, label: '로켓', max: 0 },
  whale: { cost: 150, hp: 200, dmg: 14, cd: 2.5, label: '고래 물대포', max: 2, slots: [{ x: 292, y: 344 }, { x: 196, y: 232 }] }
};
const CRAB_SLOTS = [570, 612];
const KIND_BTN = { sword: 'btnSword', laser: 'btnLaser', rocket: 'btnRocket', whale: 'btnWhale' };

const ENEMY_DEF = {
  jelly:  { hp: 34,  speed: [58, 76],   score: 10,  gold: 4,   gauge: 7,   dmgUnit: 6,  atkUnit: 0.9,  dmgBase: 5,  atkBase: 0.85, reach: 54,  baseStop: 34 },
  bee:    { hp: 24,  speed: [116, 150], score: 15,  gold: 5,   gauge: 10,  dmgBase: 6,  atkBase: 0.7,  baseStop: 26 },
  pacman: { hp: 720, speed: [27, 29],   score: 180, gold: 40,  gauge: 35,  dmgUnit: 20, atkUnit: 1.05, dmgBase: 16, atkBase: 1.0,  reach: 112, baseStop: 84 },
  boss:   { hp: 2400, speed: [17, 18],  score: 600, gold: 150, gauge: 100, dmgUnit: 38, atkUnit: 1.35, dmgBase: 26, atkBase: 1.2,  reach: 142, baseStop: 120 }
};
const JELLY_COLORS = ['#ff9ccf', '#b79bff', '#7fe0d0', '#b6e86b', '#ffe066', '#ffb07c'];

/* ============================ 3. 상태 ============================ */
const state = {
  state: 'title', wave: 1, waveClock: 0, wavePhase: 'idle', intermission: 0,
  gold: 180, goldTimer: 0, score: 0, gauge: 0, gaugeWasFull: false,
  time: 0, crabTimer: 15, speed: 1, endless: false,
  best: Number(store.get(KEY_BEST, 0)) || 0
};
const base = { hp: 100, maxHp: 100, hitFlash: 0 };
let queue = [];
let enemies = [], units = [], projectiles = [], waves = [], particles = [], popups = [];
let nextId = 1;
let snapFx = { active: false, t: 0, snapped: false };
const fxState = { flash: 0, shake: 0, snapText: 0, ring: [] };
const view = { scale: 1, ox: 0, oy: 0, w: 0, h: 0, dpr: 1 };

/* DOM */
const app = $('app');
const canvas = $('game');
const ctx = canvas.getContext('2d');

/* ============================ 4. 배경 프리렌더 ============================ */
let paperBg = null, deskPattern = null;

function rr(c, x, y, w, h, r){
  r = Math.min(r, w / 2, h / 2);
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function heartPath(c, x, y, s){
  c.moveTo(x, y + s * 0.92);
  c.bezierCurveTo(x - s * 1.35, y + s * 0.05, x - s * 0.92, y - s * 0.98, x, y - s * 0.3);
  c.bezierCurveTo(x + s * 0.92, y - s * 0.98, x + s * 1.35, y + s * 0.05, x, y + s * 0.92);
  c.closePath();
}
function drawCloud(g, x, y, s){
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = '#ffffff';
  const blobs = [[-72, 8, 30], [-38, -12, 38], [6, -24, 46], [50, -8, 36], [82, 12, 26], [10, 16, 44]];
  g.beginPath();
  for (const b of blobs){ g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); }
  g.fill();
  g.strokeStyle = 'rgba(120, 165, 200, .6)'; g.lineWidth = 4; g.lineJoin = 'round';
  g.beginPath();
  g.arc(-72, 8, 30, Math.PI * 0.95, Math.PI * 1.75);
  g.stroke();
  g.beginPath(); g.arc(-38, -12, 38, Math.PI * 1.05, Math.PI * 1.8); g.stroke();
  g.beginPath(); g.arc(6, -24, 46, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
  g.beginPath(); g.arc(50, -8, 36, Math.PI * 1.2, Math.PI * 1.95); g.stroke();
  g.beginPath(); g.arc(82, 12, 26, Math.PI * 1.35, Math.PI * 2.1); g.stroke();
  g.restore();
}
function drawFlower(g, x, y, r, color){
  g.save(); g.translate(x, y);
  g.fillStyle = color;
  for (let i = 0; i < 5; i++){
    const a = i * TAU / 5;
    g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, r * 0.78, 0, TAU); g.fill();
  }
  g.fillStyle = '#ffcf3a'; g.beginPath(); g.arc(0, 0, r * 0.62, 0, TAU); g.fill();
  g.restore();
}
function drawBushRow(g, centerX, s){
  g.save();
  g.fillStyle = '#4fa53d';
  g.strokeStyle = 'rgba(35,90,30,.55)'; g.lineWidth = 4; g.lineJoin = 'round';
  const blobs = [[-120, 12, 52], [-70, -8, 58], [-10, 4, 64], [48, -4, 56], [104, 14, 46]];
  g.beginPath();
  for (const b of blobs){ g.moveTo(centerX + (b[0] + b[2]) * s, 720 + (b[1] * 0.1) * s); g.ellipse(centerX + b[0] * s, 690 + b[1] * s * 0.4, b[2] * s, b[2] * s * 0.72, 0, 0, TAU); }
  g.fill();
  for (const b of blobs){ g.beginPath(); g.ellipse(centerX + b[0] * s, 690 + b[1] * s * 0.4, b[2] * s, b[2] * s * 0.72, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); }
  g.restore();
}

function buildBackground(){
  /* 책상 나무 타일 (레터박스 영역) */
  const tile = document.createElement('canvas'); tile.width = 220; tile.height = 220;
  const tc = tile.getContext('2d');
  const rngT = mulberry32(11);
  for (let p = 0; p < 5; p++){
    const y = p * 44;
    tc.fillStyle = p % 2 ? '#b9834f' : '#c48f5a';
    tc.fillRect(0, y, 220, 44);
    tc.strokeStyle = 'rgba(90, 55, 25, .5)'; tc.lineWidth = 2;
    tc.beginPath(); tc.moveTo(0, y + 0.5); tc.lineTo(220, y + 0.5); tc.stroke();
    for (let k = 0; k < 14; k++){
      const gy = y + 6 + rngT() * 32, gx = rngT() * 220, gl = 20 + rngT() * 60;
      tc.strokeStyle = `rgba(${rngT() < .5 ? '120,80,40' : '225,180,130'},${(0.12 + rngT() * 0.12).toFixed(2)})`;
      tc.lineWidth = 1 + rngT() * 1.5;
      tc.beginPath(); tc.moveTo(gx, gy); tc.quadraticCurveTo(gx + gl / 2, gy + rngT() * 4 - 2, gx + gl, gy + rngT() * 3 - 1.5); tc.stroke();
    }
  }
  try { deskPattern = ctx.createPattern(tile, 'repeat'); } catch (e) { deskPattern = null; }

  /* 스케치북 종이 배경 */
  const S = 1.5;
  const pc = document.createElement('canvas'); pc.width = W * S; pc.height = H * S;
  const g = pc.getContext('2d'); g.scale(S, S);
  const rng = mulberry32(20270102);

  g.save();
  g.shadowColor = 'rgba(40, 20, 0, .45)'; g.shadowBlur = 22; g.shadowOffsetY = 8;
  g.fillStyle = '#fffdf3';
  g.beginPath(); rr(g, 6, 5, W - 12, H - 10, 22); g.fill();
  g.restore();

  g.save();
  g.beginPath(); rr(g, 6, 5, W - 12, H - 10, 22); g.clip();

  /* 하늘 */
  let gr = g.createLinearGradient(0, 0, 0, 480);
  gr.addColorStop(0, '#a6dcfa'); gr.addColorStop(0.65, '#cdeefc'); gr.addColorStop(1, '#eefaff');
  g.fillStyle = gr; g.fillRect(0, 0, W, 500);
  for (let i = 0; i < 420; i++){
    const x = rng() * W, y = rng() * 470, l = 26 + rng() * 70, a = -0.5 + rng() * 0.25;
    g.strokeStyle = `rgba(${(80 + rng() * 60) | 0},${(150 + rng() * 50) | 0},220,${(0.035 + rng() * 0.045).toFixed(3)})`;
    g.lineWidth = 2 + rng() * 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  drawCloud(g, 170, 100, 1.05); drawCloud(g, 560, 72, 0.8); drawCloud(g, 980, 112, 1.15); drawCloud(g, 1190, 232, 0.66); drawCloud(g, 420, 220, 0.56);

  /* 바다 (지평선) */
  gr = g.createLinearGradient(0, 432, 0, 512);
  gr.addColorStop(0, '#9bdcf6'); gr.addColorStop(1, '#5cb5e6');
  g.fillStyle = gr; g.fillRect(0, 432, W, 86);
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3.4; g.lineCap = 'round';
  for (let i = 0; i < 26; i++){
    const x = 20 + rng() * (W - 60), y = 442 + rng() * 62, wl = 16 + rng() * 30;
    g.beginPath(); g.moveTo(x - wl / 2, y); g.quadraticCurveTo(x - wl / 4, y - 7, x, y); g.quadraticCurveTo(x + wl / 4, y + 7, x + wl / 2, y); g.stroke();
  }
  for (let i = 0; i < 90; i++){
    const x = rng() * W, y = 436 + rng() * 66, l = 14 + rng() * 30;
    g.strokeStyle = `rgba(30,120,190,${(0.05 + rng() * 0.06).toFixed(3)})`; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + 1); g.stroke();
  }

  /* 잔디 언덕 */
  g.beginPath();
  g.moveTo(0, 512);
  g.bezierCurveTo(180, 492, 360, 516, 560, 504);
  g.bezierCurveTo(800, 490, 1010, 514, 1280, 496);
  g.lineTo(1280, 720); g.lineTo(0, 720); g.closePath();
  gr = g.createLinearGradient(0, 498, 0, 720);
  gr.addColorStop(0, '#b7e57e'); gr.addColorStop(0.5, '#8fd45c'); gr.addColorStop(1, '#69bd49');
  g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(70,130,50,.5)'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(0, 512); g.bezierCurveTo(180, 492, 360, 516, 560, 504); g.bezierCurveTo(800, 490, 1010, 514, 1280, 496); g.stroke();

  g.save(); g.beginPath(); g.moveTo(0, 508); g.lineTo(1280, 496); g.lineTo(1280, 720); g.lineTo(0, 720); g.closePath(); g.clip();
  for (let i = 0; i < 380; i++){
    const x = rng() * W, y = 512 + rng() * 200, l = 14 + rng() * 34, a = -0.9 + rng() * 0.3;
    g.strokeStyle = `rgba(${rng() < .5 ? '60,130,45' : '220,250,160'},${(0.06 + rng() * 0.08).toFixed(3)})`;
    g.lineWidth = 2 + rng() * 2.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  gr = g.createRadialGradient(640, 566, 60, 640, 566, 560);
  gr.addColorStop(0, 'rgba(232,250,180,.62)'); gr.addColorStop(1, 'rgba(232,250,180,0)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(640, 566, 600, 62, 0, 0, TAU); g.fill();
  g.restore();

  drawBushRow(g, 530, 0.9); drawBushRow(g, 1085, 0.8);

  for (let i = 0; i < 46; i++){
    const x = rng() * W, y = 602 + rng() * 104;
    g.strokeStyle = 'rgba(52,120,40,.5)'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - 6, y - 10, x - 9, y - 16); g.moveTo(x, y); g.quadraticCurveTo(x + 1, y - 12, x + 2, y - 19); g.moveTo(x, y); g.quadraticCurveTo(x + 7, y - 9, x + 11, y - 14); g.stroke();
  }
  const fcols = ['#ff8fb5', '#ffe066', '#ffffff', '#c6a8ff', '#ffb07c'];
  for (let i = 0; i < 30; i++){
    drawFlower(g, 30 + rng() * (W - 60), 604 + rng() * 98, 5 + rng() * 3, fcols[i % fcols.length]);
  }

  for (let i = 0; i < 2600; i++){
    g.fillStyle = `rgba(120, 95, 60, ${(0.02 + rng() * 0.04).toFixed(3)})`;
    g.fillRect(rng() * W, rng() * H, 1.6, 1.6);
  }
  gr = g.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 780);
  gr.addColorStop(0, 'rgba(120,80,20,0)'); gr.addColorStop(1, 'rgba(110,70,20,.16)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.restore();

  g.strokeStyle = 'rgba(120, 90, 50, .5)'; g.lineWidth = 3;
  g.beginPath(); rr(g, 6, 5, W - 12, H - 10, 22); g.stroke();

  const tape = (x, y, r) => {
    g.save(); g.translate(x, y); g.rotate(r);
    g.fillStyle = 'rgba(255, 228, 115, .82)'; g.strokeStyle = 'rgba(180, 148, 40, .55)'; g.lineWidth = 2;
    g.beginPath(); g.rect(-52, -15, 104, 30); g.fill(); g.stroke();
    g.restore();
  };
  tape(64, 34, -0.62); tape(W - 64, 34, 0.62); tape(64, H - 34, 0.62); tape(W - 64, H - 34, -0.62);

  paperBg = pc;
  buildDefs();
}

/* 4점 별 등 모양 헬퍼 */
function starPath(c, x, y, r1, r2, n){
  c.beginPath();
  for (let i = 0; i < n * 2; i++){
    const a = (i * Math.PI) / n - Math.PI / 2;
    const r = i % 2 ? r2 : r1;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath();
}
let defsStars = [];
function buildDefs(){
  defsStars = [];
  for (let i = 0; i < 8; i++) defsStars.push({ a: i * TAU / 8 + rand(-0.2, 0.2), r: 150 + rand(-16, 16), s: 18 + rand(0, 14), tw: rand(TAU) });
}

/* ============================ 5. 그리기 헬퍼 ============================ */
function shape(c, pathFn, fill, stroke, lw, white){
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  c.beginPath(); pathFn(c);
  if (white > 0 && stroke){
    c.strokeStyle = '#ffffff'; c.lineWidth = lw + white * 2; c.stroke();
    c.beginPath(); pathFn(c);
  }
  if (fill){ c.fillStyle = fill; c.fill(); }
  if (stroke){
    if (!(white > 0)) c.beginPath();
    pathFn(c);
    c.strokeStyle = stroke; c.lineWidth = lw; c.stroke();
  }
  c.restore();
}
function outlineStroke(c, pathFn, color, lw, white){
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  if (white > 0){ c.beginPath(); pathFn(c); c.strokeStyle = '#ffffff'; c.lineWidth = lw + white * 2; c.stroke(); }
  c.beginPath(); pathFn(c); c.strokeStyle = color; c.lineWidth = lw; c.stroke();
  c.restore();
}
function groundShadow(c, x, y, rx, ry, a){
  c.save(); c.fillStyle = `rgba(70,45,20,${a == null ? 0.18 : a})`;
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); c.restore();
}

/* ============================ 6. 캐릭터: 아군 ============================ */
function drawStickman(c, u){
  const t = u.t;
  const moving = Math.abs(u.slotX - u.x) > 2;
  const walkP = t * 13;
  const bob = moving ? Math.abs(Math.sin(walkP)) * 3 : Math.sin(t * 2.3 + u.seed) * 1.3;
  const lunge = u.atkAnim > 0 ? Math.sin(u.atkAnim * Math.PI) * 12 : 0;
  c.save();
  c.translate(lunge, 0);
  const hipY = -42 - bob * 0.2, shoulderY = -70 - bob * 0.3, headY = -92 - bob * 0.3;
  const sw = moving ? Math.sin(walkP) * 11 : 2.5;

  /* 다리 */
  outlineStroke(c, g => { g.moveTo(-3, hipY); g.lineTo(-13 - sw, -2 - (moving ? Math.max(0, Math.sin(walkP)) * 5 : 0)); }, '#33292a', 5, 4);
  outlineStroke(c, g => { g.moveTo(3, hipY); g.lineTo(13 + sw, -2 - (moving ? Math.max(0, -Math.sin(walkP)) * 5 : 0)); }, '#33292a', 5, 4);
  /* 몸통 */
  outlineStroke(c, g => { g.moveTo(0, hipY); g.lineTo(0, shoulderY + 4); }, '#33292a', 5, 4);

  /* 구명조끼 */
  shape(c, g => rr(g, -16, shoulderY - 8, 32, 40, 10), '#ff8a1f', '#3d3129', 3, 5);
  c.save();
  c.strokeStyle = '#fff3d6'; c.lineWidth = 3.2; c.lineCap = 'butt';
  c.beginPath(); c.moveTo(-14, shoulderY + 2); c.lineTo(14, shoulderY + 2); c.moveTo(-14, shoulderY + 14); c.lineTo(14, shoulderY + 14); c.stroke();
  c.strokeStyle = '#3d3129'; c.lineWidth = 1.8;
  c.beginPath(); c.moveTo(0, shoulderY - 7); c.lineTo(0, shoulderY + 31); c.stroke();
  c.restore();

  /* 머리 */
  shape(c, g => g.arc(0, headY, 15, 0, TAU), '#fffaf0', '#3d3129', 3.2, 5);
  /* 얼굴 */
  c.fillStyle = '#3d3129';
  c.beginPath(); c.arc(-5, headY - 2, 2.3, 0, TAU); c.arc(6, headY - 2, 2.3, 0, TAU); c.fill();
  c.strokeStyle = '#3d3129'; c.lineWidth = 2.4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-10, headY - 8); c.lineTo(-2, headY - 5); c.moveTo(11, headY - 8); c.lineTo(3, headY - 5); c.stroke();
  if (u.atkAnim > 0.3){
    c.fillStyle = '#7a2a3a'; c.beginPath(); c.arc(0.5, headY + 7, 4.2, 0, TAU); c.fill();
  } else {
    c.beginPath(); c.arc(0.5, headY + 3.5, 5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  }
  c.fillStyle = 'rgba(255,120,130,.35)';
  c.beginPath(); c.ellipse(-11, headY + 3, 3.6, 2.4, 0, 0, TAU); c.ellipse(11.5, headY + 3, 3.6, 2.4, 0, 0, TAU); c.fill();

  if (u.kind === 'sword'){
    const sh = { x: 6, y: shoulderY };
    const atk = u.atkAnim;
    const p = atk > 0 ? 1 - atk : 0;
    let swordAng = -0.5;
    let handX = sh.x + 22, handY = sh.y - 8;
    if (atk > 0){
      const k = easeOut(clamp(p * 1.5, 0, 1));
      swordAng = lerp(-1.3, 0.95, k);
      handX = sh.x + 22 + Math.sin(k * Math.PI) * 9;
      handY = sh.y - 8 + Math.sin(k * Math.PI) * 5;
    }
    outlineStroke(c, g => { g.moveTo(sh.x, sh.y); g.lineTo(handX, handY); }, '#33292a', 4.6, 4);
    c.save();
    c.translate(handX, handY); c.rotate(swordAng);
    shape(c, g => rr(g, -5.5, -62, 11, 56, 4), '#e6eef7', '#3d3129', 3, 5);
    c.strokeStyle = '#b8c9dc'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -57); c.lineTo(0, -10); c.stroke();
    shape(c, g => rr(g, -11, -10, 22, 7, 3), '#e0a555', '#3d3129', 2.6, 4);
    shape(c, g => rr(g, -3.5, -4, 7, 15, 3), '#9a6431', '#3d3129', 2.4, 4);
    c.restore();
    shape(c, g => g.arc(handX, handY, 6.5, 0, TAU), '#fffaf0', '#3d3129', 2.6, 4);
    if (atk > 0.42){
      const a = (atk - 0.42) / 0.58;
      c.save(); c.globalAlpha = a;
      c.strokeStyle = '#ffffff'; c.lineWidth = 10; c.lineCap = 'round';
      c.beginPath(); c.arc(handX, handY, 58, -1.3, 0.8); c.stroke();
      c.strokeStyle = '#7fd0ff'; c.lineWidth = 4;
      c.beginPath(); c.arc(handX, handY, 58, -1.18, 0.66); c.stroke();
      c.restore();
    }
  } else if (u.kind === 'laser'){
    const sh = { x: 6, y: shoulderY };
    const recoil = u.muzzle > 0 ? u.muzzle * 4 : 0;
    const handX = sh.x + 22 - recoil, handY = sh.y - 6;
    outlineStroke(c, g => { g.moveTo(sh.x, sh.y); g.lineTo(handX, handY); }, '#33292a', 4.6, 4);
    c.save();
    c.translate(handX, handY);
    shape(c, g => rr(g, -4, -9, 30, 12, 5), '#8f99a8', '#33292a', 3, 5);
    shape(c, g => rr(g, 22, -6, 12, 7, 3), '#ffb43d', '#33292a', 2.6, 4);
    shape(c, g => { g.moveTo(-1, 2); g.lineTo(11, 2); g.lineTo(7, 17); g.lineTo(-4, 14); g.closePath(); }, '#6f7a8a', '#33292a', 2.6, 4);
    c.strokeStyle = '#dff4ff'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(2, -5); c.lineTo(18, -5); c.stroke();
    c.restore();
    shape(c, g => g.arc(handX, handY, 6.5, 0, TAU), '#fffaf0', '#3d3129', 2.6, 4);
    if (u.muzzle > 0.35){
      c.save(); c.globalAlpha = clamp((u.muzzle - 0.35) / 0.5, 0, 1);
      c.translate(handX + 38, handY - 2);
      starPath(c, 0, 0, 16, 6.5, 5); c.fillStyle = '#ffe066'; c.fill();
      starPath(c, 0, 0, 8.5, 3.6, 5); c.fillStyle = '#ffffff'; c.fill();
      c.restore();
    }
  }
  c.restore();
}

function drawCrab(c, u){
  const t = u.t;
  const moving = Math.abs(u.slotX - u.x) > 2;
  const bob = Math.abs(Math.sin(t * (moving ? 11 : 3) + u.seed)) * (moving ? 3 : 1.5);
  const lunge = u.atkAnim > 0 ? Math.sin(u.atkAnim * Math.PI) * 8 : 0;
  c.save();
  c.translate(lunge, -bob);
  /* 다리 */
  c.save(); c.strokeStyle = '#e05a2b'; c.lineWidth = 4.6; c.lineCap = 'round';
  for (let s = -1; s <= 1; s += 2){
    for (let i = 0; i < 3; i++){
      const bx = s * 20, by = -20 + i * 5;
      c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + s * 17, by + 11 + Math.sin(t * 22 + i * 2 + s) * (moving ? 4 : 1)); c.stroke();
    }
  }
  c.restore();
  /* 집게 팔 */
  const snap = u.atkAnim > 0 ? Math.sin(u.atkAnim * Math.PI) : 0;
  for (let s = -1; s <= 1; s += 2){
    const ax = s * 24, ay = -42;
    const hx = s * (40 - snap * 8), hy = -68 - snap * 4;
    outlineStroke(c, g => { g.moveTo(ax, ay); g.lineTo(hx, hy); }, '#ff7a45', 5, 4);
    const open = 0.75 + snap * 0.55;
    c.save(); c.translate(hx + s * 4, hy); c.rotate(s > 0 ? -0.75 : Math.PI + 0.75);
    shape(c, g => { g.moveTo(0, 0); g.arc(0, 0, 17, -open, open); g.closePath(); }, '#ff6a3d', '#7a2c14', 2.8, 4);
    c.restore();
  }
  /* 몸통 */
  shape(c, g => g.ellipse(0, -28, 32, 22, 0, 0, TAU), '#ff7a45', '#7a2c14', 3.2, 6);
  c.save(); c.beginPath(); c.ellipse(0, -28, 30, 20, 0, 0, TAU); c.clip();
  c.fillStyle = 'rgba(255,210,160,.55)'; c.beginPath(); c.ellipse(0, -18, 22, 11, 0, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(160,60,20,.4)'; c.lineWidth = 2.4; c.lineCap = 'round';
  for (let i = 0; i < 5; i++){ c.beginPath(); c.moveTo(-24 + i * 11, -38 + (i % 2) * 5); c.lineTo(-16 + i * 11, -36 + (i % 2) * 5); c.stroke(); }
  c.restore();
  /* 눈 (꼬치 위) */
  for (let s = -1; s <= 1; s += 2){
    outlineStroke(c, g => { g.moveTo(s * 11, -46); g.lineTo(s * 12, -60); }, '#e05a2b', 4, 4);
    shape(c, g => g.arc(s * 12, -65, 8, 0, TAU), '#ffffff', '#7a2c14', 2.6, 4);
    c.fillStyle = '#2b1a12'; c.beginPath(); c.arc(s * 12 + 2, -65, 3.4, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 12 + 3, -66.4, 1.3, 0, TAU); c.fill();
  }
  /* 입 */
  c.strokeStyle = '#7a2c14'; c.lineWidth = 2.6; c.lineCap = 'round';
  c.beginPath(); c.arc(0, -24, 5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  c.restore();
}

function drawWhale(c, x, y, t, seed, firing){
  const bob = Math.sin(t * 1.7 + seed) * 6;
  const facing = 1;
  c.save();
  c.translate(x, y + bob);
  c.rotate(Math.sin(t * 0.9 + seed) * 0.03);
  /* 꼬리 */
  shape(c, g => { g.moveTo(-96, 8); g.quadraticCurveTo(-150, 2, -172, -44); g.quadraticCurveTo(-140, -24, -128, -32); g.quadraticCurveTo(-120, -8, -94, -14); g.closePath(); }, '#6f96bd', '#33475c', 3.2, 6);
  /* 몸통 */
  const body = g => { g.ellipse(0, 0, 118, 62, -0.04, 0, TAU); };
  shape(c, body, '#6f96bd', '#33475c', 3.2, 6);
  c.save(); c.beginPath(); body(c); c.clip();
  c.fillStyle = '#dcebf6'; c.beginPath(); c.ellipse(8, 42, 104, 38, 0, 0, TAU); c.fill();
  c.strokeStyle = '#9db4c9'; c.lineWidth = 2.4; c.lineCap = 'round';
  for (let i = 0; i < 4; i++){ c.beginPath(); c.moveTo(-40 + i * 22, 34 + i * 3); c.quadraticCurveTo(-6 + i * 22, 46 + i * 3, 40 + i * 20, 34 + i * 2); c.stroke(); }
  c.strokeStyle = 'rgba(46,76,108,.22)'; c.lineWidth = 2;
  for (let i = 0; i < 22; i++){ const hx = -100 + ((i * 37) % 190), hy = -46 + ((i * 53) % 60); c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + 16, hy + 10); c.stroke(); }
  c.fillStyle = 'rgba(40,70,100,.14)'; c.beginPath(); c.ellipse(-10, -34, 90, 22, 0, 0, TAU); c.fill();
  c.restore();
  /* 눈 */
  shape(c, g => g.arc(64, -12, 9, 0, TAU), '#ffffff', '#33475c', 2.6, 0);
  c.fillStyle = '#25313d'; c.beginPath(); c.arc(67, -11, 4.6, 0, TAU); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(68.5, -13, 1.7, 0, TAU); c.fill();
  /* 웃는 입 */
  c.strokeStyle = '#33475c'; c.lineWidth = 3; c.lineCap = 'round';
  c.beginPath(); c.moveTo(72, 12); c.quadraticCurveTo(94, 22, 112, 8); c.stroke();
  /* 볼터치 */
  c.fillStyle = 'rgba(255,140,170,.55)'; c.beginPath(); c.ellipse(50, 8, 11, 7, 0, 0, TAU); c.fill();
  /* 가슴지느러미 */
  shape(c, g => { g.moveTo(8, 26); g.quadraticCurveTo(-8, 62, 30, 64); g.quadraticCurveTo(46, 48, 34, 26); g.closePath(); }, '#7ea5cb', '#33475c', 3, 6);
  /* 등지느러미 */
  shape(c, g => { g.moveTo(-26, -56); g.quadraticCurveTo(-10, -86, 12, -60); g.closePath(); }, '#6f96bd', '#33475c', 3, 6);
  /* 분수 */
  const sp = firing ? 1.15 : (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.1 + seed)));
  c.save();
  c.strokeStyle = '#8fd6ff'; c.lineWidth = 4; c.lineCap = 'round';
  for (let i = -1; i <= 1; i++){
    c.beginPath();
    c.moveTo(6 + i * 6, -62);
    c.quadraticCurveTo(6 + i * 34 * sp, -110 - 22 * sp, 6 + i * 62 * sp, -84 - 12 * sp);
    c.stroke();
  }
  c.fillStyle = '#bfe9ff';
  for (let i = 0; i < 6; i++){ const a = t * 2.4 + i * 1.3; c.beginPath(); c.arc(6 + Math.sin(a) * (40 * sp + 6), -82 - (i % 3) * 13 - Math.abs(Math.cos(a)) * 10, 4.2, 0, TAU); c.fill(); }
  c.restore();
  c.restore();
}

/* ============================ 7. 캐릭터: 적 ============================ */
function drawJelly(c, e){
  const t = e.t;
  const squash = 1 + Math.sin(t * 6 + e.seed) * 0.07;
  const bounce = Math.abs(Math.sin(t * 5 + e.seed)) * (e.moving ? 7 : 3);
  const atk = e.attackAnim > 0 ? Math.sin(e.attackAnim * Math.PI) : 0;
  const col = e.col || (e.col = JELLY_COLORS[(e.id + 3) % JELLY_COLORS.length]);
  c.save();
  c.translate(-atk * 16, -bounce);
  c.scale(1 / squash, squash);
  shape(c, g => {
    g.moveTo(-26, 0);
    g.quadraticCurveTo(-31, -6, -22, -8);
    g.quadraticCurveTo(-14, 2, -6, -8);
    g.quadraticCurveTo(2, 2, 10, -8);
    g.quadraticCurveTo(18, 2, 26, -8);
    g.quadraticCurveTo(31, -6, 26, 0);
    g.bezierCurveTo(35, -34, 19, -56, 0, -56);
    g.bezierCurveTo(-19, -56, -35, -34, -26, 0);
    g.closePath();
  }, col, '#4a3140', 3.2, 6);
  c.fillStyle = 'rgba(255,255,255,.55)';
  c.beginPath(); c.ellipse(-12, -40, 6.5, 10, 0.5, 0, TAU); c.fill();
  c.fillStyle = '#3a2a33';
  c.beginPath(); c.arc(-8, -30, 3.4, 0, TAU); c.arc(9, -30, 3.4, 0, TAU); c.fill();
  c.fillStyle = '#fff';
  c.beginPath(); c.arc(-7, -31.2, 1.3, 0, TAU); c.arc(10, -31.2, 1.3, 0, TAU); c.fill();
  if (e.attackAnim > 0){
    c.fillStyle = '#7a2a3a'; c.beginPath(); c.ellipse(1, -18, 5, 4 + atk * 3, 0, 0, TAU); c.fill();
  } else {
    c.strokeStyle = '#3a2a33'; c.lineWidth = 2.6; c.lineCap = 'round';
    c.beginPath(); c.arc(0, -22, 5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  }
  c.fillStyle = 'rgba(255,90,130,.35)';
  c.beginPath(); c.ellipse(-16, -22, 5, 3.4, 0, 0, TAU); c.ellipse(17, -22, 5, 3.4, 0, 0, TAU); c.fill();
  c.restore();
}

function drawBee(c, e){
  const t = e.t;
  const flap = Math.sin(t * 46);
  const atk = e.attackAnim > 0 ? Math.sin(e.attackAnim * Math.PI) : 0;
  c.save();
  c.translate(atk * 10, 0);
  /* 날개 */
  c.save();
  c.fillStyle = 'rgba(225, 245, 255, .85)'; c.strokeStyle = '#6aa9d6'; c.lineWidth = 2.4;
  c.save(); c.translate(-4, -14); c.rotate(-0.5 + flap * 0.35); c.beginPath(); c.ellipse(0, -14, 11, 17, 0, 0, TAU); c.fill(); c.stroke(); c.restore();
  c.save(); c.translate(6, -14); c.rotate(0.35 - flap * 0.35); c.beginPath(); c.ellipse(0, -14, 11, 17, 0, 0, TAU); c.fill(); c.stroke(); c.restore();
  c.restore();
  /* 침 (얼굴 앞쪽) */
  shape(c, g => { g.moveTo(18, 6); g.lineTo(34, 11); g.lineTo(19, 15); g.closePath(); }, '#cfd8e0', '#4a3a12', 2.4, 4);
  /* 몸통 */
  shape(c, g => g.ellipse(0, 0, 22, 19, 0, 0, TAU), '#ffd23e', '#4a3a12', 3, 6);
  c.save(); c.beginPath(); c.ellipse(0, 0, 21, 18, 0, 0, TAU); c.clip();
  c.fillStyle = '#3d3320';
  c.fillRect(-11, -20, 8, 40); c.fillRect(3, -20, 8, 40);
  c.restore();
  /* 얼굴 */
  c.fillStyle = '#fff'; c.beginPath(); c.arc(11, -4, 5.4, 0, TAU); c.fill();
  c.fillStyle = '#2b2418'; c.beginPath(); c.arc(12.8, -4, 2.6, 0, TAU); c.fill();
  c.strokeStyle = '#2b2418'; c.lineWidth = 2.8; c.lineCap = 'round';
  c.beginPath(); c.moveTo(4, -11); c.lineTo(16, -7); c.stroke();
  /* 더듬이 */
  c.strokeStyle = '#3d3320'; c.lineWidth = 2.4;
  c.beginPath(); c.moveTo(12, -17); c.quadraticCurveTo(16, -28, 22, -30); c.moveTo(6, -18); c.quadraticCurveTo(8, -28, 12, -32); c.stroke();
  c.restore();
}

function drawPacman(c, e){
  const t = e.t;
  const cy = -84, R = 78;
  const spd = e.moving ? 6.5 : 11;
  const open = 0.2 + 0.42 * (0.5 + 0.5 * Math.sin(t * spd + e.seed));
  const atk = e.attackAnim > 0 ? Math.sin(e.attackAnim * Math.PI) : 0;
  c.save();
  c.translate(atk * 14, 0);
  /* 가시 */
  const gap = open + 0.14;
  const a0 = gap, a1 = TAU - gap;
  const n = 14;
  for (let i = 0; i < n; i++){
    const s = lerp(a0, a1, i / n), en = lerp(a0, a1, (i + 1) / n), mid = (s + en) / 2;
    shape(c, g => {
      g.moveTo(Math.cos(s) * (R - 6), cy + Math.sin(s) * (R - 6));
      g.lineTo(Math.cos(mid) * (R + 20), cy + Math.sin(mid) * (R + 20));
      g.lineTo(Math.cos(en) * (R - 6), cy + Math.sin(en) * (R - 6));
      g.closePath();
    }, '#ffa2c0', '#a84466', 2.6, 4);
  }
  /* 몸통 (입 벌어진 팩맨) */
  const body = g => { g.moveTo(0, cy); g.arc(0, cy, R, open, TAU - open); g.closePath(); };
  shape(c, body, '#fffdf6', '#3d3129', 3.6, 8);
  c.save(); c.beginPath(); body(c); c.clip();
  c.fillStyle = 'rgba(160, 190, 220, .22)'; c.beginPath(); c.ellipse(-14, cy + 54, 60, 30, 0.1, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(120, 140, 165, .3)'; c.lineWidth = 2.4; c.lineCap = 'round';
  for (let i = 0; i < 16; i++){ const hx = -66 + ((i * 41) % 120), hy = cy - 64 + ((i * 37) % 100); c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + 14, hy + 10); c.stroke(); }
  /* 이빨 (윗 턱) */
  c.save(); c.translate(0, cy); c.rotate(-open);
  for (let k = 0; k < 4; k++){
    const x0 = 26 + k * 12.5;
    shape(c, g => { g.moveTo(x0, 0); g.lineTo(x0 + 6, 13); g.lineTo(x0 + 12.5, 0); g.closePath(); }, '#fffdf2', '#3d3129', 2.4, 0);
  }
  c.restore();
  /* 이빨 (아랫 턱) */
  c.save(); c.translate(0, cy); c.rotate(open);
  for (let k = 0; k < 4; k++){
    const x0 = 26 + k * 12.5;
    shape(c, g => { g.moveTo(x0, 0); g.lineTo(x0 + 6, -13); g.lineTo(x0 + 12.5, 0); g.closePath(); }, '#fffdf2', '#3d3129', 2.4, 0);
  }
  c.restore();
  c.restore();
  /* 눈 */
  const ex = Math.cos(-1.0) * 46, ey = cy + Math.sin(-1.0) * 46;
  shape(c, g => g.arc(ex, ey, 15, 0, TAU), '#ffffff', '#3d3129', 3.2, 0);
  c.fillStyle = '#2f2a33'; c.beginPath(); c.arc(ex + 4, ey + 1, 6.4, 0, TAU); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + 6, ey - 2, 2.2, 0, TAU); c.fill();
  /* 화난 눈썹 */
  c.strokeStyle = '#6b4a8a'; c.lineWidth = 8; c.lineCap = 'round';
  c.beginPath(); c.moveTo(ex - 20, ey - 22); c.lineTo(ex + 18, ey - 12); c.stroke();
  c.restore();
}

function drawBossHorn(c, side){
  c.save();
  if (side > 0){ c.translate(34, -196); c.rotate(0.28); } else { c.translate(-66, -194); c.rotate(-0.32); }
  shape(c, g => { g.moveTo(-22, 20); g.quadraticCurveTo(-34, -28, 4, -70); g.quadraticCurveTo(12, -30, 24, 12); g.closePath(); }, '#ffe066', '#6b4a12', 3.4, 7);
  c.strokeStyle = '#b98a1e'; c.lineWidth = 5; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-20, 2); c.quadraticCurveTo(0, -4, 21, 0); c.stroke();
  c.beginPath(); c.moveTo(-17, -18); c.quadraticCurveTo(0, -24, 17, -18); c.stroke();
  c.beginPath(); c.moveTo(-10, -38); c.quadraticCurveTo(0, -42, 10, -38); c.stroke();
  c.restore();
}
function drawBossArm(c, sx, sy, angle, pink, pinkDark){
  c.save();
  c.translate(sx, sy);
  c.rotate(angle);
  shape(c, g => rr(g, -16, -19, 82, 38, 19), pink, pinkDark, 3.4, 7);
  for (let i = -1; i <= 1; i++){
    shape(c, g => { g.moveTo(60, i * 13 - 5); g.quadraticCurveTo(82, i * 14 - 3, 90, i * 14 + 6); g.quadraticCurveTo(74, i * 14 + 8, 60, i * 13 + 6); g.closePath(); }, '#fffdf2', pinkDark, 2.8, 4);
  }
  c.restore();
}
function drawBoss(c, e){
  const t = e.t;
  const roar = e.roarAnim || 0;
  const atk = e.attackAnim || 0;
  const lunge = atk > 0 ? Math.sin(atk * Math.PI) * 20 : 0;
  const scaleAll = 1 + roar * 0.045;
  c.save();
  c.translate(lunge, 0);
  c.scale(scaleAll, scaleAll);
  const pink = '#ff7fae', pinkDark = '#7a2b4a', pinkLight = '#ffc4d9';

  /* 꼬리 */
  shape(c, g => { g.moveTo(-92, -56); g.quadraticCurveTo(-150, -70, -166, -110); g.quadraticCurveTo(-140, -100, -128, -84); g.quadraticCurveTo(-120, -96, -118, -112); g.quadraticCurveTo(-104, -78, -82, -76); g.closePath(); }, pink, pinkDark, 3.4, 7);
  /* 뒤쪽 팔 */
  drawBossArm(c, -100, -128, Math.PI - 0.78 - Math.sin(t * 2.2) * 0.06 - roar * 0.2, pink, pinkDark);
  /* 다리 */
  for (const lx of [-56, 34]){
    shape(c, g => rr(g, lx - 30, -34, 60, 34, 14), '#ef6c9d', pinkDark, 3.4, 7);
    for (let k = 0; k < 3; k++){
      shape(c, g => { const x0 = lx - 20 + k * 17; g.moveTo(x0, -2); g.lineTo(x0 + 6, 12); g.lineTo(x0 + 12, -2); g.closePath(); }, '#fffdf2', pinkDark, 2.6, 0);
    }
  }
  /* 몸통 (털 가시 포함) */
  const bodyPath = g => {
    const cy = -118, rx = 108, ry = 106;
    const from = Math.PI * 150 / 180, to = Math.PI * 30 / 180;
    const N = 34;
    g.moveTo(-88, -10);
    g.quadraticCurveTo(-112, -54, Math.cos(from) * rx, cy + Math.sin(from) * ry);
    for (let i = 1; i <= N; i++){
      const a = lerp(from, to, i / N);
      const spike = (i % 2 === 1) ? 1.15 : 1.0;
      g.lineTo(Math.cos(a) * rx * spike, cy + Math.sin(a) * ry * spike);
    }
    g.quadraticCurveTo(112, -54, 88, -10);
    g.quadraticCurveTo(40, 2, 0, 0);
    g.quadraticCurveTo(-40, 2, -88, -10);
    g.closePath();
  };
  shape(c, bodyPath, pink, pinkDark, 3.8, 8);
  c.save(); c.beginPath(); bodyPath(c); c.clip();
  c.strokeStyle = 'rgba(190, 60, 110, .22)'; c.lineWidth = 2.6; c.lineCap = 'round';
  for (let i = 0; i < 34; i++){ const hx = -104 + ((i * 53) % 208), hy = -214 + ((i * 71) % 200); c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + 14, hy + 12); c.stroke(); }
  c.fillStyle = 'rgba(200, 70, 120, .18)'; c.beginPath(); c.ellipse(-30, -190, 90, 40, -0.1, 0, TAU); c.fill();
  c.restore();

  /* 배 */
  shape(c, g => g.ellipse(0, -56, 64, 58, 0, 0, TAU), pinkLight, '#d96a95', 3, 0);
  c.save(); c.strokeStyle = '#b04a76'; c.lineWidth = 2.8; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-7, -52); c.lineTo(7, -40); c.moveTo(7, -52); c.lineTo(-7, -40); c.stroke();
  c.strokeStyle = 'rgba(230,120,160,.5)'; c.lineWidth = 2.2;
  for (let i = 0; i < 6; i++){ c.beginPath(); c.moveTo(-40 + i * 15, -26 + (i % 2) * 8); c.lineTo(-30 + i * 15, -18 + (i % 2) * 8); c.stroke(); }
  c.restore();

  /* 뿔 */
  drawBossHorn(c, -1); drawBossHorn(c, 1);

  /* 눈 */
  const eyes = [{ x: 18, y: -160, r: 24 }, { x: 64, y: -150, r: 19 }];
  for (const ey of eyes){
    shape(c, g => g.arc(ey.x, ey.y, ey.r, 0, TAU), '#ffffff', '#5a2036', 3.4, 0);
    c.fillStyle = '#2f1524';
    const look = Math.sin(t * 1.4) * 2;
    c.beginPath(); c.arc(ey.x + 7 + look, ey.y + 2, ey.r * 0.36, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(ey.x + 9 + look, ey.y - 3, ey.r * 0.13, 0, TAU); c.fill();
  }
  c.strokeStyle = '#4a1630'; c.lineWidth = 10; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-6, -190); c.lineTo(42, -172); c.stroke();
  c.beginPath(); c.moveTo(52, -172); c.lineTo(88, -168); c.stroke();

  /* 입 */
  const mo = 1 + roar * 0.35 + Math.sin(t * 2.2 + 1) * 0.04 + (atk > 0 ? Math.sin(atk * Math.PI) * 0.25 : 0);
  c.save();
  c.translate(30, -92);
  c.scale(1, mo);
  const mouthPath = g => { g.moveTo(-58, -26); g.quadraticCurveTo(-4, -46, 58, -16); g.quadraticCurveTo(58, 12, 20, 30); g.quadraticCurveTo(-26, 40, -52, 18); g.closePath(); };
  shape(c, mouthPath, '#6d1f36', '#5a2036', 3.4, 5);
  c.save(); c.beginPath(); mouthPath(c); c.clip();
  c.fillStyle = '#ff6f8f'; c.beginPath(); c.ellipse(2, 30, 40, 24, 0, 0, TAU); c.fill();
  c.strokeStyle = '#d94a6e'; c.lineWidth = 3; c.beginPath(); c.moveTo(2, 16); c.lineTo(2, 40); c.stroke();
  const upper = [[-44, -28], [-24, -33], [-4, -34], [16, -32], [34, -26], [48, -18]];
  for (const [ux, uy] of upper){
    shape(c, g => { g.moveTo(ux - 9, uy); g.lineTo(ux + 1, uy + 24); g.lineTo(ux + 11, uy + 3); g.closePath(); }, '#fffdf2', '#5a2036', 2.6, 0);
  }
  const lower = [[-40, 22], [-18, 28], [4, 30], [26, 28], [44, 20]];
  for (const [lx2, ly2] of lower){
    shape(c, g => { g.moveTo(lx2 - 9, ly2); g.lineTo(lx2 + 1, ly2 - 22); g.lineTo(lx2 + 10, ly2 - 2); g.closePath(); }, '#fffdf2', '#5a2036', 2.6, 0);
  }
  c.restore();
  c.restore();

  /* 앞팔 */
  drawBossArm(c, 98, -128, 0.72 - Math.sin(t * 2.2) * 0.06 - atk * 0.9, pink, pinkDark);
  c.restore();
}

/* ============================ 8. 기지 · 투사체 · 이펙트 드로잉 ============================ */
function drawBase(c, t){
  const bx = 84, floor = GROUND_Y;
  const hf = base.hitFlash;
  const dmg = 1 - base.hp / base.maxHp;
  const wob = hf > 0 ? Math.sin(hf * 30) * 4 * hf : (dmg > 0.5 ? Math.sin(t * 18) * 0.8 : 0);
  c.save();
  c.translate(bx + wob, floor);
  c.fillStyle = 'rgba(70,45,20,.2)'; c.beginPath(); c.ellipse(0, 2, 86, 14, 0, 0, TAU); c.fill();
  const tower = (dx, h, fw) => {
    shape(c, g => rr(g, dx - fw / 2, -h, fw, h, 6), '#d9a25f', '#6b4a2a', 3.4, 7);
    shape(c, g => { g.moveTo(dx - fw / 2 - 8, -h + 2); g.lineTo(dx, -h - 42); g.lineTo(dx + fw / 2 + 8, -h + 2); g.closePath(); }, '#e2574c', '#6b2a22', 3.4, 7);
    shape(c, g => rr(g, dx - 8, -h + 26, 16, 22, 8), '#7a4a2a', '#6b4a2a', 2.6, 0);
    c.strokeStyle = '#6b4a2a'; c.lineWidth = 3.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(dx, -h - 42); c.lineTo(dx, -h - 72); c.stroke();
    const fwv = Math.sin(t * 5 + dx) * 4;
    c.fillStyle = '#ff7fae'; c.beginPath(); c.moveTo(dx, -h - 72); c.quadraticCurveTo(dx + 14, -h - 70 + fwv, dx + 26, -h - 63 + fwv); c.quadraticCurveTo(dx + 13, -h - 60, dx, -h - 56); c.closePath(); c.fill();
    c.strokeStyle = '#6b2a22'; c.lineWidth = 2.4; c.stroke();
  };
  tower(-54, 104, 44); tower(54, 104, 44);
  shape(c, g => rr(g, -44, -150, 88, 150, 8), '#e7b574', '#6b4a2a', 3.6, 8);
  for (let i = 0; i < 3; i++) shape(c, g => rr(g, -44 + i * 33, -164, 22, 20, 4), '#e7b574', '#6b4a2a', 3.2, 7);
  c.save(); c.strokeStyle = 'rgba(120, 82, 46, .45)'; c.lineWidth = 2.2; c.lineCap = 'round';
  for (let r = 0; r < 6; r++){
    for (let k = 0; k < 3; k++){
      const x = -38 + k * 28 + (r % 2) * 14;
      if (x < 28){ c.beginPath(); c.moveTo(x, -128 + r * 22); c.lineTo(x + 16, -128 + r * 22); c.stroke(); }
    }
  }
  c.restore();
  shape(c, g => { g.moveTo(-20, 0); g.lineTo(-20, -38); g.arc(0, -38, 20, Math.PI, 0); g.lineTo(20, 0); g.closePath(); }, '#8a5a34', '#5a3a1e', 3.2, 0);
  c.strokeStyle = 'rgba(60,35,15,.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -58); c.lineTo(0, 0); c.stroke();
  const hb = 1 + Math.sin(t * 4) * 0.05;
  c.save(); c.translate(0, -96); c.scale(hb, hb);
  shape(c, g => heartPath(g, 0, 0, 24), '#ff6f9c', '#7a2545', 3.2, 6);
  c.fillStyle = '#7a2545'; c.beginPath(); c.arc(-7, -2, 2.6, 0, TAU); c.arc(7, -2, 2.6, 0, TAU); c.fill();
  c.strokeStyle = '#7a2545'; c.lineWidth = 2.4; c.beginPath(); c.arc(0, 4, 5, 0.12 * Math.PI, 0.88 * Math.PI); c.stroke();
  c.restore();
  if (dmg > 0.35){
    c.save(); c.strokeStyle = '#5a3a1e'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(28, -140); c.lineTo(20, -118); c.lineTo(30, -104); c.lineTo(22, -86); c.stroke();
    if (dmg > 0.65){ c.beginPath(); c.moveTo(-36, -70); c.lineTo(-26, -56); c.lineTo(-34, -42); c.lineTo(-24, -30); c.stroke(); }
    c.restore();
  }
  if (hf > 0){ c.save(); c.globalAlpha = hf * 0.5; c.fillStyle = '#ff5a5a'; c.beginPath(); rr(c, -70, -166, 140, 166, 14); c.fill(); c.restore(); }
  c.restore();
}

function drawWave(c, w){
  const x = w.x, G = GROUND_Y;
  c.save();
  const g = c.createLinearGradient(0, G - 176, 0, G + 12);
  g.addColorStop(0, 'rgba(186,236,255,.94)'); g.addColorStop(0.55, 'rgba(110,196,245,.92)'); g.addColorStop(1, 'rgba(64,158,230,.9)');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x - 74, G + 10);
  c.quadraticCurveTo(x - 64, G - 104, x - 12, G - 150);
  c.quadraticCurveTo(x + 34, G - 192, x + 96, G - 150);
  c.quadraticCurveTo(x + 72, G - 124, x + 48, G - 104);
  c.quadraticCurveTo(x + 74, G - 44, x + 52, G + 10);
  c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.96)'; c.lineWidth = 6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x - 70, G - 16); c.quadraticCurveTo(x - 58, G - 102, x - 12, G - 148); c.quadraticCurveTo(x + 30, G - 182, x + 84, G - 154); c.stroke();
  c.strokeStyle = 'rgba(42,130,200,.6)'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(x + 50, G - 100); c.quadraticCurveTo(x + 66, G - 50, x + 46, G + 2); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.95)';
  for (let i = 0; i < 7; i++){
    const a = w.x * 0.02 + i * 1.05;
    c.beginPath(); c.arc(x + 16 + Math.sin(a) * 38, G - 118 - Math.cos(a * 1.3) * 52, 10 + (i % 3) * 4, 0, TAU); c.fill();
  }
  /* 점프하는 물고기 */
  c.save(); c.translate(x - 24, G - 108 + Math.sin(w.x * 0.05) * 12); c.rotate(-0.3);
  shape(c, g2 => { g2.moveTo(-18, 0); g2.lineTo(-34, -12); g2.lineTo(-34, 12); g2.closePath(); }, '#8fd0f5', '#2a6a9a', 2.6, 4);
  shape(c, g2 => g2.ellipse(0, 0, 21, 12, 0, 0, TAU), '#8fd0f5', '#2a6a9a', 2.6, 4);
  c.fillStyle = '#123'; c.beginPath(); c.arc(9, -2, 2.4, 0, TAU); c.fill();
  c.restore();
  c.restore();
}

function drawRocket(c, p){
  const t = p.t;
  const fl = 1 + Math.sin(t * 40) * 0.25;
  c.save();
  c.fillStyle = '#ff9a2e'; c.beginPath(); c.moveTo(-42, -10); c.quadraticCurveTo(-42 - 52 * fl, 0, -42, 10); c.closePath(); c.fill();
  c.fillStyle = '#ffe066'; c.beginPath(); c.moveTo(-42, -5); c.quadraticCurveTo(-42 - 28 * fl, 0, -42, 5); c.closePath(); c.fill();
  c.restore();
  shape(c, g => { g.moveTo(-30, -14); g.lineTo(-52, -30); g.lineTo(-40, -10); g.closePath(); }, '#ff5a4d', '#6b2620', 3, 5);
  shape(c, g => { g.moveTo(-30, 14); g.lineTo(-52, 30); g.lineTo(-40, 10); g.closePath(); }, '#ff5a4d', '#6b2620', 3, 5);
  shape(c, g => rr(g, -42, -16, 72, 32, 14), '#fffdf6', '#3d3129', 3.2, 6);
  shape(c, g => { g.moveTo(24, -16); g.quadraticCurveTo(46, -10, 56, 0); g.quadraticCurveTo(46, 10, 24, 16); g.closePath(); }, '#ff5a4d', '#6b2620', 3.2, 5);
  shape(c, g => g.arc(2, 0, 10, 0, TAU), '#9adcff', '#3d3129', 3, 4);
  c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(-1, -3, 3, 0, TAU); c.fill();
  c.strokeStyle = '#ff5a4d'; c.lineWidth = 5; c.beginPath(); c.moveTo(-32, -15); c.lineTo(-32, 15); c.stroke();
  /* 조종하는 스틱맨 */
  c.save(); c.translate(-6, -16);
  shape(c, g => rr(g, -10, -4, 20, 16, 6), '#ff8a1f', '#3d3129', 2.4, 4);
  shape(c, g => g.arc(0, -16, 10, 0, TAU), '#fffaf0', '#3d3129', 2.8, 4);
  c.fillStyle = '#3d3129'; c.beginPath(); c.arc(-3, -17, 1.8, 0, TAU); c.arc(4, -17, 1.8, 0, TAU); c.fill();
  c.strokeStyle = '#3d3129'; c.lineWidth = 2; c.beginPath(); c.arc(0.5, -13, 3.6, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  c.restore();
}
function drawLaser(c, p){
  const len = 48, d = Math.hypot(p.vx, p.vy) || 1;
  const ux = p.vx / d, uy = p.vy / d;
  c.save();
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(255, 120, 40, .5)'; c.lineWidth = 10;
  c.beginPath(); c.moveTo(p.x - ux * len, p.y - uy * len); c.lineTo(p.x, p.y); c.stroke();
  c.strokeStyle = '#ff5a2a'; c.lineWidth = 5.5;
  c.beginPath(); c.moveTo(p.x - ux * len, p.y - uy * len); c.lineTo(p.x, p.y); c.stroke();
  c.strokeStyle = '#fff3b0'; c.lineWidth = 2.6;
  c.beginPath(); c.moveTo(p.x - ux * len * 0.7, p.y - uy * len * 0.7); c.lineTo(p.x, p.y); c.stroke();
  c.fillStyle = '#fffbe0'; c.beginPath(); c.arc(p.x, p.y, 5.5, 0, TAU); c.fill();
  c.restore();
}

function drawBar(c, cx, cy, w, h, ratio, color){
  c.save();
  c.fillStyle = '#fffdf3'; c.strokeStyle = '#4a3b33'; c.lineWidth = 2.4;
  c.beginPath(); rr(c, cx - w / 2, cy - h / 2, w, h, h / 2); c.fill(); c.stroke();
  if (ratio > 0){
    c.save(); c.beginPath(); rr(c, cx - w / 2 + 2.5, cy - h / 2 + 2.5, Math.max(0, (w - 5) * clamp(ratio, 0, 1)), h - 5, (h - 5) / 2); c.clip();
    c.fillStyle = color; c.fillRect(cx - w / 2, cy - h / 2, w, h);
    c.restore();
  }
  c.restore();
}
function drawUnitHp(c, u){
  if (u.hp >= u.maxHp) return;
  const r = u.hp / u.maxHp;
  const col = r > 0.5 ? '#6fd45a' : (r > 0.25 ? '#ffb62e' : '#ff5a5a');
  if (u.kind === 'whale') drawBar(c, u.x, u.y - 88, 90, 11, r, col);
  else if (u.kind === 'crab') drawBar(c, u.x, u.y - 76, 44, 8, r, col);
  else drawBar(c, u.x, u.y - 114, 46, 9, r, col);
}
function drawEnemyHp(c, e){
  const b = enemyBox(e);
  const r = e.hp / e.maxHp;
  drawBar(c, (b.l + b.r) / 2, b.t - 18, e.kind === 'boss' ? 190 : e.kind === 'pacman' ? 120 : 44, e.kind === 'boss' ? 14 : 8, r, '#ff5f8e');
}
function drawBossBars(c){
  const pac = enemies.find(e => !e.dead && e.kind === 'pacman' && e.x < W + 60);
  const boss = enemies.find(e => !e.dead && e.kind === 'boss' && e.x < W + 120);
  let y = 88;
  if (pac){
    drawBar(c, 640, y + 9, 380, 20, pac.hp / pac.maxHp, '#8a7bd8');
    c.save(); c.font = `900 15px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = '#ffffff'; c.strokeText('왕이빨 팩맨', 640, y + 10);
    c.fillStyle = '#3b2a20'; c.fillText('왕이빨 팩맨', 640, y + 10); c.restore();
    y += 28;
  }
  if (boss){
    drawBar(c, 640, y + 12, 540, 27, boss.hp / boss.maxHp, '#ff5f9e');
    c.save(); c.font = `900 17px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = '#ffffff'; c.strokeText('👑 핑크 뿔 대장', 640, y + 13);
    c.fillStyle = '#7a2545'; c.fillText('👑 핑크 뿔 대장', 640, y + 13); c.restore();
  }
}

/* ============================ 9. 파티클 / 팝업 ============================ */
function spawnParticle(o){
  const life = o.life || 0.6;
  particles.push(Object.assign({ x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, rot: 0, vr: 0, size: 6, color: '#fff', life, maxLife: life }, o));
  if (particles.length > 520) particles.splice(0, particles.length - 520);
}
function spawnPuff(x, y, n, color){
  for (let i = 0; i < n; i++){
    const a = rand(TAU), sp = rand(40, 150);
    spawnParticle({ type: 'puff', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, g: 60, drag: 2.4, size: rand(5, 12), color, life: rand(0.3, 0.55) });
  }
}
function spawnSpark(x, y, sp){
  const a = rand(TAU);
  spawnParticle({ type: 'spark', x, y, vx: Math.cos(a) * rand(0.3, 1) * sp, vy: Math.sin(a) * rand(0.3, 1) * sp - 30, g: 120, drag: 1.5, rot: rand(TAU), vr: rand(-8, 8), size: rand(5, 10), color: pick(['#ffe066', '#fff3b0', '#ffd23e']), life: rand(0.35, 0.6) });
}
function spawnSlash(x, y){
  spawnParticle({ type: 'slash', x, y, vx: 60, vy: 0, size: 46, color: '#ffffff', life: 0.22 });
}
function spawnRing(x, y, color){
  spawnParticle({ type: 'ring', x, y, size: 22, grow: 520, color, life: 0.5 });
}
function spawnBoom(x, y){
  particles.push({ type: 'boom', x, y, vx: 0, vy: 0, g: 0, drag: 0, rot: 0, vr: 0, size: 20, maxR: 128, life: 0.42, maxLife: 0.42, color: '#ffb02e' });
  for (let i = 0; i < 12; i++){
    const a = rand(TAU), sp = rand(120, 420);
    spawnParticle({ type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, g: 260, drag: 1.4, rot: rand(TAU), vr: rand(-10, 10), size: rand(7, 15), color: pick(['#ffe066', '#ff9a2e', '#ff5a2e', '#ffffff']), life: rand(0.4, 0.7) });
  }
  for (let i = 0; i < 8; i++){
    const a = rand(TAU), sp = rand(30, 120);
    spawnParticle({ type: 'smoke', x: x + rand(-30, 30), y: y + rand(-24, 24), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, g: -30, drag: 1.2, size: rand(12, 24), color: pick(['#f2e9d8', '#d9cbb4']), life: rand(0.5, 0.9) });
  }
}
function spawnPurifyBurst(x, y, kind){
  const cols = ['#ff8fb5', '#ffe066', '#c6a8ff', '#ffffff', '#ffb07c', '#8fe0ff'];
  const n = kind === 'boss' ? 46 : kind === 'pacman' ? 26 : 12;
  for (let i = 0; i < n; i++){
    const a = rand(TAU), sp = rand(40, kind === 'boss' ? 360 : 220);
    const r = Math.random();
    const base = { x: x + rand(-20, 20), y: y + rand(-20, 20), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(60, 160), g: -40, drag: 1.6, rot: rand(TAU), vr: rand(-5, 5), size: kind === 'boss' ? rand(12, 26) : rand(8, 16), color: pick(cols), life: rand(0.9, 1.5) };
    if (r < 0.42) spawnParticle(Object.assign({ type: 'flower' }, base));
    else if (r < 0.68) spawnParticle(Object.assign({ type: 'heart', color: pick(['#ff6f9c', '#ff8fb5', '#ff4f97']) }, base));
    else spawnParticle(Object.assign({ type: 'spark', color: pick(['#ffe066', '#fff3b0', '#ffd23e']) }, base));
  }
  spawnParticle({ type: 'ring', x, y, size: kind === 'boss' ? 40 : 18, grow: 420, color: '#ffd23e', life: 0.55 });
  spawnParticle({ type: 'ring', x, y, size: 10, grow: 300, color: '#ff8fb5', life: 0.45 });
}
function addPopup(x, y, text, color, life, size){
  popups.push({ x, y, text, color: color || '#fff', life: life || 0.9, maxLife: life || 0.9, size: size || 22, vy: -46 });
}

function drawParticles(c){
  for (const p of particles){
    const a = clamp(p.life / p.maxLife, 0, 1);
    c.save();
    c.globalAlpha = clamp(Math.min(1, a * 2.2), 0, 1);
    c.translate(p.x, p.y);
    if (p.rot) c.rotate(p.rot);
    const ty = p.type;
    if (ty === 'flower'){
      c.fillStyle = p.color; c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2.5;
      for (let i = 0; i < 5; i++){
        const ang = i * TAU / 5 - Math.PI / 2;
        c.beginPath(); c.arc(Math.cos(ang) * p.size * 0.6, Math.sin(ang) * p.size * 0.6, p.size * 0.5, 0, TAU); c.fill();
      }
      c.fillStyle = '#ffe066'; c.beginPath(); c.arc(0, 0, p.size * 0.36, 0, TAU); c.fill();
    } else if (ty === 'heart'){
      c.fillStyle = p.color; c.strokeStyle = '#fff'; c.lineWidth = 3;
      c.beginPath(); heartPath(c, 0, 0, p.size); c.fill(); c.stroke();
    } else if (ty === 'spark'){
      c.fillStyle = p.color; starPath(c, 0, 0, p.size, p.size * 0.42, 4); c.fill();
    } else if (ty === 'smoke'){
      c.globalAlpha *= 0.55; c.fillStyle = p.color; c.beginPath(); c.arc(0, 0, p.size, 0, TAU); c.fill();
    } else if (ty === 'drop'){
      c.fillStyle = p.color; c.beginPath(); c.ellipse(0, 0, p.size * 0.7, p.size, 0, 0, TAU); c.fill();
    } else if (ty === 'puff'){
      c.fillStyle = p.color; c.beginPath(); c.arc(0, 0, p.size, 0, TAU); c.fill();
    } else if (ty === 'slash'){
      c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 9; c.lineCap = 'round';
      c.globalAlpha *= 0.5 + a * 0.5;
      c.beginPath(); c.arc(0, 0, p.size, -1.1, 0.7); c.stroke();
      c.strokeStyle = 'rgba(120,200,255,.9)'; c.lineWidth = 3.5;
      c.beginPath(); c.arc(0, 0, p.size, -0.95, 0.55); c.stroke();
    } else if (ty === 'boom'){
      const k = 1 - a;
      const r = p.maxR * easeOut(k);
      c.globalAlpha *= Math.min(1, a * 1.4);
      const gr = c.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, r));
      gr.addColorStop(0, '#fff6c9'); gr.addColorStop(0.45, '#ffd23e'); gr.addColorStop(0.8, 'rgba(255,120,40,.85)'); gr.addColorStop(1, 'rgba(255,90,40,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(0, 0, Math.max(1, r), 0, TAU); c.fill();
    } else if (ty === 'ring'){
      c.strokeStyle = p.color; c.lineWidth = 6; c.globalAlpha *= a * 0.85;
      c.beginPath(); c.arc(0, 0, Math.max(1, p.size), 0, TAU); c.stroke();
    }
    c.restore();
  }
}
function drawPopups(c){
  for (const p of popups){
    const a = clamp(p.life / p.maxLife, 0, 1);
    const age = p.maxLife - p.life;
    const sc = age < 0.12 ? 0.6 + (age / 0.12) * 0.5 : 1.1 - Math.min(0.1, (age - 0.12) * 0.4);
    c.save();
    c.globalAlpha = clamp(a / 0.35, 0, 1);
    c.translate(p.x, p.y); c.scale(sc, sc);
    c.font = `900 ${p.size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = p.size * 0.36; c.strokeStyle = 'rgba(60,40,25,.8)'; c.strokeText(p.text, 0, 0);
    c.lineWidth = p.size * 0.24; c.strokeStyle = '#ffffff'; c.strokeText(p.text, 0, 0);
    c.fillStyle = p.color; c.fillText(p.text, 0, 0);
    c.restore();
  }
}

/* ============================ 10. 스냅(딱!) 연출 드로잉 ============================ */
function drawSnapHand(c, st){
  if (st > 1.45) return;
  const bx = 806, by = 188;
  let ox = 0, oy = 0;
  if (st < 0.36){
    const p = clamp(st / 0.36, 0, 1);
    const e = easeOutBack(p);
    oy = lerp(-600, 0, e); ox = lerp(200, 0, e);
  } else if (st >= 0.82){
    const p = clamp((st - 0.82) / 0.55, 0, 1);
    const e = p * p;
    oy = lerp(0, -740, e); ox = lerp(0, 150, e);
  }
  const snapK = clamp((st - 0.26) / (SNAP_MOMENT - 0.26), 0, 1);
  const snapped = st >= SNAP_MOMENT;
  const flick = snapped ? Math.max(0, 1 - (st - SNAP_MOMENT) / 0.16) : 0;
  const skin = '#ffd9b8', line = '#8a4b2b';

  c.save();
  c.translate(bx + ox, by + oy);
  c.rotate(-0.36 + snapK * 0.16 + flick * 0.1);
  /* 흰 장갑 같은 종이 컷아웃 느낌의 흰 테두리는 shape의 white 옵션으로 */
  /* 소매 */
  shape(c, g => rr(g, -80, -620, 160, 250, 44), '#e8f4ff', '#4a5a70', 4.5, 10);
  c.strokeStyle = '#7fb4e0'; c.lineWidth = 7; c.beginPath(); c.moveTo(-74, -452); c.lineTo(74, -452); c.stroke();
  /* 팔 */
  shape(c, g => rr(g, -62, -470, 124, 400, 56), skin, line, 4.5, 10);
  /* 손등/손바닥 */
  shape(c, g => rr(g, -80, -110, 160, 196, 56), skin, line, 4.5, 10);
  /* 접힌 손가락 3개 (주먹) */
  for (let i = 0; i < 3; i++){
    shape(c, g => rr(g, -58 + i * 38, 58, 36, 52, 17), skin, line, 4, 8);
  }
  /* 엄지 : 오른쪽에서 시작해 딱! 때 검지 쪽으로 접힘 */
  const thRot = lerp(-0.45, 1.72, snapK) - flick * 0.22;
  c.save();
  c.translate(58, 26);
  c.rotate(thRot);
  shape(c, g => rr(g, -20, -20, 112, 40, 20), skin, line, 4.2, 8);
  shape(c, g => rr(g, 64, -10, 22, 20, 8), '#ffe9d6', line, 2.8, 0);
  c.restore();
  /* 검지 : 왼쪽에서 아래로 뻗았다가 딱! 때 접혀 엄지와 맞닿음 */
  const curl = snapK;
  c.save();
  c.translate(-28, 92);
  c.rotate(lerp(0.03, 1.0, curl) - flick * 0.1);
  const fl = lerp(154, 102, curl);
  shape(c, g => rr(g, -22, -14, 44, fl, 21), skin, line, 4.2, 8);
  shape(c, g => rr(g, -13, fl - 42, 26, 28, 11), '#ffe9d6', line, 2.8, 0);
  c.restore();
  /* 딱! 때 손끝 별 폭발 */
  if (snapped && st < SNAP_MOMENT + 0.4){
    const p = (st - SNAP_MOMENT) / 0.4;
    c.save(); c.globalAlpha = 1 - p; c.translate(48, 138);
    starPath(c, 0, 0, 84 + p * 80, 30 + p * 26, 8); c.fillStyle = '#ffe14d'; c.fill();
    starPath(c, 0, 0, 46 + p * 44, 17 + p * 14, 8); c.fillStyle = '#ffffff'; c.fill();
    c.restore();
  }
  c.restore();

  /* 손가락 튕김 궤적선 */
  if (snapped && st < SNAP_MOMENT + 0.3){
    const p = (st - SNAP_MOMENT) / 0.3;
    c.save(); c.globalAlpha = (1 - p) * 0.9; c.strokeStyle = '#ffffff'; c.lineWidth = 7; c.lineCap = 'round';
    for (let i = 0; i < 3; i++){
      const r = 120 + i * 46 + p * 90;
      c.beginPath(); c.arc(bx + ox + 40, by + oy + 30, r, -0.8 + i * 0.12, 0.1 + i * 0.12); c.stroke();
    }
    c.restore();
  }
}

function drawSnapFX(c, t){
  if (!snapFx.active && fxState.snapText <= 0) return;
  if (snapFx.active){
    const st = snapFx.t;
    const k = clamp(st / SNAP_MOMENT, 0, 1);
    c.save();
    const grd = c.createRadialGradient(700, 330, 120, 700, 330, 780);
    grd.addColorStop(0, 'rgba(255,240,170,0)');
    grd.addColorStop(1, `rgba(120,70,10,${(0.36 * k).toFixed(3)})`);
    c.fillStyle = grd; c.fillRect(0, 0, W, H);
    /* 반짝이 별가루 (위쪽) */
    if (st >= SNAP_MOMENT){
      const p = (st - SNAP_MOMENT);
      for (let i = 0; i < 8; i++){
        const d = defsStars[i];
        const tw = 0.5 + 0.5 * Math.sin(t * 12 + d.tw);
        c.save();
        c.globalAlpha = clamp(1.2 - p * 0.5, 0, 1) * (0.5 + tw * 0.5);
        c.translate(640 + Math.cos(d.a) * d.r * 1.7, 300 + Math.sin(d.a) * d.r * 0.86);
        c.rotate(t * 1.5 + i);
        starPath(c, 0, 0, d.s * (0.8 + tw * 0.5), d.s * 0.36, 4); c.fillStyle = '#ffe066'; c.fill();
        c.restore();
      }
    }
    c.restore();
    drawSnapHand(c, st);
  }
  /* 황금 링 */
  for (const r of fxState.ring){
    const p = 1 - r.life / r.maxLife;
    c.save(); c.globalAlpha = clamp((1 - p) * 0.95, 0, 1);
    c.strokeStyle = '#ffd23e'; c.lineWidth = 24 * (1 - p) + 5;
    c.beginPath(); c.arc(r.x, r.y, r.r, 0, TAU); c.stroke();
    c.strokeStyle = '#ffffff'; c.lineWidth = 7 * (1 - p) + 2;
    c.beginPath(); c.arc(r.x, r.y, r.r + 16, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(255,110,170,.8)'; c.lineWidth = 4;
    c.beginPath(); c.arc(r.x, r.y, r.r + 34, 0, TAU); c.stroke();
    c.restore();
  }
  /* "딱!" 글자 */
  if (fxState.snapText > 0){
    const life = fxState.snapText;
    const age = 1.3 - life;
    const sc = age < 0.14 ? lerp(2.8, 1, easeOut(age / 0.14)) : 1 + Math.sin(age * 9) * 0.03;
    const alpha = clamp(life / 0.42, 0, 1);
    c.save();
    c.translate(690, 262); c.rotate(-0.09); c.scale(sc, sc); c.globalAlpha = alpha;
    c.font = `900 214px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = 46; c.strokeStyle = '#ffffff'; c.strokeText('딱!', 0, 0);
    c.lineWidth = 26; c.strokeStyle = '#ff3d8f'; c.strokeText('딱!', 0, 0);
    c.fillStyle = '#ffe14d'; c.fillText('딱!', 0, 0);
    c.restore();
    /* 작은 별 장식 */
    c.save(); c.globalAlpha = alpha;
    starPath(c, 470, 190, 42, 17, 4); c.fillStyle = '#ffe066'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 5; c.stroke();
    starPath(c, 928, 340, 34, 14, 4); c.fillStyle = '#ff8fb5'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 5; c.stroke();
    starPath(c, 890, 150, 24, 10, 4); c.fillStyle = '#ffffff'; c.fill();
    c.restore();
  }
}

/* ============================ 11. 충돌 박스 & 게임 로직 ============================ */
function enemyBox(e){
  switch (e.kind){
    case 'jelly': return { l: e.x - 26, r: e.x + 26, t: e.y - 56, b: e.y };
    case 'bee': return { l: e.x - 24, r: e.x + 24, t: e.y - 22, b: e.y + 22 };
    case 'pacman': return { l: e.x - 84, r: e.x + 84, t: e.y - 158, b: e.y };
    case 'boss': return { l: e.x - 124, r: e.x + 124, t: e.y - 232, b: e.y };
  }
  return { l: e.x - 24, r: e.x + 24, t: e.y - 48, b: e.y };
}

function buildWave(n){
  const q = [];
  const add = (t, kind) => q.push({ t, kind });
  if (n === 1){
    [0.5, 2.4, 4.3, 6.2, 8.1, 10, 12.2, 14.6, 17, 19.5].forEach(t => add(t, 'jelly'));
    [5, 9.5, 14, 19].forEach(t => add(t, 'bee'));
  } else if (n === 2){
    for (let i = 0; i < 12; i++) add(0.6 + i * 1.45, 'jelly');
    [3, 7, 11, 15, 19, 23].forEach(t => add(t, 'bee'));
    add(13, 'pacman');
    [20, 24].forEach(t => add(t, 'jelly'));
  } else if (n === 3){
    for (let i = 0; i < 8; i++) add(0.6 + i * 1.5, 'jelly');
    [4, 9, 13, 18].forEach(t => add(t, 'bee'));
    add(7, 'pacman');
    add(15, 'boss');
  } else {
    const k = n - 3;
    const nj = 10 + k;
    for (let i = 0; i < nj; i++) add(0.5 + i * 1.05, 'jelly');
    for (let i = 0; i < 4 + Math.min(k, 5); i++) add(2 + i * 3.1, 'bee');
    add(6, 'pacman');
    if (k % 3 === 0 || k % 3 === 2) add(14, 'boss');
    if (k % 3 === 1) add(18, 'pacman');
  }
  return q.sort((a, b) => a.t - b.t);
}

function spawnEnemy(kind, opts){
  opts = opts || {};
  const def = ENEMY_DEF[kind];
  const hpMul = (opts.hpMul || 1) * (state.wave > 3 ? 1 + 0.24 * (state.wave - 3) : 1);
  const hp = Math.round(def.hp * hpMul);
  const e = {
    id: ++nextId, kind,
    x: opts.x != null ? opts.x : SPAWN_X + rand(0, 70),
    y: GROUND_Y, hp, maxHp: hp,
    speed: rand(def.speed[0], def.speed[1]),
    t: rand(10), seed: rand(100),
    atkCd: 0.6, hitFlash: 0, attackAnim: 0, moving: true,
    roarCd: 6, roarAnim: 0, summonA: false, summonB: false, dead: false
  };
  if (kind === 'bee'){ e.y = GROUND_Y - rand(230, 350); e.baseY = e.y; }
  if (kind === 'boss' && !opts.quiet){
    showBanner('핑크 뿔 대장 등장!!', 2000);
    Sound.fx.roar(); addShake(11);
  }
  enemies.push(e);
  return e;
}

function summon(kind){
  Sound.unlock();
  if (state.state !== 'playing') return null;
  if (snapFx.active) return null;
  if (kind === 'rocket'){
    const def = UNIT_DEF.rocket;
    if (state.gold < def.cost){ deny(kind); return null; }
    state.gold -= def.cost;
    projectiles.push({ kind: 'rocket', x: 168, y: 522, y0: 522, vx: 680, t: 0, life: 3.2, dmg: def.dmg, radius: def.radius });
    Sound.fx.rocket();
    flashButton(kind, 'ok');
    return true;
  }
  const def = UNIT_DEF[kind];
  if (state.gold < def.cost){ deny(kind); return null; }
  const alive = units.filter(u => u.kind === kind && !u.dead);
  if (alive.length >= def.max){ deny(kind); return null; }
  const used = new Set(alive.map(u => u.slot));
  let slot = 0;
  while (used.has(slot) && slot < def.slots.length) slot++;
  if (slot >= def.slots.length) slot = def.slots.length - 1;
  state.gold -= def.cost;
  const isWhale = kind === 'whale';
  const sp = def.slots[slot];
  const u = {
    id: ++nextId, kind, slot,
    x: isWhale ? 130 : 132,
    y: isWhale ? sp.y : GROUND_Y,
    slotX: isWhale ? sp.x : sp,
    hp: def.hp, maxHp: def.hp, cd: 0.25, atkAnim: 0, muzzle: 0, hitFlash: 0, t: 0, seed: rand(100), dead: false
  };
  units.push(u);
  Sound.fx.place();
  spawnPuff(u.x, u.y - (isWhale ? 0 : 40), 5, '#fff3c9');
  flashButton(kind, 'ok');
  addPopup(isWhale ? sp.x : u.slotX, isWhale ? u.y - 84 : GROUND_Y - 132, def.label + ' 출동!', '#2a7de1', 0.95, 20);
  return u;
}
function spawnCrab(){
  const alive = units.filter(u => u.kind === 'crab' && !u.dead);
  if (alive.length >= CRAB_SLOTS.length) return null;
  const used = new Set(alive.map(u => u.slot));
  let slot = 0;
  while (used.has(slot) && slot < CRAB_SLOTS.length) slot++;
  if (slot >= CRAB_SLOTS.length) slot = CRAB_SLOTS.length - 1;
  const u = { id: ++nextId, kind: 'crab', slot, x: 128, y: GROUND_Y, slotX: CRAB_SLOTS[slot], hp: 62, maxHp: 62, cd: 0.3, atkAnim: 0, muzzle: 0, hitFlash: 0, t: 0, seed: rand(100), dead: false };
  units.push(u);
  Sound.fx.crab();
  addPopup(210, GROUND_Y - 156, '꽃게 지원군 출동!', '#ff6a3d', 1.15, 22);
  return u;
}
function deny(kind){
  Sound.fx.deny();
  if (kind) flashButton(kind, 'no');
}
function addShake(n){ fxState.shake = Math.min(22, Math.max(fxState.shake, n)); }

function nearestGroundEnemy(x0, range){
  let best = null;
  for (const e of enemies){
    if (e.dead || e.kind === 'bee') continue;
    const b = enemyBox(e);
    if (b.r >= x0 - 10 && b.l <= x0 + range){
      if (!best || e.x < best.x) best = e;
    }
  }
  return best;
}
function nearestEnemy(x0, range){
  let best = null;
  for (const e of enemies){
    if (e.dead) continue;
    const b = enemyBox(e);
    if (b.r >= x0 - 10 && b.l <= x0 + range){
      if (!best || e.x < best.x) best = e;
    }
  }
  return best;
}

function fireLaser(u, e){
  const b = enemyBox(e);
  const tx = (b.l + b.r) / 2, ty = (b.t + b.b) / 2;
  const sx = u.x + 34, sy = u.y - 66;
  const dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy) || 1;
  const sp = 1020;
  projectiles.push({ kind: 'laser', x: sx, y: sy, vx: dx / d * sp, vy: dy / d * sp, dmg: UNIT_DEF.laser.dmg, life: 1.3, targetId: e.id });
}

function damageEnemy(e, dmg, kind){
  if (e.dead) return;
  e.hp -= dmg; e.hitFlash = 1;
  const b = enemyBox(e);
  if (kind === 'boom'){ spawnSpark((b.l + b.r) / 2 + rand(-24, 24), (b.t + b.b) / 2 + rand(-24, 24), 140); }
  else if (kind === 'laser'){ spawnSpark((b.l + b.r) / 2 + rand(-12, 12), (b.t + b.b) / 2 + rand(-16, 16), 110); }
  else spawnPuff(b.r - 6, (b.t + b.b) / 2 + rand(-14, 14), 2, '#fff3c9');
  if (e.hp <= 0) killEnemy(e, false);
}

function killEnemy(e, purified){
  if (e.dead) return;
  e.dead = true; e.hp = 0;
  const def = ENEMY_DEF[e.kind];
  const b = enemyBox(e);
  const cx = (b.l + b.r) / 2, cy = (b.t + b.b) / 2;
  state.score += def.score;
  state.gold += def.gold;
  addPopup(cx, Math.min(b.t + 14, cy), '+' + def.score, e.kind === 'boss' ? '#ff2f8a' : '#ff9d00', e.kind === 'boss' ? 1.5 : 0.9, e.kind === 'boss' ? 40 : (e.kind === 'pacman' ? 32 : 21));
  addPopup(cx, Math.min(b.t + 14, cy) + 24, '+' + def.gold + '🪙', '#c26a00', 0.8, 16);
  if (!purified && !state.gaugeWasFull){
    state.gauge = Math.min(100, state.gauge + def.gauge);
    if (state.gauge >= 100){
      state.gaugeWasFull = true;
      Sound.fx.full();
      addPopup(640, 268, '✨ 마술 게이지 100%! “딱!” 준비 완료!', '#e0367f', 2.0, 30);
    }
  }
  if (purified){
    spawnPurifyBurst(cx, cy, e.kind);
  } else {
    if (e.kind === 'boss'){
      Sound.fx.boom(); Sound.fx.clear(); addShake(16);
      spawnBoom(cx, cy); spawnPurifyBurst(cx, cy, 'pacman');
      addPopup(640, 310, '보스 격파!!', '#ff2f8a', 1.9, 48);
    } else if (e.kind === 'pacman'){
      Sound.fx.boom(); addShake(8);
      spawnBoom(cx, cy); spawnPuff(cx, cy, 10, '#ffffff');
    } else {
      spawnPuff(cx, cy, 5, e.kind === 'jelly' ? (e.col || '#ff9ccf') : '#ffe066');
      for (let i = 0; i < 4; i++) spawnSpark(cx, cy, 150);
      Sound.fx.pop();
    }
  }
}

function damageUnit(u, dmg){
  if (u.dead) return;
  u.hp -= dmg; u.hitFlash = 1;
  spawnPuff(u.x + 10, u.y - (u.kind === 'whale' ? 0 : 50), 3, '#ffd0d0');
  Sound.fx.pop();
  if (u.hp <= 0){
    u.dead = true;
    Sound.fx.unitDown();
    addPopup(u.x, u.y - 96, u.kind === 'whale' ? '고래 퇴장…' : '앗!', '#7a6a5a', 0.85, 20);
    spawnPuff(u.x, u.y - (u.kind === 'whale' ? 0 : 45), 8, '#efe6d2');
  }
}
function damageBase(dmg){
  if (state.state !== 'playing') return;
  base.hp = Math.max(0, base.hp - dmg);
  base.hitFlash = 1;
  addShake(Math.min(10, 3 + dmg * 0.3));
  Sound.fx.baseHit();
  spawnPuff(118, 470, 4, '#ffd9a0');
  const hEl = $('hearts'); hEl.classList.remove('pulse'); void hEl.offsetWidth; hEl.classList.add('pulse');
  if (base.hp <= 0) gameOver();
}

function sweepDead(){
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1);
  for (let i = units.length - 1; i >= 0; i--) if (units[i].dead) units.splice(i, 1);
}

/* ============================ 12. 업데이트 ============================ */
function updateUnits(dt){
  for (const u of units){
    if (u.dead) continue;
    u.t += dt;
    if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt * 5);
    if (u.atkAnim > 0) u.atkAnim = Math.max(0, u.atkAnim - dt / (u.kind === 'whale' ? 0.9 : 0.36));
    if (u.muzzle > 0) u.muzzle = Math.max(0, u.muzzle - dt * 12);
    const dx = u.slotX - u.x;
    if (Math.abs(dx) > 1.2) u.x += Math.sign(dx) * Math.min(Math.abs(dx), (u.kind === 'crab' ? 170 : 150) * dt);
    u.cd -= dt;

    if (u.kind === 'sword'){
      if (u.cd <= 0){
        const tgt = nearestGroundEnemy(u.x + 30, 104);
        if (tgt){
          u.cd = UNIT_DEF.sword.cd; u.atkAnim = 1;
          damageEnemy(tgt, UNIT_DEF.sword.dmg, 'slash');
          Sound.fx.slash();
          spawnSlash(u.x + 46, GROUND_Y - 76);
          if (Math.random() < 0.4) addPopup(u.x + 78, GROUND_Y - 112, pick(['칙!', '톡!', '싹!']), '#2a7de1', 0.55, 20);
        }
      }
    } else if (u.kind === 'laser'){
      if (u.cd <= 0){
        const tgt = nearestEnemy(u.x + 30, 660);
        if (tgt && tgt.x > u.x + 26){
          u.cd = UNIT_DEF.laser.cd; u.atkAnim = 1; u.muzzle = 1;
          fireLaser(u, tgt);
          Sound.fx.laser();
        }
      }
    } else if (u.kind === 'whale'){
      if (u.cd <= 0){
        const hasTarget = enemies.some(e => !e.dead && e.x > u.x + 40 && e.x < u.x + 720);
        if (hasTarget){
          u.cd = UNIT_DEF.whale.cd; u.atkAnim = 1;
          const startX = u.x + 74;
          waves.push({ x: startX, y: u.y + 20, endX: Math.min(W + 50, startX + 690), speed: 880, dmg: UNIT_DEF.whale.dmg, hit: new Set() });
          Sound.fx.water();
          addPopup(u.x + 96, u.y - 84, '물대포!', '#1a8cd8', 0.8, 20);
        }
      }
    } else if (u.kind === 'crab'){
      if (u.cd <= 0){
        const tgt = nearestGroundEnemy(u.x + 20, 88);
        if (tgt){
          u.cd = 0.5; u.atkAnim = 1;
          damageEnemy(tgt, 12, 'pinch');
          if (Math.random() < 0.5) addPopup(u.x + 54, GROUND_Y - 82, '집게!', '#ff5d2e', 0.5, 18);
        }
      }
    }
  }
}

function bossSummon(e, n){
  addPopup(e.x - 80, e.y - 250, '젤리 소환!', '#8a5bd8', 1.0, 24);
  Sound.fx.roar();
  for (let i = 0; i < n; i++){
    spawnEnemy('jelly', { x: Math.max(360, e.x - 60 - i * 52), quiet: true });
    spawnPuff(Math.max(360, e.x - 60 - i * 52), GROUND_Y - 30, 4, '#ff9ccf');
  }
}
function updateBoss(e, dt){
  e.roarCd -= dt;
  if (e.roarCd <= 0 && e.x < W + 40){
    e.roarCd = 8.5; e.roarAnim = 1;
    Sound.fx.roar(); addShake(8);
    addPopup(e.x - 130, GROUND_Y - 268, '으르렁!!', '#c0306a', 1.0, 34);
    spawnRing(e.x - 80, GROUND_Y - 130, '#ff9dc0');
    for (const u of units){
      if (u.dead || u.kind === 'whale') continue;
      if (Math.abs(u.x - e.x) < 360){
        damageUnit(u, 12);
        u.x = Math.max(152, u.x - 22);
      }
    }
  }
  const fr = e.hp / e.maxHp;
  if (!e.summonA && fr < 0.66){ e.summonA = true; bossSummon(e, 2); }
  if (!e.summonB && fr < 0.33){ e.summonB = true; bossSummon(e, 3); }
}
function updateGround(e, dt){
  const def = ENEMY_DEF[e.kind];
  let blocker = null;
  for (const u of units){
    if (u.dead || u.kind === 'whale') continue;
    if (u.x < e.x - 8 && (!blocker || u.x > blocker.x)) blocker = u;
  }
  const stopX = blocker ? blocker.x + def.reach : BASE_FRONT + def.baseStop;
  if (e.x > stopX + 0.5){
    e.x -= e.speed * dt;
    if (e.x < stopX) e.x = stopX;
    e.moving = true;
  } else {
    e.moving = false;
    e.atkCd -= dt;
    if (e.atkCd <= 0){
      e.atkCd = blocker ? def.atkUnit : def.atkBase;
      e.attackAnim = 1;
      if (blocker) damageUnit(blocker, def.dmgUnit);
      else damageBase(def.dmgBase);
    }
  }
  if (e.kind === 'boss') updateBoss(e, dt);
}
function updateBee(e, dt){
  const def = ENEMY_DEF.bee;
  const stopX = BASE_FRONT + def.baseStop;
  if (e.x > stopX){
    e.x -= e.speed * dt;
    if (e.x < stopX) e.x = stopX;
    e.y = e.baseY + Math.sin(e.t * 3.1 + e.seed) * 14;
    e.moving = true;
  } else {
    e.moving = false;
    e.y = e.baseY * 0.45 + GROUND_Y * 0.55 + Math.sin(e.t * 9) * 8;
    e.atkCd -= dt;
    if (e.atkCd <= 0){
      e.atkCd = def.atkBase; e.attackAnim = 1;
      damageBase(def.dmgBase);
    }
  }
}
function updateEnemies(dt){
  for (const e of enemies){
    if (e.dead) continue;
    e.t += dt;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
    if (e.attackAnim > 0) e.attackAnim = Math.max(0, e.attackAnim - dt * 3.6);
    if (e.roarAnim > 0) e.roarAnim = Math.max(0, e.roarAnim - dt * 1.4);
    if (e.kind === 'bee') updateBee(e, dt);
    else updateGround(e, dt);
  }
  sweepDead();
}

function explodeRocket(p){
  Sound.fx.boom(); addShake(7);
  spawnBoom(p.x, p.y);
  addPopup(p.x, p.y - 64, '펑!', '#e0481f', 0.7, 27);
  for (const e of enemies){
    if (e.dead) continue;
    const b = enemyBox(e);
    const nx = clamp(p.x, b.l, b.r), ny = clamp(p.y, b.t, b.b);
    if (Math.hypot(p.x - nx, p.y - ny) <= p.radius) damageEnemy(e, p.dmg, 'boom');
  }
}
function updateProjectiles(dt){
  for (let i = projectiles.length - 1; i >= 0; i--){
    const p = projectiles[i];
    if (p.kind === 'laser'){
      p.life -= dt;
      const tgt = enemies.find(e => e.id === p.targetId && !e.dead);
      if (tgt){
        const b = enemyBox(tgt);
        const tx = (b.l + b.r) / 2, ty = (b.t + b.b) / 2;
        const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
        p.vx = dx / d * 1020; p.vy = dy / d * 1020;
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      let hit = null;
      for (const e of enemies){
        if (e.dead) continue;
        const b = enemyBox(e);
        if (p.x > b.l - 6 && p.x < b.r + 6 && p.y > b.t - 6 && p.y < b.b + 6){ hit = e; break; }
      }
      if (hit){
        damageEnemy(hit, p.dmg, 'laser');
        spawnSpark(p.x, p.y, 150);
        projectiles.splice(i, 1);
        continue;
      }
      if (p.life <= 0 || p.x > W + 80 || p.x < -80 || p.y < -80 || p.y > H + 80) projectiles.splice(i, 1);
    } else if (p.kind === 'rocket'){
      p.t += dt; p.life -= dt;
      p.x += p.vx * dt;
      p.y = p.y0 + Math.sin(p.t * 14) * 6;
      if (Math.random() < 0.75){
        spawnParticle({ type: 'smoke', x: p.x - 46, y: p.y + rand(-6, 6), vx: -40 + rand(-30, 0), vy: -20 + rand(-20, 20), g: -20, drag: 1, size: rand(6, 11), color: '#efe9dc', life: 0.5 });
      }
      let hit = null;
      for (const e of enemies){
        if (e.dead || e.kind === 'bee') continue;
        const b = enemyBox(e);
        if (p.x + 30 >= b.l && p.x - 26 <= b.r){ hit = e; break; }
      }
      if (hit){ explodeRocket(p); projectiles.splice(i, 1); continue; }
      if (p.x > W + 90 || p.life <= 0) projectiles.splice(i, 1);
    }
  }
  sweepDead();
}
function updateWaveHits(dt){
  for (let i = waves.length - 1; i >= 0; i--){
    const w = waves[i];
    w.x += w.speed * dt;
    for (let k = 0; k < 2; k++){
      spawnParticle({ type: 'drop', x: w.x + rand(-44, 10), y: rand(w.y - 100, GROUND_Y - 20), vx: rand(60, 220), vy: rand(-90, 60), g: 180, life: 0.5, size: rand(4.5, 8), color: '#bfe9ff' });
    }
    for (const e of enemies){
      if (e.dead || w.hit.has(e.id)) continue;
      const b = enemyBox(e);
      if (b.l <= w.x + 26 && b.r >= w.x - 26){
        w.hit.add(e.id);
        damageEnemy(e, w.dmg, 'water');
        if ((e.kind === 'jelly' || e.kind === 'bee') && !e.dead) e.x += 14;
        spawnPuff((b.l + b.r) / 2, (b.t + b.b) / 2, 4, '#8fd8ff');
      }
    }
    if (w.x >= w.endX) waves.splice(i, 1);
  }
  sweepDead();
}

function updateParticles(dt){
  for (let i = particles.length - 1; i >= 0; i--){
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0){ particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += (p.g || 0) * dt;
    if (p.drag) p.vx *= Math.max(0, 1 - p.drag * dt);
    if (p.vr) p.rot += p.vr * dt;
    if (p.type === 'ring') p.size += (p.grow || 300) * dt;
  }
  for (let i = popups.length - 1; i >= 0; i--){
    const p = popups[i]; p.life -= dt; p.y += p.vy * dt;
    if (p.life <= 0) popups.splice(i, 1);
  }
}

function doSnap(){
  Sound.fx.snap(); Sound.fx.purify();
  fxState.flash = 1; fxState.snapText = 1.3;
  addShake(18);
  fxState.ring.push({ x: 852, y: 326, r: 24, life: 0.95, maxLife: 0.95 });
  let count = 0;
  for (const e of enemies){
    if (e.dead) continue;
    const b = enemyBox(e);
    if (b.l > W + 10) continue; /* 아직 화면 밖 적은 정화 대상에서 제외 */
    if (e.kind === 'boss') addPopup(640, 340, '핑크 뿔 대장도 꽃으로 정화!!', '#ff2f8a', 1.8, 34);
    killEnemy(e, true);
    count++;
  }
  sweepDead();
  if (count > 0) addPopup(640, 430, `${count}마리 꽃·하트로 정화! ✨`, '#ff2f8a', 1.5, 28);
}
function updateFx(dt){
  if (fxState.flash > 0) fxState.flash = Math.max(0, fxState.flash - dt * 2.4);
  if (fxState.snapText > 0) fxState.snapText = Math.max(0, fxState.snapText - dt);
  if (base.hitFlash > 0) base.hitFlash = Math.max(0, base.hitFlash - dt * 4);
  if (fxState.shake > 0) fxState.shake = Math.max(0, fxState.shake - dt * 34);
  for (let i = fxState.ring.length - 1; i >= 0; i--){
    const r = fxState.ring[i];
    r.life -= dt; r.r += 920 * dt;
    if (r.life <= 0) fxState.ring.splice(i, 1);
  }
  if (state.gauge < 100 && state.gaugeWasFull) state.gaugeWasFull = false;
  if (!snapFx.active) return;
  snapFx.t += dt;
  if (!snapFx.snapped && snapFx.t >= SNAP_MOMENT){ snapFx.snapped = true; doSnap(); }
  if (snapFx.t >= SNAP_DURATION) snapFx.active = false;
}

function trySnap(){
  Sound.unlock();
  if (state.state !== 'playing' || snapFx.active) return;
  if (state.gauge < 100){ Sound.fx.deny(); flashButton('snap', 'no'); return; }
  snapFx.active = true; snapFx.t = 0; snapFx.snapped = false;
  state.gauge = 0; state.gaugeWasFull = false;
  Sound.fx.click();
}

function onWaveClear(){
  const bonus = 50 * state.wave;
  state.score += bonus;
  state.gold += 20 + state.wave * 10;
  addPopup(640, 300, `웨이브 ${state.wave} 클리어! +${bonus}`, '#ff8a1f', 1.7, 36);
  Sound.fx.wave();
  if (state.wave === 3 && !state.endless){
    state.wavePhase = 'idle';
    showClear();
    return;
  }
  state.wavePhase = 'intermission';
  state.intermission = 2.6;
  showBanner(`웨이브 ${state.wave} 클리어!`, 1600);
}
function startWave(n){
  state.wave = n; state.waveClock = 0; state.wavePhase = 'spawn';
  queue = buildWave(n);
  if (n === 3) showBanner('웨이브 3 · 보스 등장!', 1900);
  else if (n >= 4) showBanner(`무한 도전 · 웨이브 ${n}`, 1700);
  else showBanner(`웨이브 ${n}`, 1500);
  const want = n >= 3 ? 2 : 1;
  for (let i = 0; i < 2; i++){
    const have = units.filter(u => u.kind === 'crab' && !u.dead).length;
    if (have < want) spawnCrab(); else break;
  }
  updateHUD(true);
}

function update(dt){
  state.time += dt;
  updateFx(dt);
  updateParticles(dt);
  if (snapFx.active) return;

  /* 골드 자동 수급 */
  state.goldTimer += dt;
  while (state.goldTimer >= 0.5){ state.goldTimer -= 0.5; if (state.gold < 9999) state.gold += 1; }

  /* 웨이브 스폰 / 인터미션 */
  if (state.wavePhase === 'spawn'){
    state.waveClock += dt;
    while (queue.length && queue[0].t <= state.waveClock){
      const ev = queue.shift();
      spawnEnemy(ev.kind);
    }
  } else if (state.wavePhase === 'intermission'){
    state.intermission -= dt;
    if (state.intermission <= 0) startWave(state.wave + 1);
  }

  updateUnits(dt);
  updateEnemies(dt);
  updateProjectiles(dt);
  updateWaveHits(dt);
  sweepDead();

  /* 꽃게 지원군 자동 재출동 */
  state.crabTimer -= dt;
  if (state.crabTimer <= 0){
    state.crabTimer = 15;
    if (state.state === 'playing' && state.wavePhase === 'spawn' && !units.some(u => u.kind === 'crab' && !u.dead)) spawnCrab();
  }

  if (state.state === 'playing' && state.wavePhase === 'spawn' && queue.length === 0 && enemies.length === 0){
    onWaveClear();
  }
}

/* ============================ 13. 렌더 ============================ */
function render(now){
  const c = ctx;
  /* 책상 배경 */
  c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  c.fillStyle = deskPattern || '#bd8a55';
  c.fillRect(0, 0, view.w, view.h);

  /* 월드 변환 (+ 화면 흔들림) */
  const s = view.scale * view.dpr;
  let shx = 0, shy = 0;
  if (fxState.shake > 0.3){ shx = (Math.random() * 2 - 1) * fxState.shake; shy = (Math.random() * 2 - 1) * fxState.shake; }
  c.setTransform(s, 0, 0, s, view.ox * view.dpr + shx * s, view.oy * view.dpr + shy * s);
  c.drawImage(paperBg, 0, 0, W, H);

  /* 천천히 흐르는 구름 */
  c.save(); c.globalAlpha = 0.72;
  drawCloud(c, ((now * 0.01 + 300) % (W + 360)) - 180, 158, 0.55);
  drawCloud(c, ((now * 0.006 + 900) % (W + 360)) - 180, 250, 0.42);
  c.restore();

  drawBase(c, now);

  /* 고래 (하늘) */
  for (const u of units){
    if (u.dead || u.kind !== 'whale') continue;
    drawWhale(c, u.x, u.y, u.t, u.seed, u.atkAnim > 0.5);
    drawUnitHp(c, u);
    if (u.hitFlash > 0){
      c.save(); c.globalAlpha = u.hitFlash * 0.4; c.fillStyle = '#fff';
      c.beginPath(); c.ellipse(u.x, u.y, 118, 62, 0, 0, TAU); c.fill(); c.restore();
    }
  }

  /* 땅 위 아군 */
  const gUnits = units.filter(u => !u.dead && u.kind !== 'whale').sort((a, b) => a.x - b.x);
  for (const u of gUnits){
    groundShadow(c, u.x, u.y + 2, u.kind === 'crab' ? 34 : 24, u.kind === 'crab' ? 9 : 7);
    const usc = u.kind === 'crab' ? 0.92 : 0.86;
    c.save(); c.translate(u.x, u.y); c.scale(usc, usc);
    if (u.kind === 'crab') drawCrab(c, u); else drawStickman(c, u);
    c.restore();
    drawUnitHp(c, u);
    if (u.hitFlash > 0){
      c.save(); c.globalAlpha = u.hitFlash * 0.45; c.fillStyle = '#fff';
      c.beginPath(); c.ellipse(u.x, u.y - 42, 24, 46, 0, 0, TAU); c.fill(); c.restore();
    }
  }

  /* 적 */
  const order = { jelly: 0, bee: 1, pacman: 2, boss: 3 };
  const sortedE = enemies.filter(e => !e.dead).sort((a, b) => (order[a.kind] - order[b.kind]) || (b.x - a.x));
  for (const e of sortedE){
    if (e.kind !== 'bee'){
      groundShadow(c, e.x, GROUND_Y + 2, e.kind === 'boss' ? 110 : e.kind === 'pacman' ? 74 : 26, e.kind === 'boss' ? 20 : e.kind === 'pacman' ? 13 : 8);
    }
    c.save(); c.translate(e.x, e.y); c.scale(-1, 1);
    if (e.kind === 'jelly') drawJelly(c, e);
    else if (e.kind === 'bee') drawBee(c, e);
    else if (e.kind === 'pacman') drawPacman(c, e);
    else if (e.kind === 'boss') drawBoss(c, e);
    c.restore();
    if (e.hitFlash > 0){
      const b = enemyBox(e);
      c.save(); c.globalAlpha = e.hitFlash * 0.34; c.fillStyle = '#ffffff';
      c.beginPath(); rr(c, b.l + 14, b.t + 10, (b.r - b.l) - 28, (b.b - b.t) - 14, 34); c.fill(); c.restore();
    }
    if ((e.kind === 'jelly' || e.kind === 'pacman') && e.hp < e.maxHp) drawEnemyHp(c, e);
  }

  /* 고래 물결 */
  for (const w of waves) drawWave(c, w);

  /* 로켓 · 레이저 */
  for (const p of projectiles){
    if (p.kind === 'rocket'){ c.save(); c.translate(p.x, p.y); drawRocket(c, p); c.restore(); }
    else if (p.kind === 'laser') drawLaser(c, p);
  }

  drawParticles(c);
  drawPopups(c);
  drawBossBars(c);
  drawSnapFX(c, now / 1000);

  /* 전체 플래시 */
  if (fxState.flash > 0){
    c.save(); c.globalAlpha = Math.min(0.88, fxState.flash * 0.88);
    c.fillStyle = '#fff9d6'; c.fillRect(0, 0, W, H); c.restore();
  }
}

/* ============================ 14. HUD & 화면 전환 ============================ */
let heartEls = [];
const hudCache = {};
const btnTimers = {};
function buildHearts(){
  const box = $('hearts'); box.innerHTML = ''; heartEls = [];
  for (let i = 0; i < 5; i++){
    const s = document.createElement('span');
    s.className = 'heart full'; s.textContent = '❤️';
    box.appendChild(s); heartEls.push(s);
  }
}
function updateHUD(force){
  if (force || hudCache.gold !== state.gold){ hudCache.gold = state.gold; $('goldVal').textContent = state.gold; }
  if (force || hudCache.wave !== state.wave){ hudCache.wave = state.wave; $('waveVal').textContent = state.wave; }
  if (force || hudCache.score !== state.score){ hudCache.score = state.score; $('scoreVal').textContent = state.score; }
  const hp = base.hp;
  if (force || hudCache.hp !== hp){
    hudCache.hp = hp;
    for (let i = 0; i < 5; i++){
      const full = hp >= (i + 1) * 20, half = !full && hp > i * 20;
      heartEls[i].className = 'heart ' + (full ? 'full' : half ? 'half' : 'empty');
    }
  }
  const g = Math.floor(state.gauge);
  if (force || hudCache.gauge !== g){
    hudCache.gauge = g;
    $('snapPct').textContent = g + '%';
    $('snapFill').style.width = g + '%';
  }
  const ready = state.gauge >= 100 && state.state === 'playing' && !snapFx.active;
  if (force || hudCache.ready !== ready){
    hudCache.ready = ready;
    $('snapBtn').classList.toggle('ready', ready);
    $('snapBtn').classList.toggle('dim', !ready);
  }
  for (const kind of ['sword', 'laser', 'rocket', 'whale']){
    let ok = state.gold >= UNIT_DEF[kind].cost;
    if (ok && kind !== 'rocket'){
      const alive = units.filter(u => u.kind === kind && !u.dead).length;
      if (alive >= UNIT_DEF[kind].max) ok = false;
    }
    const key = 'ok_' + kind;
    if (force || hudCache[key] !== ok){ hudCache[key] = ok; $(KIND_BTN[kind]).classList.toggle('off', !ok); }
  }
}
function flashButton(kind, cls){
  const el = kind === 'snap' ? $('snapBtn') : $(KIND_BTN[kind]);
  if (!el) return;
  el.classList.remove('flash-ok', 'flash-no');
  void el.offsetWidth;
  el.classList.add(cls === 'ok' ? 'flash-ok' : 'flash-no');
  clearTimeout(btnTimers[kind]);
  btnTimers[kind] = setTimeout(() => el.classList.remove('flash-ok', 'flash-no'), 320);
}
function setMuteUI(){
  const b = $('muteBtn');
  b.textContent = Sound.muted ? '🔇' : '🔊';
  b.classList.toggle('off', Sound.muted);
  b.setAttribute('aria-label', Sound.muted ? '음소거 해제 (M)' : '음소거 (M)');
}
function toggleMute(){ Sound.unlock(); Sound.toggle(); setMuteUI(); }

let bannerTimer = 0;
function showBanner(text, ms){
  const b = $('banner');
  b.textContent = text; b.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.remove('show'), ms || 1700);
}
const OVERLAYS = ['titleOverlay', 'pauseOverlay', 'overOverlay', 'clearOverlay'];
function showOverlay(id){ for (const o of OVERLAYS) $(o).classList.toggle('show', o === id); }
function hideOverlays(){ for (const o of OVERLAYS) $(o).classList.remove('show'); }
function setState(s){ state.state = s; app.dataset.state = s; }

function startGame(){
  Sound.unlock();
  enemies.length = 0; units.length = 0; projectiles.length = 0; waves.length = 0; particles.length = 0; popups.length = 0; queue = [];
  base.hp = base.maxHp; base.hitFlash = 0;
  state.gold = 180; state.goldTimer = 0; state.score = 0; state.gauge = 0; state.gaugeWasFull = false;
  state.wave = 0; state.waveClock = 0; state.wavePhase = 'idle'; state.intermission = 0;
  state.endless = false; state.crabTimer = 15; state.time = 0;
  snapFx.active = false; snapFx.t = 0; snapFx.snapped = false;
  fxState.flash = 0; fxState.snapText = 0; fxState.shake = 0; fxState.ring.length = 0;
  hideOverlays(); setState('playing');
  startWave(1);
  Sound.fx.click();
  addPopup(640, 480, '아래 버튼(1·2·3·4)으로 친구 소환! 게이지 100%면 Space=딱!', '#2a7de1', 4.2, 24);
  updateHUD(true);
}
function gameOver(){
  if (state.state !== 'playing') return;
  setState('over');
  Sound.fx.over();
  const isRecord = state.score > state.best;
  if (isRecord){ state.best = state.score; store.set(KEY_BEST, state.best); }
  $('overScore').textContent = state.score;
  $('overWave').textContent = state.wave;
  $('overBest').textContent = state.best;
  $('overRecord').classList.toggle('show', isRecord && state.score > 0);
  showOverlay('overOverlay');
}
function showClear(){
  setState('clear');
  Sound.fx.clear();
  const isRecord = state.score > state.best;
  if (isRecord){ state.best = state.score; store.set(KEY_BEST, state.best); }
  $('clearScore').textContent = state.score;
  $('clearBest').textContent = state.best;
  showOverlay('clearOverlay');
}
function continueEndless(){
  Sound.unlock(); Sound.fx.click();
  hideOverlays();
  state.endless = true;
  setState('playing');
  startWave(state.wave + 1);
}
function togglePause(){
  if (state.state === 'playing'){
    setState('paused'); showOverlay('pauseOverlay'); Sound.fx.click();
  } else if (state.state === 'paused'){
    hideOverlays(); setState('playing'); Sound.fx.click();
  }
}
function updateTitleBest(){ $('titleBest').textContent = state.best; }

/* ============================ 15. 리사이즈 · 입력 · 루프 ============================ */
function resize(){
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  const scale = Math.min(w / W, h / H);
  view.w = w; view.h = h; view.dpr = dpr; view.scale = scale;
  view.ox = (w - W * scale) / 2; view.oy = (h - H * scale) / 2;
}

window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.state === 'playing') togglePause();
});

/* 버튼 클릭 */
function on(id, fn){ const el = $(id); if (el) el.addEventListener('click', e => { e.preventDefault(); Sound.unlock(); fn(e); }); }
on('startBtn', () => startGame());
on('btnSword', () => summon('sword'));
on('btnLaser', () => summon('laser'));
on('btnRocket', () => summon('rocket'));
on('btnWhale', () => summon('whale'));
on('snapBtn', () => trySnap());
on('pauseBtn', () => togglePause());
on('muteBtn', () => toggleMute());
on('resumeBtn', () => togglePause());
on('pauseRestartBtn', () => startGame());
on('retryBtn', () => startGame());
on('clearRestartBtn', () => startGame());
on('endlessBtn', () => continueEndless());

/* 키보드 */
window.addEventListener('keydown', e => {
  const k = e.key;
  if (k === ' ' || k === 'Spacebar') e.preventDefault();
  if (e.repeat) return;
  Sound.unlock();
  if (k === 'm' || k === 'M'){ toggleMute(); return; }
  if (state.state === 'title'){
    if (k === 'Enter' || k === ' ' || k === 'Spacebar') startGame();
    return;
  }
  if (state.state === 'over'){ if (k === 'Enter') startGame(); return; }
  if (state.state === 'clear'){ if (k === 'Enter') continueEndless(); return; }
  if (k === 'p' || k === 'P' || k === 'Escape'){ togglePause(); return; }
  if (state.state !== 'playing') return;
  if (k === '1') summon('sword');
  else if (k === '2') summon('laser');
  else if (k === '3') summon('rocket');
  else if (k === '4') summon('whale');
  else if (k === ' ' || k === 'Spacebar') trySnap();
});

/* 메인 루프 */
let lastTs = 0;
function loop(now){
  const dtRaw = lastTs ? Math.min(0.05, Math.max(0, (now - lastTs) / 1000)) : 0.016;
  lastTs = now;
  if (state.state === 'playing'){
    let total = dtRaw * state.speed;
    let guard = 0;
    while (total > 0.0001 && state.state === 'playing' && guard++ < 14){
      const step = Math.min(total, 1 / 45);
      update(step);
      total -= step;
    }
  }
  updateHUD(false);
  render(now / 1000);
  requestAnimationFrame(loop);
}

/* 디버그/검증용 */
window.__pd = {
  get info(){
    return {
      state: state.state, wave: state.wave, wavePhase: state.wavePhase, waveClock: +state.waveClock.toFixed(2),
      gold: state.gold, gauge: state.gauge, gaugeReady: state.gauge >= 100, score: state.score,
      baseHp: base.hp, enemies: enemies.filter(e => !e.dead).length, units: units.filter(u => !u.dead).length,
      projectiles: projectiles.length, waves: waves.length, snapActive: snapFx.active, muted: Sound.muted,
      best: state.best, endless: state.endless, particles: particles.length
    };
  },
  addGold(n){ state.gold += n; },
  fillGauge(){ state.gauge = 100; },
  setSpeed(m){ state.speed = m; },
  spawn(kind, x){ return spawnEnemy(kind, { x: x == null ? 640 : x, quiet: kind !== 'boss' }); },
  summon(kind){ return summon(kind); },
  snap(){ trySnap(); },
  hurtBase(n){ damageBase(n); },
  wipe(){ for (const e of enemies) killEnemy(e, true); sweepDead(); },
  skipWaveClock(){ state.waveClock = 999; }
};

/* ============================ 16. 부팅 ============================ */
buildBackground();
buildHearts();
resize();
setMuteUI();
updateTitleBest();
updateHUD(true);
requestAnimationFrame(loop);

})();
