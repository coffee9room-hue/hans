/* =========================================================================
   종이왕국 디펜스 v2 (Paper Kingdom Defense — 세로형 슈팅 + 지상 방어)
   준영이 오락실 3호 · 논리 해상도 720×1280 (9:16) · 스케치북 종이 컷아웃 스타일
   - 메인 플레이어: 레이저 스틱맨 (하트 3개, 쓰러지면 게임오버!)
   - 위에서 내려오는 괴물을 자동 연사 레이저로 격추
   - 지상에 착지한 괴물은 칼 스틱맨이 달려가 쓱싹!
   - 로켓은 공중으로 수직·유도 발사 → 콰광! 범위 폭격
   - 고래 물대포(아래→위 물결), 꽃게 지원군, 아빠 손가락 "딱!" 정화
   외부 라이브러리 0개 (캔버스 절차 드로잉 + 표지 PNG 1장 + Web Audio 합성)
   ========================================================================= */
(() => {
'use strict';

/* ============================ 0. 상수 & 유틸 ============================ */
const W = 720, H = 1280;
const GROUND_Y = 1086;     /* 지상 방어 라인 — 캐릭터발 기준선 */
const HORIZON_Y = 950;     /* 잔디 언덕 시작 */
const FIELD_L = 68, FIELD_R = 652; /* 레이저 스틱맨 좌우 이동 범위 */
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
const lerpAngle = (a, b, k) => { let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + d * k; };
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

  /* ---------- BGM (Suno 'Paper Kingdom March' · 80.20초 루프) ---------- */
  const bgm = new Audio('assets/bgm.mp3');
  bgm.loop = true; bgm.volume = 0.35; bgm.preload = 'auto';
  let bgmWanted = false;
  function bgmSync(restart){
    if (!bgmWanted || muted || document.hidden) { try { bgm.pause(); } catch (e) { /* ignore */ } return; }
    if (restart) { try { bgm.currentTime = 0; } catch (e) { /* ignore */ } }
    try { const p = bgm.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
  }
  function bgmSet(on, restart){ bgmWanted = !!on; bgmSync(restart); }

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
    bgmSync(false);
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
    laser(){ osc({ freq: 1500, to: 420, dur: 0.085, type: 'sawtooth', vol: 0.055 }); osc({ freq: 2400, to: 800, dur: 0.055, type: 'square', vol: 0.028 }); },
    laserBig(){ osc({ freq: 900, to: 180, dur: 0.13, type: 'sawtooth', vol: 0.085 }); osc({ freq: 1900, to: 420, dur: 0.1, type: 'square', vol: 0.04 }); },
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

  return { unlock, toggle, setMuted, get muted(){ return muted; }, fx, bgm, bgmSet, bgmSync };
})();

/* ============================ 2. 게임 데이터 ============================ */
/* 레이저 스틱맨 업그레이드 (웨이브 보상) */
const LASER_LV = [
  null,
  { name: '기본 레이저', beams: 1, dmg: 10, cd: 0.30, pierce: 0, color: '#3fe3ff' },
  { name: '2연발 레이저', beams: 2, dmg: 10, cd: 0.26, pierce: 0, color: '#45e8ff' },
  { name: '슈퍼 광선', beams: 1, dmg: 26, cd: 0.24, pierce: 3, color: '#ffe14d' }
];
const ENEMY_DEF = {
  /* vy: 하늘에서 내려오는 속도(px/s) · gSpeed: 지상 이동 · reach: 지상 수비수 공격 거리 · contact: 레이저 스틱맨과 부딪히는 거리 */
  jelly:  { hp: 50,  h: 56,  vy: [104, 134], sway: 28, swaySpd: 1.6, gSpeed: 88,  score: 10,  gold: 4,   gauge: 7,   dmgDef: 8,  atkDef: 0.9,  reach: 78,  contact: 44 },
  bee:    { hp: 34,  h: 46,  vy: [168, 212], sway: 66, swaySpd: 3.4, gSpeed: 108, score: 15,  gold: 5,   gauge: 10,  dmgDef: 6,  atkDef: 0.7,  reach: 66,  contact: 40 },
  pacman: { hp: 800, h: 162, vy: [40, 44],   sway: 20, swaySpd: 0.9, gSpeed: 48,  score: 180, gold: 40,  gauge: 35,  dmgDef: 22, atkDef: 1.05, reach: 104, contact: 100 },
  boss:   { hp: 2400, h: 236, vy: [26, 28],  sway: 12, swaySpd: 0.7, gSpeed: 36,  score: 600, gold: 150, gauge: 100, dmgDef: 34, atkDef: 1.3,  reach: 132, contact: 128 }
};
const ENEMY_SCALE = { jelly: 1.15, bee: 1.0, pacman: 0.95, boss: 0.92 };
const JELLY_COLORS = ['#ff9ccf', '#b79bff', '#7fe0d0', '#b6e86b', '#ffe066', '#ffb07c'];
const UNIT_COST = { rocket: 55, sword: 50, whale: 150 };
const SWORD_HOMES = [176, 544, 296, 424];
const CRAB_HOMES = [636, 86];
const KIND_BTN = { rocket: 'btnRocket', sword: 'btnSword', whale: 'btnWhale' };

/* ============================ 3. 상태 ============================ */
const state = {
  state: 'title', wave: 1, waveClock: 0, wavePhase: 'idle', intermission: 0,
  gold: 100, goldTimer: 0, score: 0, gauge: 0, gaugeWasFull: false,
  time: 0, speed: 1, endless: false, laserLv: 1, laserBonus: 0,
  best: Number(store.get(KEY_BEST, 0)) || 0
};
const player = {
  x: W / 2, targetX: W / 2, y: GROUND_Y, hearts: 3, maxHearts: 3,
  invuln: 0, hurtFlash: 0, slowTimer: 0, fireCd: 0.4, muzzle: 0, t: 0, aimAng: -Math.PI / 2,
  moving: false, walkDir: 1, targetId: 0
};
let queue = [];
let enemies = [], defenders = [], whales = [], projectiles = [], bossShots = [], waterwaves = [], particles = [], popups = [];
let nextId = 1;
let snapFx = { active: false, t: 0, snapped: false };
const fxState = { flash: 0, shake: 0, snapText: 0, ring: [] };
const view = { scale: 1, ox: 0, oy: 0, w: 0, h: 0, dpr: 1, stageW: 0, stageH: 0 };

function freshStats(){
  return { kills: 0, by: { laser: 0, sword: 0, crab: 0, rocket: 0, water: 0, snap: 0, crash: 0 }, shots: 0, rocketLaunches: 0, landings: 0, playerHits: 0, snapCount: 0, swordAttacks: 0 };
}
let stats = freshStats();

/* DOM */
const app = $('app');
const stage = $('stage');
const canvas = $('game');
const ctx = canvas.getContext('2d');

/* ============================ 4. 배경 프리렌더 (세로 720×1280) ============================ */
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
  g.beginPath(); g.arc(-72, 8, 30, Math.PI * 0.95, Math.PI * 1.75); g.stroke();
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
function drawBushRow(g, centerX, baseY, s){
  g.save();
  g.fillStyle = '#4fa53d';
  g.strokeStyle = 'rgba(35,90,30,.55)'; g.lineWidth = 4; g.lineJoin = 'round';
  const blobs = [[-120, 12, 52], [-70, -8, 58], [-10, 4, 64], [48, -4, 56], [104, 14, 46]];
  g.beginPath();
  for (const b of blobs){ g.moveTo(centerX + (b[0] + b[2]) * s, baseY + b[1] * s * 0.4); g.ellipse(centerX + b[0] * s, baseY + b[1] * s * 0.4, b[2] * s, b[2] * s * 0.72, 0, 0, TAU); }
  g.fill();
  for (const b of blobs){ g.beginPath(); g.ellipse(centerX + b[0] * s, baseY + b[1] * s * 0.4, b[2] * s, b[2] * s * 0.72, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); }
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

  /* 스케치북 종이 배경 (세로) */
  const S = 1.5;
  const pc = document.createElement('canvas'); pc.width = W * S; pc.height = H * S;
  const g = pc.getContext('2d'); g.scale(S, S);
  const rng = mulberry32(20270102);

  g.save();
  g.shadowColor = 'rgba(40, 20, 0, .45)'; g.shadowBlur = 22; g.shadowOffsetY = 8;
  g.fillStyle = '#fffdf3';
  g.beginPath(); rr(g, 5, 5, W - 10, H - 12, 24); g.fill();
  g.restore();

  g.save();
  g.beginPath(); rr(g, 5, 5, W - 10, H - 12, 24); g.clip();

  /* 하늘 (위 → 지평선) */
  let gr = g.createLinearGradient(0, 0, 0, HORIZON_Y);
  gr.addColorStop(0, '#8ccdf4'); gr.addColorStop(0.55, '#bfe8fb'); gr.addColorStop(1, '#eefaff');
  g.fillStyle = gr; g.fillRect(0, 0, W, HORIZON_Y + 12);
  for (let i = 0; i < 560; i++){
    const x = rng() * W, y = rng() * HORIZON_Y, l = 24 + rng() * 64, a = -0.55 + rng() * 0.25;
    g.strokeStyle = `rgba(${(80 + rng() * 60) | 0},${(150 + rng() * 50) | 0},220,${(0.03 + rng() * 0.04).toFixed(3)})`;
    g.lineWidth = 2 + rng() * 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  /* 해 */
  g.save(); g.translate(588, 168);
  g.strokeStyle = 'rgba(255,205,60,.55)'; g.lineWidth = 6; g.lineCap = 'round';
  for (let i = 0; i < 12; i++){
    const a = i * TAU / 12 + 0.12, r1 = 64, r2 = 84 + (i % 2) * 14;
    g.beginPath(); g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); g.stroke();
  }
  g.fillStyle = '#ffe98a'; g.strokeStyle = 'rgba(230,170,30,.7)'; g.lineWidth = 4;
  g.beginPath(); g.arc(0, 0, 46, 0, TAU); g.fill(); g.stroke();
  g.restore();

  /* 구름 */
  drawCloud(g, 148, 306, 1.0); drawCloud(g, 548, 470, 0.8); drawCloud(g, 188, 640, 0.58);
  drawCloud(g, 508, 800, 0.88); drawCloud(g, 168, 884, 0.48);

  /* 먼 바다 (지평선 너머) */
  gr = g.createLinearGradient(0, 868, 0, 962);
  gr.addColorStop(0, '#9bdcf6'); gr.addColorStop(1, '#5cb5e6');
  g.fillStyle = gr; g.fillRect(0, 868, W, 96);
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3.2; g.lineCap = 'round';
  for (let i = 0; i < 22; i++){
    const x = 16 + rng() * (W - 50), y = 882 + rng() * 64, wl = 16 + rng() * 28;
    g.beginPath(); g.moveTo(x - wl / 2, y); g.quadraticCurveTo(x - wl / 4, y - 6, x, y); g.quadraticCurveTo(x + wl / 4, y + 6, x + wl / 2, y); g.stroke();
  }
  for (let i = 0; i < 70; i++){
    const x = rng() * W, y = 874 + rng() * 70, l = 14 + rng() * 28;
    g.strokeStyle = `rgba(30,120,190,${(0.05 + rng() * 0.06).toFixed(3)})`; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + 1); g.stroke();
  }

  /* 잔디 언덕 (지상) */
  g.beginPath();
  g.moveTo(0, HORIZON_Y);
  g.bezierCurveTo(140, HORIZON_Y - 16, 260, HORIZON_Y + 10, 380, HORIZON_Y - 4);
  g.bezierCurveTo(520, HORIZON_Y - 18, 620, HORIZON_Y + 6, W, HORIZON_Y - 10);
  g.lineTo(W, H); g.lineTo(0, H); g.closePath();
  gr = g.createLinearGradient(0, HORIZON_Y - 10, 0, H);
  gr.addColorStop(0, '#b7e57e'); gr.addColorStop(0.45, '#8fd45c'); gr.addColorStop(1, '#69bd49');
  g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(70,130,50,.5)'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(0, HORIZON_Y); g.bezierCurveTo(140, HORIZON_Y - 16, 260, HORIZON_Y + 10, 380, HORIZON_Y - 4); g.bezierCurveTo(520, HORIZON_Y - 18, 620, HORIZON_Y + 6, W, HORIZON_Y - 10); g.stroke();

  g.save(); g.beginPath(); g.moveTo(0, HORIZON_Y); g.lineTo(W, HORIZON_Y - 10); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.clip();
  for (let i = 0; i < 560; i++){
    const x = rng() * W, y = HORIZON_Y - 10 + rng() * (H - HORIZON_Y + 10), l = 14 + rng() * 30, a = -0.95 + rng() * 0.3;
    g.strokeStyle = `rgba(${rng() < .5 ? '60,130,45' : '220,250,160'},${(0.06 + rng() * 0.08).toFixed(3)})`;
    g.lineWidth = 2 + rng() * 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  gr = g.createRadialGradient(W / 2, GROUND_Y - 30, 60, W / 2, GROUND_Y - 30, 520);
  gr.addColorStop(0, 'rgba(232,250,180,.56)'); gr.addColorStop(1, 'rgba(232,250,180,0)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(W / 2, GROUND_Y - 20, 640, 110, 0, 0, TAU); g.fill();
  g.restore();

  /* 지상 방어선 — 노란 마스킹 테이프 라인 */
  g.save();
  g.strokeStyle = 'rgba(255,226,110,.88)'; g.lineWidth = 20; g.setLineDash([48, 22]);
  g.beginPath(); g.moveTo(-10, GROUND_Y + 14); g.lineTo(W + 10, GROUND_Y + 14); g.stroke();
  g.setLineDash([]);
  g.strokeStyle = 'rgba(180,148,40,.42)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, GROUND_Y + 4); g.lineTo(W, GROUND_Y + 4); g.moveTo(0, GROUND_Y + 24); g.lineTo(W, GROUND_Y + 24); g.stroke();
  g.restore();

  drawBushRow(g, 140, HORIZON_Y + 10, 0.88);
  drawBushRow(g, 600, HORIZON_Y + 12, 0.82);

  /* 풀 포기 */
  for (let i = 0; i < 64; i++){
    const x = rng() * W, y = HORIZON_Y + 26 + rng() * (H - HORIZON_Y - 70);
    g.strokeStyle = 'rgba(52,120,40,.5)'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - 6, y - 10, x - 9, y - 16); g.moveTo(x, y); g.quadraticCurveTo(x + 1, y - 12, x + 2, y - 19); g.moveTo(x, y); g.quadraticCurveTo(x + 7, y - 9, x + 11, y - 14); g.stroke();
  }
  /* 꽃 */
  const fcols = ['#ff8fb5', '#ffe066', '#ffffff', '#c6a8ff', '#ffb07c'];
  for (let i = 0; i < 34; i++){
    drawFlower(g, 24 + rng() * (W - 48), GROUND_Y + 46 + rng() * (H - GROUND_Y - 96), 5 + rng() * 3.4, fcols[i % fcols.length]);
  }
  for (let i = 0; i < 12; i++){
    drawFlower(g, 24 + rng() * (W - 48), HORIZON_Y + 22 + rng() * 90, 4 + rng() * 2, fcols[(i + 2) % fcols.length]);
  }

  /* 종이 질감 + 가장자리 어둡게 */
  for (let i = 0; i < 2600; i++){
    g.fillStyle = `rgba(120, 95, 60, ${(0.02 + rng() * 0.04).toFixed(3)})`;
    g.fillRect(rng() * W, rng() * H, 1.6, 1.6);
  }
  gr = g.createRadialGradient(W / 2, H / 2, 340, W / 2, H / 2, 840);
  gr.addColorStop(0, 'rgba(120,80,20,0)'); gr.addColorStop(1, 'rgba(110,70,20,.16)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.restore();

  g.strokeStyle = 'rgba(120, 90, 50, .5)'; g.lineWidth = 3;
  g.beginPath(); rr(g, 5, 5, W - 10, H - 12, 24); g.stroke();

  const tape = (x, y, r) => {
    g.save(); g.translate(x, y); g.rotate(r);
    g.fillStyle = 'rgba(255, 228, 115, .82)'; g.strokeStyle = 'rgba(180, 148, 40, .55)'; g.lineWidth = 2;
    g.beginPath(); g.rect(-48, -14, 96, 28); g.fill(); g.stroke();
    g.restore();
  };
  tape(56, 40, -0.62); tape(W - 56, 40, 0.62); tape(56, H - 44, 0.62); tape(W - 56, H - 44, -0.62);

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
/* 6-1. ⚔️ 칼 스틱맨 (지상 수비수) */
function drawSwordman(c, d){
  const t = d.t;
  const moving = d.moving;
  const walkP = t * 13;
  const bob = moving ? Math.abs(Math.sin(walkP)) * 3 : Math.sin(t * 2.3 + d.seed) * 1.3;
  const lunge = d.atkAnim > 0 ? Math.sin(d.atkAnim * Math.PI) * 10 : 0;
  c.save();
  c.translate(lunge * d.face, 0);
  const hipY = -42 - bob * 0.2, shoulderY = -70 - bob * 0.3, headY = -92 - bob * 0.3;
  const sw = moving ? Math.sin(walkP) * 11 : 2.5;

  /* 다리 */
  outlineStroke(c, g => { g.moveTo(-3, hipY); g.lineTo(-13 - sw, -2 - (moving ? Math.max(0, Math.sin(walkP)) * 5 : 0)); }, '#33292a', 5, 4);
  outlineStroke(c, g => { g.moveTo(3, hipY); g.lineTo(13 + sw, -2 - (moving ? Math.max(0, -Math.sin(walkP)) * 5 : 0)); }, '#33292a', 5, 4);
  /* 몸통 */
  outlineStroke(c, g => { g.moveTo(0, hipY); g.lineTo(0, shoulderY + 4); }, '#33292a', 5, 4);

  /* 구명조끼 (주황 — 칼 스틱맨) */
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
  c.beginPath(); c.arc(-5 * d.face, headY - 2, 2.3, 0, TAU); c.arc(6 * d.face, headY - 2, 2.3, 0, TAU); c.fill();
  c.strokeStyle = '#3d3129'; c.lineWidth = 2.4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-10, headY - 8); c.lineTo(-2, headY - 5); c.moveTo(11, headY - 8); c.lineTo(3, headY - 5); c.stroke();
  if (d.atkAnim > 0.3){
    c.fillStyle = '#7a2a3a'; c.beginPath(); c.arc(0.5, headY + 6.5, 4.2, 0, TAU); c.fill();
  } else {
    c.beginPath(); c.arc(0.5, headY + 3.5, 5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  }
  c.fillStyle = 'rgba(255,120,130,.35)';
  c.beginPath(); c.ellipse(-11, headY + 3, 3.6, 2.4, 0, 0, TAU); c.ellipse(11.5, headY + 3, 3.6, 2.4, 0, 0, TAU); c.fill();

  /* 칼 팔 — 바라보는 방향(d.face)으로 미러 */
  c.save();
  c.scale(d.face, 1);
  const sh = { x: 6, y: shoulderY };
  const atk = d.atkAnim;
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
  c.restore();
  c.restore();
}

/* 6-2. 🦀 꽃게 지원군 */
function drawCrab(c, d){
  const t = d.t;
  const moving = d.moving;
  const bob = Math.abs(Math.sin(t * (moving ? 11 : 3) + d.seed)) * (moving ? 3 : 1.5);
  const lunge = d.atkAnim > 0 ? Math.sin(d.atkAnim * Math.PI) * 8 : 0;
  c.save();
  c.translate(lunge * d.face, -bob);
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
  const snap = d.atkAnim > 0 ? Math.sin(d.atkAnim * Math.PI) : 0;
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
    c.fillStyle = '#2b1a12'; c.beginPath(); c.arc(s * 12 + d.face * 2, -65, 3.4, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 12 + d.face * 2 + 1, -66.4, 1.3, 0, TAU); c.fill();
  }
  /* 입 */
  c.strokeStyle = '#7a2c14'; c.lineWidth = 2.6; c.lineCap = 'round';
  c.beginPath(); c.arc(0, -24, 5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  c.restore();
}

/* 6-3. 🐳 고래 물대포 */
function drawWhale(c, x, y, t, seed, firing){
  const bob = Math.sin(t * 1.7 + seed) * 6;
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

/* 6-4. 🔫 레이저 스틱맨 (메인 플레이어) */
function drawLaserHero(c, p){
  const t = p.t;
  const moving = p.moving;
  const walkP = t * 14;
  const bob = moving ? Math.abs(Math.sin(walkP)) * 3 : Math.sin(t * 2.3) * 1.2;
  const blink = p.invuln > 0 && (Math.floor(p.invuln * 16) % 2 === 0);
  c.save();
  if (blink) c.globalAlpha = 0.4;
  const hipY = -42 - bob * 0.2, shoulderY = -70 - bob * 0.3, headY = -92 - bob * 0.3;
  const sw = moving ? Math.sin(walkP) * 11 : 2.5;

  /* 다리 */
  outlineStroke(c, g => { g.moveTo(-3, hipY); g.lineTo(-13 - sw, -2 - (moving ? Math.max(0, Math.sin(walkP)) * 5 : 0)); }, '#33292a', 5, 4);
  outlineStroke(c, g => { g.moveTo(3, hipY); g.lineTo(13 + sw, -2 - (moving ? Math.max(0, -Math.sin(walkP)) * 5 : 0)); }, '#33292a', 5, 4);
  outlineStroke(c, g => { g.moveTo(0, hipY); g.lineTo(0, shoulderY + 4); }, '#33292a', 5, 4);

  /* 레이저 수트 (하늘색) */
  shape(c, g => rr(g, -16, shoulderY - 8, 32, 40, 10), '#39bdf2', '#164a63', 3, 5);
  c.save();
  c.strokeStyle = '#e8fbff'; c.lineWidth = 3.2; c.lineCap = 'butt';
  c.beginPath(); c.moveTo(-14, shoulderY + 2); c.lineTo(14, shoulderY + 2); c.moveTo(-14, shoulderY + 13); c.lineTo(14, shoulderY + 13); c.stroke();
  c.strokeStyle = '#164a63'; c.lineWidth = 1.8;
  c.beginPath(); c.moveTo(0, shoulderY - 7); c.lineTo(0, shoulderY + 31); c.stroke();
  c.restore();

  /* 머리 */
  shape(c, g => g.arc(0, headY, 15, 0, TAU), '#fffaf0', '#3d3129', 3.2, 5);
  /* 레이저 고글 */
  shape(c, g => rr(g, -12.5, headY - 8, 25, 10.5, 5), '#8ff1ff', '#164a63', 2.4, 3);
  c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-8, headY - 4.6); c.lineTo(0.5, headY - 4.6); c.stroke();
  /* 입 */
  c.strokeStyle = '#3d3129'; c.lineWidth = 2.4; c.lineCap = 'round';
  if (p.hurtFlash > 0.2){
    c.fillStyle = '#7a2a3a'; c.beginPath(); c.ellipse(0.5, headY + 6.5, 4, 3.4, 0, 0, TAU); c.fill();
  } else {
    c.beginPath(); c.arc(0.5, headY + 3, 4.6, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  }
  c.fillStyle = 'rgba(255,120,130,.32)';
  c.beginPath(); c.ellipse(-11, headY + 4, 3.3, 2.2, 0, 0, TAU); c.ellipse(11.5, headY + 4, 3.3, 2.2, 0, 0, TAU); c.fill();

  /* 레이저 총 팔 — aimAng 방향으로 회전 */
  c.save();
  c.translate(3, shoulderY - 4);
  c.rotate(p.aimAng);
  outlineStroke(c, g => { g.moveTo(0, 0); g.lineTo(26, 0); }, '#33292a', 5, 4);
  shape(c, g => rr(g, 16, -11, 46, 21, 7), '#77828f', '#232a33', 3, 5);
  shape(c, g => rr(g, 24, -7.5, 22, 5, 2.5), '#4a5562', '#232a33', 1.6, 0);
  shape(c, g => rr(g, 58, -7.5, 22, 14, 5), '#ffb43d', '#232a33', 2.8, 4);
  shape(c, g => rr(g, 24, 8, 15, 20, 5), '#5a6572', '#232a33', 2.6, 4);
  /* 에너지 코어 */
  const glow = clamp(p.muzzle * 1.2 + 0.35, 0, 1);
  c.save();
  c.shadowColor = '#41e4ff'; c.shadowBlur = 14 * glow;
  c.fillStyle = `rgb(${(120 + glow * 135) | 0},240,255)`;
  c.beginPath(); c.arc(36, -1.5, 5.2, 0, TAU); c.fill();
  c.beginPath(); c.arc(68, -0.5, 3.6, 0, TAU); c.fill();
  c.restore();
  if (p.muzzle > 0.3){
    c.save(); c.globalAlpha = clamp((p.muzzle - 0.3) / 0.5, 0, 1);
    c.translate(88, 0);
    starPath(c, 0, 0, 22, 8.5, 5); c.fillStyle = '#7ff0ff'; c.fill();
    starPath(c, 0, 0, 11, 4.6, 5); c.fillStyle = '#ffffff'; c.fill();
    c.restore();
  }
  /* 손 */
  shape(c, g => g.arc(27, 0, 6.5, 0, TAU), '#fffaf0', '#3d3129', 2.6, 4);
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
  c.translate(atk * 16, -bounce);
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
/* 보스 3종 진짜 종이 오리기 스프라이트 (준영이 영상 기반! + 정면 아래 필살기 전용 포즈!) */
const BOSS_IMGS = {
  pink: Object.assign(new Image(), { src: 'assets/boss_pink.png?v=30' }),
  pacman: Object.assign(new Image(), { src: 'assets/boss_pacman.png?v=30' }),
  zombie: Object.assign(new Image(), { src: 'assets/boss_zombie.png?v=30' })
};
const BOSS_ULT_IMGS = {
  pink: Object.assign(new Image(), { src: 'assets/boss_pink_ult.png?v=31' }),
  pacman: Object.assign(new Image(), { src: 'assets/boss_pacman_ult.png?v=30' }),
  zombie: Object.assign(new Image(), { src: 'assets/boss_zombie_ult.png?v=30' })
};
const BOSS_NAMES = {
  pink: '👑 핑크 뿔 대장',
  pacman: '👑 왕이빨 팩맨 대장',
  zombie: '👑 초록 거대 좀비'
};
const BOSS_WIDTHS = { pink: 325, pacman: 262, zombie: 325 };
const BOSS_ULT_COLOR = { pink: '#92400e', pacman: '#a855f7', zombie: '#22c55e' };
function pickBossVariant(w){
  const list = ['pink', 'pacman', 'zombie'];
  return list[(Math.max(1, w) - 1) % list.length];
}
function drawBoss(c, e){
  const t = e.t;
  const roar = e.roarAnim || 0;
  const atk = e.attackAnim || 0;
  const ult = (e.ultTimer || 0) > 0;
  const lunge = atk > 0 ? Math.sin(atk * Math.PI) * 20 : 0;
  const bob = Math.sin(t * 2.4) * 6;
  const scaleAll = 1 + roar * 0.06 + (ult ? 0.09 : 0) + Math.sin(t * 3.0) * 0.025;
  const variant = e.variant || 'pink';
  const img = (ult && BOSS_ULT_IMGS[variant] && BOSS_ULT_IMGS[variant].complete && BOSS_ULT_IMGS[variant].naturalWidth > 0)
    ? BOSS_ULT_IMGS[variant]
    : (BOSS_IMGS[variant] || BOSS_IMGS.pink);
  c.save();
  c.translate(lunge, bob);
  c.scale(scaleAll, scaleAll);
  if (ult){
    c.shadowColor = BOSS_ULT_COLOR[variant] || '#ff5722';
    c.shadowBlur = 28;
  }
  if (img && img.complete && img.naturalWidth > 0){
    const dw = BOSS_WIDTHS[variant] || 300;
    const dh = dw * (img.naturalHeight / img.naturalWidth);
    c.drawImage(img, -dw / 2, -dh + 14, dw, dh);
  }
  c.restore();
}

/* ============================ 8. 적/투사체/이펙트 드로잉 ============================ */
function drawEnemy(c, e){
  const s = e.scale;
  if (e.mode === 'air'){
    /* 착지 예고 그림자 — 내려올수록 진해짐 */
    const k = clamp(1 - (GROUND_Y - e.y) / 1100, 0, 1);
    c.save(); c.globalAlpha = 0.08 + k * 0.2; c.fillStyle = '#2f2410';
    const rx = (e.kind === 'boss' ? 70 : e.kind === 'pacman' ? 52 : 20) * (0.7 + k * 0.5);
    c.beginPath(); c.ellipse(e.x, GROUND_Y + 4, rx, rx * 0.3, 0, 0, TAU); c.fill(); c.restore();
  }
  c.save();
  c.translate(e.x, e.y);
  c.save(); c.scale(e.face < 0 ? -s : s, s);
  if (e.kind === 'jelly') drawJelly(c, e);
  else if (e.kind === 'bee'){ c.translate(0, -20); drawBee(c, e); }
  else if (e.kind === 'pacman') drawPacman(c, e);
  else if (e.kind === 'boss') drawBoss(c, e);
  c.restore();
  if (e.hitFlash > 0){
    const b = enemyBox(e);
    c.save(); c.globalAlpha = e.hitFlash * 0.34; c.fillStyle = '#ffffff';
    c.beginPath(); rr(c, b.l - e.x + 12, b.t - e.y + 10, (b.r - b.l) - 24, (b.b - b.t) - 16, 26); c.fill(); c.restore();
  }
  if ((e.kind === 'jelly' || e.kind === 'pacman') && e.hp < e.maxHp){
    /* drawEnemy 안은 translate(e.x, e.y)된 로컬 좌표 → 머리 위에 체력 바 */
    const top = e.kind === 'pacman' ? -164 * s : -56 * s;
    drawBar(c, 0, top - 16, e.kind === 'pacman' ? 130 : 46, 9, e.hp / e.maxHp, '#ff5f8e');
  }
  c.restore();
}

function drawBeam(c, p){
  const d = Math.hypot(p.vx, p.vy) || 1;
  const ux = p.vx / d, uy = p.vy / d;
  const len = p.len || 54;
  const tx = p.x - ux * len, ty = p.y - uy * len;
  c.save();
  c.lineCap = 'round';
  if (p.super){
    c.strokeStyle = 'rgba(255, 190, 40, .45)'; c.lineWidth = 22;
    c.beginPath(); c.moveTo(tx, ty); c.lineTo(p.x, p.y); c.stroke();
    c.strokeStyle = 'rgba(255, 230, 90, .95)'; c.lineWidth = 12;
    c.beginPath(); c.moveTo(tx, ty); c.lineTo(p.x, p.y); c.stroke();
    c.strokeStyle = '#ffffff'; c.lineWidth = 5.5;
    c.beginPath(); c.moveTo(tx, ty); c.lineTo(p.x, p.y); c.stroke();
    c.fillStyle = '#fffbe0'; c.beginPath(); c.arc(p.x, p.y, 10, 0, TAU); c.fill();
  } else {
    c.strokeStyle = 'rgba(60, 220, 255, .45)'; c.lineWidth = 11;
    c.beginPath(); c.moveTo(tx, ty); c.lineTo(p.x, p.y); c.stroke();
    c.strokeStyle = '#33d6ff'; c.lineWidth = 5.5;
    c.beginPath(); c.moveTo(tx, ty); c.lineTo(p.x, p.y); c.stroke();
    c.strokeStyle = '#f2ffff'; c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(p.x - ux * len * 0.7, p.y - uy * len * 0.7); c.lineTo(p.x, p.y); c.stroke();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(p.x, p.y, 5.5, 0, TAU); c.fill();
  }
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

/* 🐳 고래 물결 — 지상에서 하늘 위로 솟구치는 물벽 */
function drawWaterWall(c, w){
  const top = w.y - 120, bot = w.y + 66;
  if (bot < -90 || top > GROUND_Y + 100) return;
  c.save();
  /* 물벽 본체 (아래로 갈수록 투명) */
  const g = c.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, 'rgba(214,245,255,.97)');
  g.addColorStop(0.34, 'rgba(126,208,249,.93)');
  g.addColorStop(0.78, 'rgba(62,156,228,.7)');
  g.addColorStop(1, 'rgba(56,150,225,0)');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-30, bot);
  c.lineTo(-30, top + 30);
  for (let x = -30; x <= W + 60; x += 90){
    const yy = top + 30 + Math.sin(x * 0.017 + w.t * 9) * 10;
    c.quadraticCurveTo(x + 45, yy - 56, x + 90, yy);
  }
  c.lineTo(W + 60, bot); c.closePath(); c.fill();
  /* 하얀 거품 마루 (스캘럽 파도) */
  c.strokeStyle = 'rgba(255,255,255,.97)'; c.lineWidth = 11; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath();
  let first = true;
  for (let x = -30; x <= W + 60; x += 90){
    const yy = top + 30 + Math.sin(x * 0.017 + w.t * 9) * 10;
    if (first){ c.moveTo(x, yy); first = false; } else c.quadraticCurveTo(x - 45, yy - 56, x, yy);
  }
  c.stroke();
  /* 안쪽 물결 두 줄 */
  c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 5;
  for (let k = 1; k <= 2; k++){
    c.beginPath();
    let f = true;
    for (let x = -30; x <= W + 60; x += 90){
      const yy = top + 46 + k * 24 + Math.sin(x * 0.017 + w.t * 9 + k) * 8;
      if (f){ c.moveTo(x, yy); f = false; } else c.quadraticCurveTo(x - 45, yy + 18, x, yy);
    }
    c.stroke();
  }
  /* 물방울·거품 */
  c.fillStyle = 'rgba(255,255,255,.9)';
  for (let i = 0; i < 16; i++){
    const bx = (i * 53 + w.t * 320) % (W + 44) - 22;
    const by = top + 26 + (i % 4) * 24 + Math.sin(w.t * 11 + i) * 7;
    c.beginPath(); c.arc(bx, by, 6 + (i % 3) * 3, 0, TAU); c.fill();
  }
  /* 물결 위로 점프하는 물고기 2마리 */
  for (let k = 0; k < 2; k++){
    const fx = ((k * 330 + w.t * 460 + 120) % (W + 80)) - 40;
    const fy = top - 14 + k * 22 + Math.sin(w.t * 14 + k * 2) * 9;
    c.save(); c.translate(fx, fy); c.rotate(k ? 0.25 : -0.3); c.scale(k ? -1 : 1, 1);
    shape(c, g2 => { g2.moveTo(-18, 0); g2.lineTo(-34, -12); g2.lineTo(-34, 12); g2.closePath(); }, '#8fd0f5', '#2a6a9a', 2.6, 4);
    shape(c, g2 => g2.ellipse(0, 0, 21, 12, 0, 0, TAU), '#8fd0f5', '#2a6a9a', 2.6, 4);
    c.fillStyle = '#123'; c.beginPath(); c.arc(9, -2, 2.4, 0, TAU); c.fill();
    c.restore();
  }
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
function drawAllyHp(c, d){
  if (d.down || d.hp >= d.maxHp) return;
  const r = d.hp / d.maxHp;
  const col = r > 0.5 ? '#6fd45a' : (r > 0.25 ? '#ffb62e' : '#ff5a5a');
  if (d.kind === 'crab') drawBar(c, d.x, GROUND_Y - 88, 46, 8, r, col);
  else drawBar(c, d.x, GROUND_Y - 118, 48, 9, r, col);
}
function drawBossBars(c){
  const pac = enemies.find(e => !e.dead && e.kind === 'pacman');
  const boss = enemies.find(e => !e.dead && e.kind === 'boss');
  let y = 100;
  if (pac){
    drawBar(c, W / 2, y + 9, 420, 21, pac.hp / pac.maxHp, '#8a7bd8');
    c.save(); c.font = `900 16px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = '#ffffff'; c.strokeText('왕이빨 팩맨', W / 2, y + 10);
    c.fillStyle = '#3b2a20'; c.fillText('왕이빨 팩맨', W / 2, y + 10); c.restore();
    y += 30;
  }
  if (boss){
    drawBar(c, W / 2, y + 13, 590, 28, boss.hp / boss.maxHp, '#ff5f9e');
    const bName = BOSS_NAMES[boss.variant || 'pink'] || '👑 핑크 뿔 대장';
    c.save(); c.font = `900 18px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = '#ffffff'; c.strokeText(bName, W / 2, y + 14);
    c.fillStyle = '#7a2545'; c.fillText(bName, W / 2, y + 14); c.restore();
  }
}

/* ============================ 9. 파티클 / 팝업 ============================ */
function spawnParticle(o){
  const life = o.life || 0.6;
  particles.push(Object.assign({ x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, rot: 0, vr: 0, size: 6, color: '#fff', life, maxLife: life }, o));
  if (particles.length > 560) particles.splice(0, particles.length - 560);
}
function spawnPuff(x, y, n, color){
  for (let i = 0; i < n; i++){
    const a = rand(TAU), sp = rand(40, 150);
    spawnParticle({ type: 'puff', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, g: 60, drag: 2.4, size: rand(5, 12), color, life: rand(0.3, 0.55) });
  }
}
function spawnSpark(x, y, sp){
  const a = rand(TAU);
  spawnParticle({ type: 'spark', x, y, vx: Math.cos(a) * rand(0.3, 1) * (sp || 120), vy: Math.sin(a) * rand(0.3, 1) * (sp || 120) - 30, g: 120, drag: 1.5, rot: rand(TAU), vr: rand(-8, 8), size: rand(5, 10), color: pick(['#ffe066', '#fff3b0', '#ffd23e']), life: rand(0.35, 0.6) });
}
function spawnSlash(x, y){
  spawnParticle({ type: 'slash', x, y, vx: 60, vy: 0, size: 46, color: '#ffffff', life: 0.22 });
}
function spawnRing(x, y, color){
  spawnParticle({ type: 'ring', x, y, size: 22, grow: 520, color, life: 0.5 });
}
function spawnBoom(x, y, maxR){
  const R = maxR || 130;
  particles.push({ type: 'boom', x, y, vx: 0, vy: 0, g: 0, drag: 0, rot: 0, vr: 0, size: 20, maxR: R, life: 0.42, maxLife: 0.42, color: '#ffb02e' });
  for (let i = 0; i < 14; i++){
    const a = rand(TAU), sp = rand(140, 420) * (R / 130);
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

/* ============================ 10. 스냅(딱!) 연출 드로잉 (세로형) ============================ */
function drawSnapHand(c, st){
  if (st > 1.45) return;
  const bx = 484, by = 410;
  let ox = 0, oy = 0;
  if (st < 0.36){
    const p = clamp(st / 0.36, 0, 1);
    const e = easeOutBack(p);
    oy = lerp(-820, 0, e); ox = lerp(240, 0, e);
  } else if (st >= 0.82){
    const p = clamp((st - 0.82) / 0.55, 0, 1);
    const e = p * p;
    oy = lerp(0, -1000, e); ox = lerp(0, 180, e);
  }
  const snapK = clamp((st - 0.26) / (SNAP_MOMENT - 0.26), 0, 1);
  const snapped = st >= SNAP_MOMENT;
  const flick = snapped ? Math.max(0, 1 - (st - SNAP_MOMENT) / 0.16) : 0;
  const skin = '#ffd9b8', line = '#8a4b2b';

  c.save();
  c.translate(bx + ox, by + oy);
  c.scale(1.12, 1.12);
  c.rotate(-0.36 + snapK * 0.16 + flick * 0.1);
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
  /* 엄지 */
  const thRot = lerp(-0.45, 1.72, snapK) - flick * 0.22;
  c.save();
  c.translate(58, 26);
  c.rotate(thRot);
  shape(c, g => rr(g, -20, -20, 112, 40, 20), skin, line, 4.2, 8);
  shape(c, g => rr(g, 64, -10, 22, 20, 8), '#ffe9d6', line, 2.8, 0);
  c.restore();
  /* 검지 */
  c.save();
  c.translate(-28, 92);
  c.rotate(lerp(0.03, 1.0, snapK) - flick * 0.1);
  const fl = lerp(154, 102, snapK);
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
      const r = 130 + i * 50 + p * 96;
      c.beginPath(); c.arc(bx + ox + 44, by + oy + 34, r, -0.8 + i * 0.12, 0.1 + i * 0.12); c.stroke();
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
    const grd = c.createRadialGradient(400, 600, 140, 400, 600, 1000);
    grd.addColorStop(0, 'rgba(255,240,170,0)');
    grd.addColorStop(1, `rgba(120,70,10,${(0.36 * k).toFixed(3)})`);
    c.fillStyle = grd; c.fillRect(0, 0, W, H);
    if (st >= SNAP_MOMENT){
      const p = (st - SNAP_MOMENT);
      for (let i = 0; i < 8; i++){
        const d = defsStars[i];
        const tw = 0.5 + 0.5 * Math.sin(t * 12 + d.tw);
        c.save();
        c.globalAlpha = clamp(1.2 - p * 0.5, 0, 1) * (0.5 + tw * 0.5);
        c.translate(W / 2 + Math.cos(d.a) * d.r * 1.65, 600 + Math.sin(d.a) * d.r * 1.25);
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
    c.translate(318, 742); c.rotate(-0.09); c.scale(sc, sc); c.globalAlpha = alpha;
    c.font = `900 236px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = 48; c.strokeStyle = '#ffffff'; c.strokeText('딱!', 0, 0);
    c.lineWidth = 27; c.strokeStyle = '#ff3d8f'; c.strokeText('딱!', 0, 0);
    c.fillStyle = '#ffe14d'; c.fillText('딱!', 0, 0);
    c.restore();
    /* 작은 별 장식 */
    c.save(); c.globalAlpha = alpha;
    starPath(c, 120, 560, 42, 17, 4); c.fillStyle = '#ffe066'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 5; c.stroke();
    starPath(c, 630, 760, 34, 14, 4); c.fillStyle = '#ff8fb5'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 5; c.stroke();
    starPath(c, 612, 492, 24, 10, 4); c.fillStyle = '#ffffff'; c.fill();
    c.restore();
  }
}

/* ============================ 11. 충돌 박스 & 게임 로직 ============================ */
/* 선분 (x0,y0)→(x1,y1) 이 사각형[l,r]×[t,b]을 지나는지 (Liang–Barsky) */
function segHitsBox(x0, y0, x1, y1, l, r, t, b){
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dy = y1 - y0;
  const pp = [-dx, dx, -dy, dy];
  const qq = [x0 - l, r - x0, y0 - t, b - y0];
  for (let i = 0; i < 4; i++){
    if (pp[i] === 0){ if (qq[i] < 0) return false; }
    else {
      const rr = qq[i] / pp[i];
      if (pp[i] < 0){ if (rr > t1) return false; if (rr > t0) t0 = rr; }
      else { if (rr < t0) return false; if (rr < t1) t1 = rr; }
    }
  }
  return t0 <= t1;
}

function enemyBox(e){
  const s = e.scale;
  switch (e.kind){
    case 'jelly': return { l: e.x - 30 * s, r: e.x + 30 * s, t: e.y - 56 * s, b: e.y };
    case 'bee': return { l: e.x - 26 * s, r: e.x + 32 * s, t: e.y - 50 * s, b: e.y };
    case 'pacman': return { l: e.x - 90 * s, r: e.x + 84 * s, t: e.y - 164 * s, b: e.y };
    case 'boss': return { l: e.x - 126 * s, r: e.x + 126 * s, t: e.y - 232 * s, b: e.y };
  }
  return { l: e.x - 24, r: e.x + 24, t: e.y - 48, b: e.y };
}

function buildWave(n){
  const q = [];
  const add = (t, kind) => q.push({ t, kind });
  if (n === 1){
    /* 웨이브 1 — 젤리 16마리 + 벌 4마리 + 1호 보스(핑크 뿔 대장) */
    for (let i = 0; i < 16; i++) add(0.3 + i * 1.0, 'jelly');
    [3.0, 7.5, 12.0, 16.5].forEach(t => add(t, 'bee'));
    add(12.5, 'boss');
  } else if (n === 2){
    for (let i = 0; i < 20; i++) add(0.4 + i * 0.88, 'jelly');
    [2.2, 6.5, 10.5, 14.5, 18.5, 21.5].forEach(t => add(t, 'bee'));
    add(8, 'boss');
    [19.0, 20.5, 22.0, 23.5].forEach(t => add(t, 'jelly'));
  } else if (n === 3){
    for (let i = 0; i < 12; i++) add(0.4 + i * 1.0, 'jelly');
    [3.2, 7.5, 11.5, 16.0].forEach(t => add(t, 'bee'));
    add(5.0, 'pacman');
    add(11, 'boss');
  } else {
    const k = n - 3;
    for (let i = 0; i < 14 + k; i++) add(0.4 + i * 0.72, 'jelly');
    for (let i = 0; i < 4 + Math.min(k, 5); i++) add(2 + i * 2.6, 'bee');
    add(4.0, 'pacman');
    if (k % 3 === 0 || k % 3 === 2) add(10, 'boss');
    if (k % 3 === 1) add(14, 'pacman');
  }
  return q.sort((a, b) => a.t - b.t);
}

function spawnEnemy(kind, opts){
  opts = opts || {};
  const def = ENEMY_DEF[kind];
  const scale = ENEMY_SCALE[kind];
  const hpMul = (opts.hpMul || 1) * (state.wave > 3 ? 1 + 0.32 * (state.wave - 3) : 1);
  const hp = Math.round(def.hp * hpMul);
  const e = {
    id: ++nextId, kind, scale,
    baseX: opts.x != null ? opts.x : rand(90, 630),
    x: 0, y: opts.y != null ? opts.y : -(def.h * scale + 34),
    mode: 'air', landed: false,
    hp, maxHp: hp,
    vy: rand(def.vy[0], def.vy[1]) * (state.wave > 3 ? 1 + 0.035 * (state.wave - 3) : 1),
    t: rand(10), seed: rand(100),
    atkCd: 0.5, hitFlash: 0, attackAnim: 0, moving: false, face: 1,
    roarAnim: 0, dead: false, col: null
  };
  e.x = clamp(e.baseX, 46, W - 46);
  if (kind === 'boss'){
    e.variant = opts.variant || pickBossVariant(state.wave);
    if (!opts.quiet){
      showBanner(`${BOSS_NAMES[e.variant]} 등장!!`, 2000);
      Sound.fx.roar(); addShake(11);
    }
  }
  enemies.push(e);
  return e;
}

function makeSword(homeX){
  return { id: ++nextId, kind: 'sword', x: homeX, homeX, hp: 110, maxHp: 110, state: 'idle', down: false, downTimer: 0,
    cd: 0.2, atkAnim: 0, hitFlash: 0, t: 0, seed: rand(100), moving: false, face: 1 };
}
function makeCrab(homeX){
  return { id: ++nextId, kind: 'crab', x: homeX, homeX, hp: 70, maxHp: 70, state: 'idle', down: false, downTimer: 0,
    cd: 0.3, atkAnim: 0, hitFlash: 0, t: 0, seed: rand(100), moving: false, face: homeX > W / 2 ? -1 : 1 };
}
function spawnCrab(homeX){
  const c = makeCrab(homeX);
  defenders.push(c);
  Sound.fx.crab();
  addPopup(c.x, GROUND_Y - 150, '꽃게 지원군 출동!', '#ff6a3d', 1.1, 20);
  return c;
}
function deny(kind){
  Sound.fx.deny();
  if (kind) flashButton(kind, 'no');
}
function addShake(n){ fxState.shake = Math.min(22, Math.max(fxState.shake, n)); }

function anyAirEnemy(){
  for (const e of enemies){ if (!e.dead && e.mode === 'air' && enemyBox(e).b > 0) return true; }
  return false;
}
/* 레이저 자동 조준 — 레이저 스틱맨 바로 위(좌우 AIM_RANGE)에 있는 공중 적을 노린다.
   그래서 좌우로 이동해 적 아래로 가야 쏠 수 있고, 놓친 적은 지상에 내려와 칼 스틱맨이 맡는다. */
const AIM_RANGE = 215;
function pickAirTarget(){
  let best = null, bestScore = -Infinity;
  for (const e of enemies){
    if (e.dead || e.mode !== 'air') continue;
    const b = enemyBox(e);
    const cy = (b.t + b.b) / 2;
    if (cy < 14) continue;
    const dx = Math.max(0, b.l - player.x, player.x - b.r);
    if (dx > AIM_RANGE) continue;
    const score = cy * 2 - dx * 0.5 + (e.kind === 'boss' ? 120 : e.kind === 'pacman' ? 60 : 0);
    if (score > bestScore){ bestScore = score; best = e; }
  }
  return best;
}
function pickRocketTarget(){
  let best = null, bestScore = -Infinity;
  for (const e of enemies){
    if (e.dead || e.mode !== 'air') continue;
    if (enemyBox(e).b < 0) continue;
    const score = (e.kind === 'boss' ? 4000 : e.kind === 'pacman' ? 3000 : 0) + e.y;
    if (score > bestScore){ bestScore = score; best = e; }
  }
  return best;
}
function nearestGroundEnemy(x0, range){
  let best = null, bd = Infinity;
  for (const e of enemies){
    if (e.dead || e.mode !== 'ground') continue;
    const d = Math.abs(e.x - x0);
    if (d <= range && d < bd){ bd = d; best = e; }
  }
  return best;
}
function nearestDefender(e, reach){
  let best = null, bd = Infinity;
  for (const d of defenders){
    if (d.down) continue;
    const dx = Math.abs(d.x - e.x);
    if (dx <= reach && dx < bd){ bd = dx; best = d; }
  }
  return best;
}

function summon(kind){
  Sound.unlock();
  if (state.state !== 'playing' || snapFx.active) return null;
  if (kind === 'rocket'){
    if (state.gold < UNIT_COST.rocket || !anyAirEnemy()){ deny(kind); return null; }
    state.gold -= UNIT_COST.rocket;
    launchRocket();
    Sound.fx.rocket();
    stats.rocketLaunches++;
    flashButton(kind, 'ok');
    return true;
  }
  if (kind === 'sword'){
    const swords = defenders.filter(d => d.kind === 'sword');
    if (state.gold < UNIT_COST.sword || swords.length >= SWORD_HOMES.length){ deny(kind); return null; }
    const used = new Set(swords.map(d => d.homeX));
    let home = SWORD_HOMES.find(h => !used.has(h));
    if (home == null) home = SWORD_HOMES[0];
    state.gold -= UNIT_COST.sword;
    const s = makeSword(home);
    defenders.push(s);
    Sound.fx.place();
    spawnPuff(home, GROUND_Y - 40, 5, '#fff3c9');
    addPopup(home, GROUND_Y - 132, '칼 스틱맨 출동!', '#2a7de1', 0.95, 21);
    flashButton(kind, 'ok');
    return s;
  }
  if (kind === 'whale'){
    if (state.gold < UNIT_COST.whale || whales.length >= 1){ deny(kind); return null; }
    state.gold -= UNIT_COST.whale;
    whales.push({ x: 172, y: 842, t: 0, seed: rand(100), cd: 1.1, atkAnim: 0, life: 18, maxLife: 18 });
    Sound.fx.place();
    spawnPuff(172, 842, 8, '#cfeeff');
    addPopup(172, 742, '고래 물대포 출동! (18초)', '#1a8cd8', 1.15, 22);
    flashButton(kind, 'ok');
    return true;
  }
  return null;
}

function launchRocket(){
  const tgt = pickRocketTarget();
  projectiles.push({ kind: 'rocket', x: player.x, y: GROUND_Y - 104, vx: 0, vy: -920, targetId: tgt ? tgt.id : 0, t: 0, phase: 'rise', life: 4.2, dmg: 85, radius: 150 });
  addPopup(player.x, GROUND_Y - 156, '로켓 발사!', '#e0481f', 0.65, 21);
}

function muzzleBase(){ return { x: player.x + 3, y: GROUND_Y - 75 }; }

function firePlayerLaser(lv, tgt, sh){
  const base = player.aimAng;
  const dmg = lv.dmg + state.laserBonus;
  const isSuper = state.laserLv >= 3;
  const mk = (ang) => {
    const sp = 1780;
    projectiles.push({
      kind: 'laser', super: isSuper,
      x: sh.x + Math.cos(ang) * 46, y: sh.y + Math.sin(ang) * 46,
      vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
      dmg, pierce: lv.pierce, life: 0.95, hit: new Set(), len: isSuper ? 100 : 56
    });
  };
  if (lv.beams >= 2){ mk(base - 0.06); mk(base + 0.06); }
  else mk(base);
  stats.shots += lv.beams;
  player.muzzle = 1;
  if (isSuper) Sound.fx.laserBig(); else Sound.fx.laser();
}

function damageEnemy(e, dmg, kind, src){
  if (e.dead) return;
  e.hp -= dmg; e.hitFlash = 1;
  const b = enemyBox(e);
  const cx = (b.l + b.r) / 2, cy = (b.t + b.b) / 2;
  if (kind === 'boom' || kind === 'super'){ spawnSpark(cx + rand(-20, 20), cy + rand(-20, 20), 150); }
  else if (kind === 'laser'){ spawnSpark(cx + rand(-14, 14), cy + rand(-14, 14), 120); }
  else spawnPuff(cx, cy, 2, '#fff3c9');
  if (e.hp <= 0) killEnemy(e, false, { src });
}

function killEnemy(e, purified, opts){
  if (e.dead) return;
  opts = opts || {};
  e.dead = true; e.hp = 0;
  const def = ENEMY_DEF[e.kind];
  const b = enemyBox(e);
  const cx = (b.l + b.r) / 2, cy = (b.t + b.b) / 2;
  stats.kills++;
  if (opts.crash){
    stats.by.crash++;
    spawnPuff(cx, cy, 7, '#ffe1e6');
    return;
  }
  state.score += def.score;
  state.gold += def.gold;
  if (opts.src && stats.by[opts.src] != null) stats.by[opts.src]++;
  addPopup(cx, Math.min(b.t + 14, cy), '+' + def.score, e.kind === 'boss' ? '#ff2f8a' : '#ff9d00', e.kind === 'boss' ? 1.5 : 0.9, e.kind === 'boss' ? 40 : (e.kind === 'pacman' ? 32 : 21));
  addPopup(cx, Math.min(b.t + 14, cy) + 24, '+' + def.gold + '🪙', '#c26a00', 0.8, 16);
  if (!purified && !state.gaugeWasFull){
    state.gauge = Math.min(100, state.gauge + def.gauge);
    if (state.gauge >= 100){
      state.gaugeWasFull = true;
      Sound.fx.full();
      addPopup(W / 2, 340, '✨ 게이지 100%! “딱!” 준비!', '#e0367f', 2.0, 27);
    }
  }
  if (purified){
    spawnPurifyBurst(cx, cy, e.kind);
  } else if (e.kind === 'boss'){
    Sound.fx.boom(); Sound.fx.clear(); addShake(16);
    spawnBoom(cx, cy, 190); spawnPurifyBurst(cx, cy, 'pacman');
    addPopup(W / 2, 470, '보스 격파!!', '#ff2f8a', 1.9, 48);
  } else if (e.kind === 'pacman'){
    Sound.fx.boom(); addShake(8);
    spawnBoom(cx, cy, 150); spawnPuff(cx, cy, 10, '#ffffff');
  } else {
    spawnPuff(cx, cy, 5, e.kind === 'jelly' ? (e.col || '#ff9ccf') : '#ffe066');
    for (let i = 0; i < 4; i++) spawnSpark(cx, cy, 150);
    Sound.fx.pop();
  }
}

function damageDefender(d, dmg){
  if (d.down) return;
  d.hp -= dmg; d.hitFlash = 1;
  spawnPuff(d.x + rand(-8, 8), GROUND_Y - (d.kind === 'crab' ? 34 : 52), 3, '#ffd0d0');
  Sound.fx.pop();
  if (d.hp <= 0){
    d.hp = 0; d.down = true; d.state = 'down';
    d.downTimer = d.kind === 'sword' ? 6 : 12;
    Sound.fx.unitDown();
    addPopup(d.x, GROUND_Y - 104, d.kind === 'sword' ? '칼 스틱맨 쓰러짐!' : '꽃게 쓰러짐!', '#7a6a5a', 0.9, 19);
    spawnPuff(d.x, GROUND_Y - 44, 8, '#efe6d2');
  }
}

function collidePlayer(e){
  if (e.dead) return;
  killEnemy(e, false, { crash: true });
  if (player.invuln > 0) return;
  player.hearts = Math.max(0, player.hearts - 1);
  player.invuln = 1.6; player.hurtFlash = 1;
  stats.playerHits++;
  addShake(14);
  Sound.fx.baseHit();
  spawnPuff(player.x, GROUND_Y - 62, 10, '#ffd0d6');
  addPopup(player.x, GROUND_Y - 160, '-1♥', '#ff2f6a', 1.0, 36);
  const hEl = $('hearts'); hEl.classList.remove('pulse'); void hEl.offsetWidth; hEl.classList.add('pulse');
  if (player.hearts <= 0) gameOver();
}

function sweepDead(){
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1);
  for (let i = bossShots.length - 1; i >= 0; i--){
    const bs = bossShots[i];
    bs.t += 1/60; bs.x += bs.vx * (1/60); bs.y += bs.vy * (1/60);
    if (Math.hypot(bs.x - player.x, bs.y - (GROUND_Y - 46)) < bs.r + 24){
      bossShots.splice(i, 1);
      player.slowTimer = 3.0;
      const hitMsg = bs.kind === 'pink' ? '💩 으악! 3초 느려짐!' : '🐢 3초 느려짐!';
      addPopup(player.x, GROUND_Y - 148, hitMsg, bs.kind === 'pink' ? '#78350f' : '#9333ea', 1.25, 28);
      spawnPuff(player.x, GROUND_Y - 44, 10, bs.color);
      addShake(6);
      Sound.fx.deny();
      continue;
    }
    if (bs.y > H + 80 || bs.x < -80 || bs.x > W + 80) bossShots.splice(i, 1);
  }
}

/* ============================ 12. 업데이트 ============================ */
const keys = { left: false, right: false };

function updatePlayer(dt){
  const p = player;
  p.t += dt;
  if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
  if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt * 4);
  if (p.slowTimer > 0) p.slowTimer = Math.max(0, p.slowTimer - dt);
  if (p.muzzle > 0) p.muzzle = Math.max(0, p.muzzle - dt * 11);

  const slowMul = p.slowTimer > 0 ? 0.42 : 1.0;
  const prevX = p.x;
  const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (dir !== 0){
    p.x += dir * 640 * slowMul * dt;
    p.targetX = p.x;
  } else {
    const dx = p.targetX - p.x;
    if (Math.abs(dx) > 1.5) p.x += Math.sign(dx) * Math.min(Math.abs(dx), 820 * dt);
  }
  p.x = clamp(p.x, FIELD_L, FIELD_R);
  p.moving = Math.abs(p.x - prevX) > 1.0;
  if (p.moving) p.walkDir = p.x > prevX ? 1 : -1;

  /* 조준: 공중에서 가장 아래(지상에 가까운) 적 */
  const tgt = pickAirTarget();
  const sh = muzzleBase();
  p.targetId = tgt ? tgt.id : 0;
  let aim = -Math.PI / 2;
  if (tgt){
    const b = enemyBox(tgt);
    aim = Math.atan2((b.t + b.b) / 2 - sh.y, (b.l + b.r) / 2 - sh.x);
  }
  const k = 1 - Math.pow(0.000004, dt);
  p.aimAng = lerpAngle(p.aimAng, aim, k);

  /* 자동 연사 */
  p.fireCd -= dt;
  if (p.fireCd <= 0 && !snapFx.active){
    const lv = LASER_LV[state.laserLv];
    p.fireCd = Math.max(0.1, lv.cd);
    p.aimAng = aim;
    firePlayerLaser(lv, tgt, sh);
  }
}

function updateDefenders(dt){
  for (const d of defenders){
    if (d.down){
      d.downTimer -= dt;
      if (d.downTimer <= 0){
        d.down = false; d.hp = d.maxHp; d.x = d.homeX; d.state = 'idle'; d.hitFlash = 0; d.cd = 0.3;
        spawnPuff(d.x, GROUND_Y - 40, 5, '#fff3c9');
        addPopup(d.x, GROUND_Y - 120, d.kind === 'sword' ? '칼 스틱맨 재출동!' : '꽃게 재출동!', d.kind === 'sword' ? '#2a7de1' : '#ff6a3d', 0.9, 19);
      }
      continue;
    }
    d.t += dt;
    if (d.hitFlash > 0) d.hitFlash = Math.max(0, d.hitFlash - dt * 5);
    if (d.atkAnim > 0) d.atkAnim = Math.max(0, d.atkAnim - dt / 0.36);

    if (d.kind === 'sword'){
      d.cd -= dt;
      const tgt = nearestGroundEnemy(d.x, 9999);
      if (tgt){
        const dx = tgt.x - d.x, ad = Math.abs(dx);
        d.face = dx >= 0 ? 1 : -1;
        const stop = 58;
        if (ad > stop){
          d.x += Math.sign(dx) * Math.min(ad - stop, 252 * dt);
          d.moving = true; d.state = 'run';
        } else {
          d.moving = false; d.state = 'fight';
          if (d.cd <= 0){
            d.cd = 0.5; d.atkAnim = 1; stats.swordAttacks++;
            damageEnemy(tgt, 24, 'slash', 'sword');
            Sound.fx.slash();
            spawnSlash(d.x + d.face * 42, GROUND_Y - 70);
            if (Math.random() < 0.35) addPopup(tgt.x, enemyBox(tgt).t - 8, pick(['쓱싹!', '칙!', '톡!']), '#2a7de1', 0.55, 23);
          }
        }
        d.x = clamp(d.x, 26, W - 26);
      } else {
        d.state = 'idle';
        const dx = d.homeX - d.x, ad = Math.abs(dx);
        if (ad > 2){
          d.x += Math.sign(dx) * Math.min(ad, 190 * dt);
          d.moving = true; d.face = dx >= 0 ? 1 : -1;
        } else {
          d.moving = false;
        }
      }
    } else {
      /* 꽃게 — 제자리에서 집게 */
      d.cd -= dt;
      const tgt = nearestGroundEnemy(d.x, 100);
      if (tgt){
        d.face = tgt.x >= d.x ? 1 : -1;
        if (d.cd <= 0){
          d.cd = 0.5; d.atkAnim = 1;
          damageEnemy(tgt, 14, 'pinch', 'crab');
          Sound.fx.crab();
          if (Math.random() < 0.4) addPopup(d.x + rand(-16, 16), GROUND_Y - 100, '집게!', '#ff5d2e', 0.5, 19);
        }
      }
    }
  }
}

function updateWhale(dt){
  for (let i = whales.length - 1; i >= 0; i--){
    const wl = whales[i];
    wl.t += dt;
    wl.life -= dt;
    if (wl.life <= 0){
      spawnPuff(wl.x, wl.y, 12, '#bfe9ff');
      addPopup(wl.x, wl.y - 60, '🐳 고래 퇴근!', '#1a8cd8', 1.1, 22);
      whales.splice(i, 1);
      continue;
    }
    if (wl.atkAnim > 0) wl.atkAnim = Math.max(0, wl.atkAnim - dt / 0.9);
    wl.cd -= dt;
    if (wl.cd <= 0 && anyAirEnemy()){
      wl.cd = 2.7; wl.atkAnim = 1;
      waterwaves.push({ kind: 'water', y: GROUND_Y - 26, t: 0, dmg: 16, speed: 960, hit: new Set() });
      Sound.fx.water();
      addPopup(wl.x + 70, wl.y - 88, '물대포!', '#1a8cd8', 0.8, 22);
    }
  }
}
function updateWaterWaves(dt){
  for (let i = waterwaves.length - 1; i >= 0; i--){
    const w = waterwaves[i];
    w.t += dt; w.y -= w.speed * dt;
    if (Math.random() < 0.7){
      spawnParticle({ type: 'drop', x: rand(0, W), y: w.y - 60 + rand(-30, 30), vx: rand(-40, 40), vy: rand(-140, -40), g: 240, life: 0.5, size: rand(4.5, 8), color: '#bfe9ff' });
    }
    for (const e of enemies){
      if (e.dead || e.mode !== 'air' || w.hit.has(e.id)) continue;
      const b = enemyBox(e);
      const cy = (b.t + b.b) / 2;
      if (cy >= w.y - 124 && cy <= w.y + 52){
        w.hit.add(e.id);
        damageEnemy(e, w.dmg, 'water', 'water');
        if (!e.dead && e.kind !== 'boss'){
          e.y = Math.max(-30, e.y - 34);
        }
        spawnPuff(e.x, cy, 4, '#8fd8ff');
      }
    }
    if (w.y < -160) waterwaves.splice(i, 1);
  }
}

function updateEnemies(dt){
  for (const e of enemies){
    if (e.dead) continue;
    const def = ENEMY_DEF[e.kind];
    e.t += dt;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
    if (e.attackAnim > 0) e.attackAnim = Math.max(0, e.attackAnim - dt * 3.6);
    if (e.roarAnim > 0) e.roarAnim = Math.max(0, e.roarAnim - dt * 1.4);
    if (e.ultTimer > 0) e.ultTimer = Math.max(0, e.ultTimer - dt);

    /* 보스 전용 정면 아래 필살기 발사! (맞으면 주인공 3초 느려짐!) */
    if (e.kind === 'boss' && e.y > 140 && e.y < GROUND_Y - 120){
      e.ultCd = (e.ultCd != null ? e.ultCd : 2.8) - dt;
      if (e.ultCd <= 0){
        e.ultCd = 4.6;
        e.ultTimer = 1.45;
        const v = e.variant || 'pink';
        const col = BOSS_ULT_COLOR[v] || '#ff5722';
        const ultLabel = v === 'pink' ? '💩 핑크똥 폭탄!' : v === 'pacman' ? '🟣 이빨 에너지탄!' : '🟢 슬라임 충격파!';
        addPopup(e.x, e.y - 160, ultLabel, col, 1.15, 24);
        Sound.fx.roar(); addShake(6);
        const dx = player.x - e.x;
        const dy = Math.max(180, (GROUND_Y - 50) - (e.y - 20));
        const d = Math.hypot(dx, dy) || 1;
        const spd = v === 'pacman' ? 540 : 480;
        bossShots.push({ x: e.x, y: e.y - 10, vx: (dx / d) * spd * 0.65, vy: spd * 0.92, r: v === 'zombie' ? 38 : 30, color: col, kind: v, t: 0 });
      }
    }

    if (e.mode === 'air'){
      e.moving = false;
      e.y += e.vy * dt;
      const sway = Math.sin(e.t * def.swaySpd + e.seed) * def.sway;
      e.x = clamp(e.baseX + sway, 40, W - 40);
      e.face = player.x >= e.x ? 1 : -1;
      if (e.y >= GROUND_Y){
        /* 지상 착지! */
        e.y = GROUND_Y; e.mode = 'ground'; e.landed = true; stats.landings++;
        spawnPuff(e.x, GROUND_Y - 6, e.kind === 'boss' || e.kind === 'pacman' ? 12 : 5, '#e9f3c8');
        addPopup(e.x, GROUND_Y - def.h * e.scale - 24, e.kind === 'boss' ? '으르렁!! 착지!' : e.kind === 'pacman' ? '쩝! 착지!' : '착지!', '#c0306a', 0.85, e.kind === 'boss' ? 34 : 21);
        if (e.kind === 'boss'){ Sound.fx.roar(); addShake(12); e.roarAnim = 1; }
        else if (e.kind === 'pacman') addShake(5);
        e.atkCd = 0.6;
      }
    } else {
      /* 지상 — 칼 스틱맨/꽃게와 맞붙거나 레이저 스틱맨에게 돌진 */
      const blocker = nearestDefender(e, def.reach);
      if (blocker){
        e.moving = false;
        e.face = blocker.x >= e.x ? 1 : -1;
        e.atkCd -= dt;
        if (e.atkCd <= 0){
          e.atkCd = def.atkDef; e.attackAnim = 1;
          damageDefender(blocker, def.dmgDef);
        }
      } else {
        const dx = player.x - e.x;
        const dir = dx >= 0 ? 1 : -1;
        e.face = dir;
        if (Math.abs(dx) > def.contact){
          e.x += dir * def.gSpeed * dt;
          e.x = clamp(e.x, 30, W - 30);
          e.moving = true;
          if (Math.abs(player.x - e.x) <= def.contact) collidePlayer(e);
        } else {
          e.moving = false;
          collidePlayer(e);
        }
      }
    }
  }
  sweepDead();
}

function explodeRocket(p){
  Sound.fx.boom(); addShake(9);
  spawnBoom(p.x, p.y, p.radius);
  addPopup(p.x, p.y - 76, '콰광!', '#e0481f', 0.8, 36);
  for (const e of enemies){
    if (e.dead || e.mode !== 'air') continue;
    const b = enemyBox(e);
    const nx = clamp(p.x, b.l, b.r), ny = clamp(p.y, b.t, b.b);
    if (Math.hypot(p.x - nx, p.y - ny) <= p.radius) damageEnemy(e, p.dmg, 'boom', 'rocket');
  }
}

function updateProjectiles(dt){
  for (let i = projectiles.length - 1; i >= 0; i--){
    const p = projectiles[i];
    if (p.kind === 'laser'){
      p.life -= dt;
      const px0 = p.x, py0 = p.y;
      p.x += p.vx * dt; p.y += p.vy * dt;
      let removed = false;
      for (const e of enemies){
        if (e.dead || e.mode !== 'air' || p.hit.has(e.id)) continue;
        const b = enemyBox(e);
        /* 빠른 빔이 한 프레임에 적을 건너뛰지 않도록 선분으로 판정 */
        if (segHitsBox(px0, py0, p.x, p.y, b.l - 6, b.r + 6, b.t - 6, b.b + 6)){
          p.hit.add(e.id);
          damageEnemy(e, p.dmg, p.super ? 'super' : 'laser', 'laser');
          if (p.pierce > 0){ p.pierce--; } else { removed = true; break; }
        }
      }
      if (removed || p.life <= 0 || p.x < -60 || p.x > W + 60 || p.y < -90 || p.y > H + 90) projectiles.splice(i, 1);
    } else if (p.kind === 'rocket'){
      p.t += dt; p.life -= dt;
      let tgt = enemies.find(e => e.id === p.targetId && !e.dead && e.mode === 'air');
      /* 연기 꼬리 */
      if (Math.random() < 0.85){
        spawnParticle({ type: 'smoke', x: p.x + rand(-5, 5), y: p.y + 34, vx: rand(-30, 30), vy: rand(30, 90), g: -20, drag: 1, size: rand(7, 13), color: '#efe9dc', life: 0.5 });
      }
      if (p.phase === 'rise'){
        p.vx = 0; p.vy = -920; /* 수직 발사 */
        p.y += p.vy * dt;
        if (p.t >= 0.42) p.phase = 'home';
      } else {
        if (!tgt){
          const nt = pickRocketTarget();
          if (nt){ tgt = nt; p.targetId = nt.id; }
        }
        if (tgt){
          const b = enemyBox(tgt);
          const tx = (b.l + b.r) / 2, ty = (b.t + b.b) / 2;
          const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
          p.vx = dx / d * 980; p.vy = dy / d * 980;
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (d <= 60){ explodeRocket(p); projectiles.splice(i, 1); continue; }
        } else {
          /* 목표가 사라졌으면 현재 자리에서 그대로 콰광! */
          explodeRocket(p); projectiles.splice(i, 1); continue;
        }
      }
      if (p.life <= 0 || p.y < -140 || p.y > H + 60){ explodeRocket(p); projectiles.splice(i, 1); }
    }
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
  fxState.ring.push({ x: 486, y: 572, r: 24, life: 0.95, maxLife: 0.95 });
  let count = 0;
  for (const e of enemies){
    if (e.dead) continue;
    const b = enemyBox(e);
    if (b.b < 0 || b.t > H + 40) continue; /* 화면 밖 적은 제외 */
    if (e.kind === 'boss') addPopup(W / 2, 470, '핑크 뿔 대장도 꽃으로 정화!!', '#ff2f8a', 1.8, 32);
    killEnemy(e, true, { src: 'snap' });
    count++;
  }
  sweepDead();
  stats.snapCount = count;
  if (count > 0) addPopup(W / 2, 860, `${count}마리 꽃·하트로 정화! ✨`, '#ff2f8a', 1.5, 28);
}

function updateFx(dt){
  if (fxState.flash > 0) fxState.flash = Math.max(0, fxState.flash - dt * 2.4);
  if (fxState.snapText > 0) fxState.snapText = Math.max(0, fxState.snapText - dt);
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
  addPopup(W / 2, 520, `웨이브 ${state.wave} 클리어! +${bonus}`, '#ff8a1f', 1.7, 36);
  Sound.fx.wave();
  let upTxt = '';
  if (state.wave === 1 && state.laserLv < 2){ state.laserLv = 2; upTxt = '🔫 2연발 레이저 획득!!'; }
  else if (state.wave === 2 && state.laserLv < 3){ state.laserLv = 3; upTxt = '⚡ 슈퍼 광선 획득!!'; }
  else { state.laserBonus += 2; upTxt = '🔫 레이저 파워 +2!'; }
  if (upTxt){ addPopup(W / 2, 596, upTxt, '#0f8fd6', 2.2, 34); Sound.fx.full(); }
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
  /* 꽃게 지원군: 웨이브 1~2는 1마리, 웨이브 3부터 2마리 */
  const want = n >= 3 ? 2 : 1;
  const have = defenders.filter(d => d.kind === 'crab').length;
  for (let i = have; i < want && i < CRAB_HOMES.length; i++) spawnCrab(CRAB_HOMES[i]);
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

  updatePlayer(dt);
  updateDefenders(dt);
  updateWhale(dt);
  updateEnemies(dt);
  updateProjectiles(dt);
  updateWaterWaves(dt);
  sweepDead();

  if (state.state === 'playing' && state.wavePhase === 'spawn' && queue.length === 0 && enemies.length === 0){
    onWaveClear();
  }
}

/* ============================ 13. 렌더 ============================ */
function render(tsec){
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

  /* 종이 액자 밖(책상 위)으로 캐릭터가 삐져나오지 않게 클립 */
  c.save();
  c.beginPath(); rr(c, 5, 5, W - 10, H - 12, 24); c.clip();

  /* 천천히 흐르는 구름 */
  c.save(); c.globalAlpha = 0.62;
  drawCloud(c, ((tsec * 12 + 120) % (W + 320)) - 160, 296, 0.56);
  drawCloud(c, ((tsec * 8 + 700) % (W + 320)) - 160, 548, 0.44);
  drawCloud(c, ((tsec * 15 + 380) % (W + 320)) - 160, 760, 0.34);
  c.restore();

  /* 🐳 고래 (하늘) + 남은 시간 타이머 바 */
  for (const wl of whales){
    c.save(); c.translate(wl.x, wl.y); c.scale(0.72, 0.72);
    drawWhale(c, 0, 0, wl.t, wl.seed, wl.atkAnim > 0.5);
    c.restore();
    if (wl.maxLife){
      drawBar(c, wl.x, wl.y - 72, 110, 11, clamp(wl.life / wl.maxLife, 0, 1), '#28b7ff');
    }
  }

  /* 공중의 적 (높은 것부터) */
  const air = enemies.filter(e => !e.dead && e.mode === 'air').sort((a, b) => a.y - b.y);
  for (const e of air) drawEnemy(c, e);

  /* 지상의 적 */
  const grd = enemies.filter(e => !e.dead && e.mode === 'ground').sort((a, b) => a.x - b.x);
  for (const e of grd){
    groundShadow(c, e.x, GROUND_Y + 3, (e.kind === 'boss' ? 104 : e.kind === 'pacman' ? 64 : 26) * e.scale, (e.kind === 'boss' ? 18 : e.kind === 'pacman' ? 12 : 7) * e.scale);
    drawEnemy(c, e);
  }

  /* 지상 아군 — 칼 스틱맨 · 꽃게 */
  for (const d of defenders){
    if (d.down) continue;
    groundShadow(c, d.x, GROUND_Y + 2, d.kind === 'crab' ? 34 : 24, d.kind === 'crab' ? 9 : 7);
    c.save(); c.translate(d.x, GROUND_Y); c.scale(0.98, 0.98);
    if (d.kind === 'crab') drawCrab(c, d); else drawSwordman(c, d);
    c.restore();
    drawAllyHp(c, d);
    if (d.hitFlash > 0){
      c.save(); c.globalAlpha = d.hitFlash * 0.45; c.fillStyle = '#fff';
      c.beginPath(); c.ellipse(d.x, GROUND_Y - 44, 26, 48, 0, 0, TAU); c.fill(); c.restore();
    }
  }

  /* 🔫 레이저 스틱맨 (플레이어) + 슬로우 링 */
  groundShadow(c, player.x, GROUND_Y + 2, 26, 8);
  if (player.slowTimer > 0){
    c.save();
    c.strokeStyle = 'rgba(147, 51, 234, 0.85)'; c.lineWidth = 6; c.setLineDash([10, 6]);
    c.beginPath(); c.ellipse(player.x, GROUND_Y - 4, 42 + Math.sin(player.t * 14) * 3, 14, 0, 0, TAU); c.stroke();
    c.font = `900 18px ${FONT}`; c.textAlign = 'center'; c.fillStyle = '#7e22ce';
    c.fillText(`🐢 ${player.slowTimer.toFixed(1)}s`, player.x, GROUND_Y - 116);
    c.restore();
  }
  c.save(); c.translate(player.x, GROUND_Y); c.scale(1.04, 1.04);
  drawLaserHero(c, player);
  c.restore();

  /* 보스 정면 아래 필살기탄! (핑크보스는 귀여운 똥폭탄!) */
  for (const bs of bossShots){
    c.save();
    if (bs.kind === 'pink'){
      c.translate(bs.x, bs.y);
      c.rotate(Math.sin(bs.t * 14) * 0.14);
      // Stink wiggle lines
      c.strokeStyle = 'rgba(120, 53, 15, 0.55)'; c.lineWidth = 3.5; c.lineCap = 'round';
      for (const sx of [-16, 0, 16]){
        c.beginPath(); c.moveTo(sx, -34); c.quadraticCurveTo(sx + Math.sin(bs.t*12+sx)*4, -46, sx, -56); c.stroke();
      }
      // Cute 3-tier brown swirl poop bomb!
      c.fillStyle = '#78350f'; c.strokeStyle = '#3b1d07'; c.lineWidth = 4;
      c.beginPath(); c.ellipse(0, 14, 30, 14, 0, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#92400e';
      c.beginPath(); c.ellipse(0, 1, 22, 12, 0, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#a16207';
      c.beginPath(); c.moveTo(-12, -4); c.quadraticCurveTo(0, -34, 8, -22); c.quadraticCurveTo(14, -12, 12, -4); c.closePath(); c.fill(); c.stroke();
      // Smiling cartoon eyes!
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-7, 2, 4, 0, TAU); c.arc(7, 2, 4, 0, TAU); c.fill();
      c.fillStyle = '#1e1b18'; c.beginPath(); c.arc(-6, 2, 2, 0, TAU); c.arc(8, 2, 2, 0, TAU); c.fill();
    } else {
      c.shadowColor = bs.color; c.shadowBlur = 20;
      c.fillStyle = bs.color; c.strokeStyle = '#fff'; c.lineWidth = 5;
      c.beginPath(); c.arc(bs.x, bs.y, bs.r, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.globalAlpha = 0.75;
      c.beginPath(); c.arc(bs.x - 6, bs.y - 6, bs.r * 0.35, 0, TAU); c.fill();
    }
    c.restore();
  }

  /* 🐳 물결 */
  for (const w of waterwaves) drawWaterWall(c, w);

  /* 🚀 로켓 · 레이저 빔 */
  for (const p of projectiles){
    if (p.kind === 'rocket'){
      c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(p.vy, p.vx)); drawRocket(c, p); c.restore();
    } else drawBeam(c, p);
  }

  /* 조준 록온 브래킷 — 레이저가 지금 노리는 공중 적 */
  if (player.targetId && state.state === 'playing'){
    const te = enemies.find(en => en.id === player.targetId && !en.dead);
    if (te){
      const b = enemyBox(te);
      const pad = 9 + Math.sin(state.time * 12) * 2, len = 15;
      const L = b.l - pad, R = b.r + pad, T = b.t - pad, B = b.b + pad;
      const bracket = g => {
        g.beginPath();
        g.moveTo(L + len, T); g.lineTo(L, T); g.lineTo(L, T + len);
        g.moveTo(R - len, T); g.lineTo(R, T); g.lineTo(R, T + len);
        g.moveTo(L + len, B); g.lineTo(L, B); g.lineTo(L, B - len);
        g.moveTo(R - len, B); g.lineTo(R, B); g.lineTo(R, B - len);
      };
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 9; bracket(c); c.stroke();
      c.strokeStyle = 'rgba(36,214,255,.95)'; c.lineWidth = 4.5; bracket(c); c.stroke();
      c.restore();
    }
  }

  drawParticles(c);
  drawPopups(c);
  drawBossBars(c);
  drawSnapFX(c, tsec);
  c.restore(); /* 클립 끝 */

  /* 전체 플래시 */
  if (fxState.flash > 0){
    c.save(); c.globalAlpha = Math.min(0.88, fxState.flash * 0.88);
    c.fillStyle = '#fff9d6'; c.fillRect(0, 0, W, H); c.restore();
  }
  /* 피격 붉은 비네트 */
  if (player.hurtFlash > 0.02){
    c.save(); c.globalAlpha = Math.min(0.5, player.hurtFlash * 0.5);
    const gr = c.createRadialGradient(W / 2, H / 2, 240, W / 2, H / 2, 760);
    gr.addColorStop(0, 'rgba(255,60,90,0)'); gr.addColorStop(1, 'rgba(255,40,80,1)');
    c.fillStyle = gr; c.fillRect(0, 0, W, H); c.restore();
  }
}

/* ============================ 14. HUD & 화면 전환 ============================ */
let heartEls = [];
const hudCache = {};
const btnTimers = {};
function buildHearts(){
  const box = $('hearts'); box.innerHTML = ''; heartEls = [];
  for (let i = 0; i < 3; i++){
    const s = document.createElement('span');
    s.className = 'heart full'; s.textContent = '❤️';
    box.appendChild(s); heartEls.push(s);
  }
}
function setBtnOff(kind, ok, force){
  const key = 'ok_' + kind;
  if (force || hudCache[key] !== ok){ hudCache[key] = ok; $(KIND_BTN[kind]).classList.toggle('off', !ok); }
}
function updateHUD(force){
  if (force || hudCache.gold !== state.gold){ hudCache.gold = state.gold; $('goldVal').textContent = state.gold; }
  if (force || hudCache.wave !== state.wave){ hudCache.wave = state.wave; $('waveVal').textContent = state.wave; }
  if (force || hudCache.score !== state.score){ hudCache.score = state.score; $('scoreVal').textContent = state.score; }
  const hp = player.hearts;
  if (force || hudCache.hp !== hp){
    hudCache.hp = hp;
    for (let i = 0; i < 3; i++) heartEls[i].className = 'heart ' + (hp > i ? 'full' : 'empty');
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
  const swordOk = state.gold >= UNIT_COST.sword && defenders.filter(d => d.kind === 'sword').length < SWORD_HOMES.length;
  const rocketOk = state.gold >= UNIT_COST.rocket && anyAirEnemy();
  const whaleOk = state.gold >= UNIT_COST.whale && whales.length < 1;
  setBtnOff('sword', swordOk, force);
  setBtnOff('rocket', rocketOk, force);
  setBtnOff('whale', whaleOk, force);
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
  enemies.length = 0; defenders.length = 0; whales.length = 0; projectiles.length = 0; bossShots.length = 0; waterwaves.length = 0; particles.length = 0; popups.length = 0; queue = [];
  player.x = W / 2; player.targetX = W / 2; player.hearts = 3; player.invuln = 0; player.hurtFlash = 0; player.slowTimer = 0;
  player.fireCd = 0.35; player.muzzle = 0; player.t = 0; player.aimAng = -Math.PI / 2; player.moving = false; player.targetId = 0;
  state.gold = 100; state.goldTimer = 0; state.score = 0; state.gauge = 0; state.gaugeWasFull = false;
  state.wave = 0; state.waveClock = 0; state.wavePhase = 'idle'; state.intermission = 0;
  state.endless = false; state.time = 0; state.laserLv = 1; state.laserBonus = 0;
  stats = freshStats();
  snapFx.active = false; snapFx.t = 0; snapFx.snapped = false;
  fxState.flash = 0; fxState.snapText = 0; fxState.shake = 0; fxState.ring.length = 0;
  keys.left = false; keys.right = false;
  defenders.push(makeSword(SWORD_HOMES[0])); /* 기본 칼 스틱맨 1명 상시 배치 */
  hideOverlays(); setState('playing');
  startWave(1);
  Sound.fx.click();
  Sound.bgmSet(true, true);
  addPopup(W / 2, 790, '👆 드래그! 괴물 아래로 가면 레이저가 쏩니다!', '#2a7de1', 3.4, 22);
  addPopup(W / 2, 836, '내려온 괴물은 칼 스틱맨이 쓱싹!', '#c0306a', 3.4, 21);
  updateHUD(true);
}
function gameOver(){
  if (state.state !== 'playing') return;
  setState('over');
  Sound.fx.over();
  Sound.bgmSet(false);
  const isRecord = state.score > state.best;
  if (isRecord){ state.best = state.score; store.set(KEY_BEST, state.best); }
  $('overScore').textContent = state.score;
  $('overWave').textContent = state.wave;
  $('overBest').textContent = state.best;
  $('overRecord').classList.toggle('show', isRecord && state.score > 0);
  showOverlay('overOverlay');
  updateTitleBest();
}
function showClear(){
  setState('clear');
  Sound.fx.clear();
  Sound.bgmSet(false);
  const isRecord = state.score > state.best;
  if (isRecord){ state.best = state.score; store.set(KEY_BEST, state.best); }
  $('clearScore').textContent = state.score;
  $('clearBest').textContent = state.best;
  showOverlay('clearOverlay');
  updateTitleBest();
}
function continueEndless(){
  Sound.unlock(); Sound.fx.click();
  hideOverlays();
  state.endless = true;
  setState('playing');
  Sound.bgmSet(true, false);
  startWave(state.wave + 1);
}
function togglePause(){
  if (state.state === 'playing'){
    setState('paused'); showOverlay('pauseOverlay'); Sound.fx.click(); Sound.bgmSet(false);
  } else if (state.state === 'paused'){
    hideOverlays(); setState('playing'); Sound.fx.click(); Sound.bgmSet(true, false);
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
  const sw = W * scale, sh = H * scale;
  view.w = w; view.h = h; view.dpr = dpr; view.scale = scale;
  view.ox = (w - sw) / 2; view.oy = (h - sh) / 2;
  view.stageW = sw; view.stageH = sh;
  stage.style.left = view.ox + 'px'; stage.style.top = view.oy + 'px';
  stage.style.width = sw + 'px'; stage.style.height = sh + 'px';
  stage.style.fontSize = (sw / 30).toFixed(3) + 'px';
}

window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.state === 'playing') togglePause();
});

/* 버튼 클릭 */
function on(id, fn){ const el = $(id); if (el) el.addEventListener('click', e => { e.preventDefault(); Sound.unlock(); fn(e); }); }
on('startBtn', () => startGame());
on('btnRocket', () => summon('rocket'));
on('btnSword', () => summon('sword'));
on('btnWhale', () => summon('whale'));
on('snapBtn', () => trySnap());
on('pauseBtn', () => togglePause());
on('muteBtn', () => toggleMute());
on('resumeBtn', () => togglePause());
on('pauseRestartBtn', () => startGame());
on('retryBtn', () => startGame());
on('clearRestartBtn', () => startGame());
on('endlessBtn', () => continueEndless());

/* 포인터 — 상대 드래그(1945 방식): 화면 아무 곳이나 대고 밀면 그만큼만 이동해 손가락에 안 가림! */
let dragId = null, dragStartX = 0, playerStartX = 0;
function pointerWorldX(clientX){ return (clientX - view.ox) / view.scale; }
canvas.addEventListener('pointerdown', e => {
  if (state.state !== 'playing') return;
  Sound.unlock();
  dragId = e.pointerId;
  dragStartX = pointerWorldX(e.clientX);
  playerStartX = player.targetX;
  if (e.cancelable) e.preventDefault();
});
window.addEventListener('pointermove', e => {
  if (state.state !== 'playing') return;
  if (e.pointerType === 'mouse' && dragId === null){
    if (e.target === canvas) player.targetX = clamp(pointerWorldX(e.clientX), FIELD_L, FIELD_R);
    return;
  }
  if (dragId !== null && e.pointerId === dragId){
    const dx = (pointerWorldX(e.clientX) - dragStartX) * 1.15;
    player.targetX = clamp(playerStartX + dx, FIELD_L, FIELD_R);
  }
}, { passive: true });
window.addEventListener('pointerup', e => { if (dragId === e.pointerId) dragId = null; });
window.addEventListener('pointercancel', e => { if (dragId === e.pointerId) dragId = null; });

/* 키보드 */
window.addEventListener('keydown', e => {
  const k = e.key;
  if (k === ' ' || k === 'Spacebar' || k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') e.preventDefault();
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = true;
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = true;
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
  if (k === '1') summon('rocket');
  else if (k === '2') summon('sword');
  else if (k === '3') summon('whale');
  else if (k === ' ' || k === 'Spacebar') trySnap();
});
window.addEventListener('keyup', e => {
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
});
window.addEventListener('blur', () => { keys.left = false; keys.right = false; dragId = null; });

/* 메인 루프 */
let lastTs = 0;
function loop(now){
  const dtRaw = lastTs ? Math.min(0.05, Math.max(0, (now - lastTs) / 1000)) : 0.016;
  lastTs = now;
  if (state.state === 'playing'){
    let total = dtRaw * state.speed;
    let guard = 0;
    while (total > 0.0001 && state.state === 'playing' && guard++ < 16){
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
    const alive = enemies.filter(e => !e.dead);
    return {
      state: state.state, wave: state.wave, wavePhase: state.wavePhase, waveClock: +state.waveClock.toFixed(2),
      gold: state.gold, gauge: state.gauge, gaugeReady: state.gauge >= 100, score: state.score,
      hearts: player.hearts, invuln: +player.invuln.toFixed(2), playerX: +player.x.toFixed(1), aimAng: +player.aimAng.toFixed(2), targetId: player.targetId,
      laserLv: state.laserLv, laserBonus: state.laserBonus,
      enemies: alive.length,
      air: alive.filter(e => e.mode === 'air').length,
      ground: alive.filter(e => e.mode === 'ground').length,
      swords: defenders.filter(d => d.kind === 'sword').length,
      swordsAlive: defenders.filter(d => d.kind === 'sword' && !d.down).length,
      crabs: defenders.filter(d => d.kind === 'crab').length,
      whales: whales.length,
      projectiles: projectiles.length,
      lasers: projectiles.filter(p => p.kind === 'laser').length,
      rockets: projectiles.filter(p => p.kind === 'rocket').map(p => ({ x: Math.round(p.x), y: Math.round(p.y), phase: p.phase })),
      waterwaves: waterwaves.length, snapActive: snapFx.active, muted: Sound.muted,
      best: state.best, endless: state.endless, particles: particles.length,
      landings: stats.landings, playerHits: stats.playerHits, shots: stats.shots,
      kills: stats.kills, by: Object.assign({}, stats.by), rocketLaunches: stats.rocketLaunches,
      snapCount: stats.snapCount, swordAttacks: stats.swordAttacks
    };
  },
  get bgm(){ return Sound.bgm; },
  Sound,
  get enemyList(){
    return enemies.filter(e => !e.dead).map(e => ({ id: e.id, kind: e.kind, mode: e.mode, x: Math.round(e.x), y: Math.round(e.y), hp: Math.round(e.hp), face: e.face }));
  },
  get defenderList(){
    return defenders.map(d => ({ id: d.id, kind: d.kind, x: Math.round(d.x), homeX: d.homeX, hp: Math.round(d.hp), down: !!d.down, state: d.state, moving: !!d.moving }));
  },
  addGold(n){ state.gold += n; },
  fillGauge(){ state.gauge = 100; },
  setSpeed(m){ state.speed = m; },
  /* 검증·캡처용: rAF와 무관하게 시뮬레이션을 정확히 sec초 진행 */
  step(sec){ let left = Math.max(0, Math.min(20, sec)); while (left > 0.0001 && state.state === 'playing'){ const s = Math.min(left, 1 / 60); update(s); left -= s; } return state.state; },
  spawn(kind, x, y, opts){ return spawnEnemy(kind, Object.assign({ x: x == null ? 360 : x, y: y, quiet: kind !== 'boss' }, opts || {})); },
  summon(kind){ return summon(kind); },
  snap(){ trySnap(); },
  hurtPlayer(n){ for (let i = 0; i < (n || 1); i++){ player.invuln = 0; player.hearts = Math.max(0, player.hearts - 1); } if (player.hearts <= 0) gameOver(); },
  setPlayerX(x){ player.x = clamp(x, FIELD_L, FIELD_R); player.targetX = player.x; },
  setLaserLv(lv){ state.laserLv = lv; },
  wipe(){ for (const e of enemies) killEnemy(e, true, { src: 'snap' }); sweepDead(); },
  skipWaveClock(){ state.waveClock = 9999; },
  get layout(){ return { scale: view.scale, ox: view.ox, oy: view.oy, stageW: view.stageW, stageH: view.stageH, w: view.w, h: view.h, dpr: view.dpr }; }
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
