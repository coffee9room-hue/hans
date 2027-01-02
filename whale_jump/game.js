/* =====================================================================
   준영이 오락실 4호 — 🐳 고래 파도 점프 (WHALE JUMP)
   - 원터치 바다 러너: 탭/클릭/Space/↑ 점프 · 공중 한 번 더 = 2단 물대포 점프 · 꾹 = 활강
   - 파란 물고기(+10) · 황금 물고기(+50, 콤보 UP) · 무지개 조개(5초 거대 파도 무적 돌진)
   - 왕이빨 팩맨/상어 · 빨간 부표 · 폭탄, 하트 3개(피격 후 1.2초 무적 깜빡임)
   - 500점마다 낮 → 노을 → 별빛 밤바다 자연 전환, localStorage 최고점, Web Audio 합성 효과음
   - 외부 라이브러리 0개 · 단일 IIFE · 1280×720 논리 좌표 · 스케치북 파스텔 바다 스타일
   ===================================================================== */
(function () {
'use strict';

// ---------------------------------------------------------------- 기본 상수
var VW = 1280, VH = 720;
var WATER_Y = 462;                 // 해수면 기준선
var WHALE_X = 268;                 // 고래 고정 x
var WHALE_BASE_Y = WATER_Y - 30;   // 수면에 떠 있을 때 고래 중심 y
var GRAV = 2500;                   // 기본 중력 px/s²
var JUMP_V = 1020;                 // 1단 점프 속도 (최고 ~208px)
var DJUMP_V = 900;                 // 2단 물대포 점프 속도
var GLIDE_G = 0.22;                // 활강 중 중력 배율
var GLIDE_MAX = 215;               // 활강 최대 낙하 속도
var SHELL_TIME = 5.0;              // 무지개 조개 무적 시간(초)
var HURT_INVULN = 1.2;             // 피격 후 무적(초)
var COMBO_TIME = 3.2;              // 콤보 유지 시간(초)
var SAVE_KEY = 'whaleJump.v1';
var FONT = '"Noto Sans KR","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
var WHALE_RX = 40, WHALE_RY = 30;  // 고래 판정 반지름(관대하게)

// ---------------------------------------------------------------- 유틸
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function rand(a, b) { return a + Math.random() * (b - a); }
function easeOut(t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t) * (1 - t); }
function easeInOut(t) { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function rr(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// ---------------------------------------------------------------- 저장소
var Store = {
  get: function (k, d) {
    try { var v = window.localStorage.getItem(k); return v == null ? d : JSON.parse(v); }
    catch (e) { return d; }
  },
  set: function (k, v) {
    try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 사생활 보호 모드 등 */ }
  }
};

// ---------------------------------------------------------------- 사운드 (Web Audio 합성)
var Sound = {
  ctx: null, master: null, muted: false, last: '', count: 0, log: {}, noiseBuf: null,
  init: function () {
    if (this.ctx) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    } catch (e) { this.ctx = null; }
  },
  unlock: function () {
    this.init();
    if (!this.ctx) return;
    try { if (this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) {}
  },
  setMuted: function (m) {
    this.muted = !!m;
    if (this.master) { try { this.master.gain.value = this.muted ? 0 : 0.5; } catch (e) {} }
    this.bgmSync(false);
  },
  // BGM (Suno 'Rainbow Wave Hop' · 77.60초 루프)
  bgm: null, bgmWanted: false,
  bgmInit: function () {
    if (this.bgm) return this.bgm;
    try {
      var a = new Audio('assets/bgm.mp3');
      a.loop = true; a.volume = 0.36; a.preload = 'auto';
      this.bgm = a;
    } catch (e) { this.bgm = null; }
    return this.bgm;
  },
  bgmSync: function (restart) {
    var a = this.bgmInit();
    if (!a) return;
    if (!this.bgmWanted || this.muted || document.hidden) { try { a.pause(); } catch (e) { return; } return; }
    if (restart) { try { a.currentTime = 0; } catch (e) { /* ignore */ } }
    try { var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* ignore */ }
  },
  bgmSet: function (on, restart) { this.bgmWanted = !!on; this.bgmSync(restart); },
  tone: function (f0, f1, dur, type, vol, delay, attack) {
    var c = this.ctx; if (!c) return;
    try {
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(Math.max(30, f0), t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
      var a = attack == null ? 0.008 : attack;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.25), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  },
  noise: function (dur, vol, f0, f1, q, delay, type) {
    var c = this.ctx; if (!c) return;
    try {
      if (!this.noiseBuf) {
        var len = Math.floor(c.sampleRate * 0.6);
        var buf = c.createBuffer(1, len, c.sampleRate);
        var d = buf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
      var flt = c.createBiquadFilter(); flt.type = type || 'bandpass';
      flt.frequency.setValueAtTime(Math.max(40, f0 || 1000), t0);
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1 || (f0 || 1000)), t0 + dur);
      flt.Q.value = q || 0.9;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.2), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(flt); flt.connect(g); g.connect(this.master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    } catch (e) {}
  },
  play: function (name) {
    this.last = name; this.count++; this.log[name] = (this.log[name] || 0) + 1;
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    switch (name) {
      case 'jump':
        this.tone(360, 780, 0.16, 'triangle', 0.30);
        this.noise(0.12, 0.10, 1800, 600, 0.8);
        break;
      case 'double':
        this.noise(0.24, 0.26, 2200, 380, 0.7);
        this.tone(520, 980, 0.12, 'sine', 0.26);
        this.tone(760, 1380, 0.14, 'sine', 0.22, 0.06);
        break;
      case 'land':
        this.noise(0.14, 0.14, 900, 250, 0.7);
        break;
      case 'fish': {
        var m = 1 + Math.min(10, S.combo) * 0.05;
        this.tone(880 * m, 1320 * m, 0.09, 'triangle', 0.26);
        this.tone(1320 * m, 1760 * m, 0.07, 'sine', 0.14, 0.045);
        break;
      }
      case 'gold':
        [660, 880, 1100, 1320].forEach(function (f, i) { Sound.tone(f, f * 1.05, 0.12, 'triangle', 0.24, i * 0.055); });
        this.tone(1760, 2200, 0.2, 'sine', 0.14, 0.2);
        break;
      case 'shell':
        [523, 659, 784, 1047, 1319].forEach(function (f, i) { Sound.tone(f, f, 0.14, 'triangle', 0.26, i * 0.07); });
        this.noise(0.5, 0.14, 3000, 6000, 0.6, 0.05, 'highpass');
        break;
      case 'shellEnd':
        this.tone(880, 620, 0.16, 'sine', 0.16);
        this.tone(620, 420, 0.2, 'sine', 0.14, 0.1);
        break;
      case 'smash':
        this.noise(0.18, 0.28, 1400, 300, 0.8);
        this.tone(240, 70, 0.18, 'square', 0.2);
        break;
      case 'hit':
        this.tone(320, 110, 0.3, 'sawtooth', 0.28);
        this.noise(0.22, 0.22, 900, 200, 0.8);
        break;
      case 'gameover':
        [523, 392, 330, 262].forEach(function (f, i) { Sound.tone(f, f * 0.94, i === 3 ? 0.5 : 0.24, 'triangle', 0.28, i * 0.2); });
        break;
      case 'combo':
        this.tone(1568, 1568, 0.07, 'sine', 0.2);
        this.tone(2093, 2093, 0.09, 'sine', 0.16, 0.05);
        break;
      case 'start':
        [392, 523, 784].forEach(function (f, i) { Sound.tone(f, f, 0.11, 'triangle', 0.26, i * 0.075); });
        break;
      case 'wave':
        this.noise(0.7, 0.13, 500, 1600, 0.7, 0, 'bandpass');
        break;
      default: break;
    }
  }
};

// ---------------------------------------------------------------- 상태
var S = {
  state: 'loading', ready: false,
  t: 0,                        // 화면 애니메이션 시간(일시정지 중엔 멈춤)
  score: 0, best: 0, startBest: 0, hearts: 3, maxHearts: 3,
  combo: 0, comboT: 0, bestCombo: 0, comboTimer: COMBO_TIME,
  fishCount: 0, goldCount: 0, shellCount: 0, smashCount: 0,
  dist: 0, distAcc: 0, playTime: 0, speed: 330, scroll: 0,
  themeCur: 0, themePrev: 0, themeMix: 1, themeDur: 2.4,
  shellT: 0, invulnT: 0,
  lastHitKind: '',            // 마지막 피격 원인('bomb'/'shark'/'buoy'/'chomper')
  hitStop: 0, shake: 0, flash: 0, scorePop: 0,
  banner: null,
  muted: false, showHintT: 0, touch: false,
  gameOverT: 0, newBest: false, titleScroll: 0
};

var P = {
  x: WHALE_X, y: WHALE_BASE_Y, vy: 0, jumps: 0, grounded: true, air: 0,
  tilt: 0, cut: false, blinkT: 2.0, blinkDur: 0, glide: false,
  spoutT: 2.0, spoutNext: 0, squash: 0,
  mouthOpen: 0, mouthTarget: 0, chompT: 0, sootT: 0   // 입 벌림(0~1) · 냠! 닫힘 타이머 · 폭탄 그을음
};

var input = { keyJump: false, pointers: {} , pointerCount: 0 };

var pickups = [];
var hazards = [];
var particles = [];
var floaters = [];

var D = { nextT: 0.55, goldT: 3.6, shellT: 7.5 };

var IMG = { cover: null };
var coverReady = false;
var grainCanvas = null;
var grainPattern = null;

// DOM 참조 (init에서 채움)
var canvas = null, ctx = null;
var btnMute = null, btnPause = null, btnBack = null;

// ---------------------------------------------------------------- 테마 (낮 → 노을 → 별빛 밤바다)
var THEMES = [
  {
    key: 'day', name: '낮의 바다', icon: '🌞', banner: '☀️ 낮의 바다!',
    sky: ['#7fd7ff', '#b8efff', '#fff6d8'],
    sea0: '#58cdf0', sea1: '#2fa8dd', sea2: '#1a7db8',
    bands: ['rgba(255,255,255,0.20)', 'rgba(120,220,250,0.45)', 'rgba(60,180,230,0.55)', 'rgba(25,140,205,0.75)'],
    foam: '#ffffff', cloud: '#ffffff', cloudShade: '#cfeafa',
    hill: '#9fdcb4', hill2: '#7ecfa8',
    sun: '#ffe066', sunGlow: 'rgba(255,235,150,0.6)', tint: 'rgba(255,255,255,0)'
  },
  {
    key: 'sunset', name: '노을 바다', icon: '🌅', banner: '🌅 노을 바다!',
    sky: ['#ff8a6a', '#ffb678', '#ffe0a3'],
    sea0: '#ff9f7e', sea1: '#8a78c4', sea2: '#3f4f9e',
    bands: ['rgba(255,220,170,0.30)', 'rgba(255,170,130,0.45)', 'rgba(120,110,190,0.5)', 'rgba(55,65,150,0.72)'],
    foam: '#fff2e0', cloud: '#ffd9c2', cloudShade: '#e89a86',
    hill: '#c48fb5', hill2: '#8f6fae',
    sun: '#ffb347', sunGlow: 'rgba(255,170,90,0.6)', tint: 'rgba(255,140,80,0.05)'
  },
  {
    key: 'night', name: '별빛 밤바다', icon: '🌙', banner: '🌙 별빛 밤바다!',
    sky: ['#0b1a46', '#182f6d', '#2d4f95'],
    sea0: '#1d4b8d', sea1: '#143468', sea2: '#0a1f47',
    bands: ['rgba(140,190,255,0.18)', 'rgba(90,150,230,0.35)', 'rgba(40,100,190,0.5)', 'rgba(20,60,140,0.72)'],
    foam: '#cfe4ff', cloud: '#3a5592', cloudShade: '#26396e',
    hill: '#1f3f7e', hill2: '#16305f',
    sun: '#fff3b0', sunGlow: 'rgba(200,220,255,0.4)', tint: 'rgba(10,20,60,0.08)'
  }
];

var STARS = (function () {
  var rng = mulberry32(20270102), a = [];
  for (var i = 0; i < 74; i++) {
    a.push({ x: rng() * VW, y: rng() * (WATER_Y - 80) + 12, r: 1.2 + rng() * 2.4, ph: rng() * 6.28, spd: 1.2 + rng() * 2.6 });
  }
  return a;
})();

var CLOUDS = [
  { x: 110, y: 132, s: 1.0, spd: 8 },
  { x: 520, y: 82, s: 0.7, spd: 5 },
  { x: 880, y: 190, s: 0.85, spd: 9 },
  { x: 1200, y: 96, s: 0.6, spd: 6 }
];

// ---------------------------------------------------------------- 스코어/테마
function saveProgress() { Store.set(SAVE_KEY, { best: S.best, muted: S.muted }); }

function syncTheme() {
  var band = Math.floor(S.score / 500);
  var idx = ((band % 3) + 3) % 3;
  if (idx !== S.themeCur) {
    S.themePrev = S.themeCur;
    S.themeCur = idx;
    S.themeMix = 0;
    S.themeDur = 2.4;
    showBanner(THEMES[idx].banner, 1.6, '#ffffff');
    if (S.state === 'playing') Sound.play('wave');
  }
}

function addScore(n) {
  S.score += n;
  S.scorePop = 1;
  if (S.score > S.best) S.best = S.score;
  if (S.score % 25 === 0) saveProgress();
  syncTheme();
}

function showBanner(text, dur, col) { S.banner = { text: text, t: 0, dur: dur || 1.4, col: col || '#ffffff' }; }

// ---------------------------------------------------------------- 파티클/플로터
function addParticle(p) {
  if (particles.length > 460) particles.shift();
  p.maxLife = p.life; p.t = 0;
  if (p.rot == null) p.rot = 0;
  if (p.vr == null) p.vr = 0;
  particles.push(p);
  return p;
}
function fxDrop(x, y, vx, vy, size, col, life) {
  addParticle({ type: 'drop', x: x, y: y, vx: vx, vy: vy, g: 1900, life: life || 0.7, size: size || 4, col: col || '#bfeaff' });
}
function fxRing(x, y, r0, r1, col, life, flat) {
  addParticle({ type: 'ring', x: x, y: y, vx: 0, vy: 0, g: 0, life: life || 0.5, size: r0 || 8, r1: r1 || 70, col: col || '#ffffff', flat: flat !== false });
}
function fxStar(x, y, vx, vy, size, col, life) {
  addParticle({ type: 'star', x: x, y: y, vx: vx, vy: vy, g: 420, life: life || 0.7, size: size || 8, col: col || '#ffe066', vr: rand(-5, 5) });
}
function fxConfetti(x, y, n, cols) {
  for (var i = 0; i < n; i++) {
    addParticle({
      type: 'confetti', x: x + rand(-18, 18), y: y + rand(-14, 14),
      vx: rand(-230, 230), vy: rand(-330, -60), g: 620,
      life: rand(0.6, 1.15), size: rand(5, 9), col: cols[i % cols.length], vr: rand(-9, 9), rot: rand(0, 6)
    });
  }
}
function fxSplashAt(x, y, n) {
  for (var i = 0; i < n; i++) {
    fxDrop(x + rand(-26, 26), y - rand(0, 8), rand(-160, 160), rand(-360, -120), rand(3, 7), i % 3 ? '#d9f4ff' : '#8fd8ff', rand(0.45, 0.8));
  }
  fxRing(x, y, 8, 70 + n * 3, '#ffffff', 0.5);
}
function floatText(text, x, y, col, size) {
  floaters.push({ text: text, x: clamp(x, 90, VW - 90), y: y, t: 0, dur: 0.95, col: col || '#ffffff', size: size || 28 });
  if (floaters.length > 24) floaters.shift();
}
function floatBubble(text, x, y, col, size) {
  floaters.push({ text: text, x: clamp(x, 110, VW - 110), y: y, t: 0, dur: 1.1, col: col || '#e0453e', size: size || 32, bubble: true });
  if (floaters.length > 24) floaters.shift();
}

function updateParticles(dt) {
  for (var i = particles.length - 1; i >= 0; i--) {
    var p = particles[i];
    p.t += dt;
    if (p.t >= p.maxLife) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.g) p.vy += p.g * dt;
    p.rot += p.vr * dt;
  }
}
function updateFloaters(dt) {
  for (var i = floaters.length - 1; i >= 0; i--) {
    var f = floaters[i];
    f.t += dt; f.y -= 58 * dt;
    if (f.t >= f.dur) floaters.splice(i, 1);
  }
}

// ---------------------------------------------------------------- 입력 상태
function isHolding() { return input.keyJump || input.pointerCount > 0; }

function releaseAllInput() {
  input.keyJump = false;
  input.pointers = {};
  input.pointerCount = 0;
}

// ---------------------------------------------------------------- 게임 흐름
function resetWhale() {
  P.x = WHALE_X; P.y = WHALE_BASE_Y; P.vy = 0; P.jumps = 0; P.grounded = true; P.air = 0;
  P.tilt = 0; P.cut = false; P.blinkT = 2.0; P.blinkDur = 0; P.glide = false;
  P.spoutT = 1.6; P.spoutNext = 0; P.squash = 0;
  P.mouthOpen = 0; P.mouthTarget = 0; P.chompT = 0; P.sootT = 0;
}

function startGame() {
  S.state = 'playing';
  S.score = 0; S.startBest = S.best; S.hearts = S.maxHearts;
  S.combo = 0; S.comboT = 0; S.bestCombo = 0; S.comboTimer = COMBO_TIME;
  S.fishCount = 0; S.goldCount = 0; S.shellCount = 0; S.smashCount = 0;
  S.dist = 0; S.distAcc = 0; S.playTime = 0; S.speed = 330; S.scroll = 0;
  S.themeCur = 0; S.themePrev = 0; S.themeMix = 1; S.themeDur = 2.4;
  S.shellT = 0; S.invulnT = 0; S.lastHitKind = ''; S.hitStop = 0; S.shake = 0; S.flash = 0; S.scorePop = 0;
  S.banner = null; S.showHintT = 6.0; S.gameOverT = 0; S.newBest = false;
  pickups.length = 0; hazards.length = 0; particles.length = 0; floaters.length = 0;
  resetWhale();
  D.nextT = 0.55; D.goldT = 3.6; D.shellT = 7.5;
  releaseAllInput();
  Sound.play('start');
  Sound.bgmSet(true, true);
  showBanner('🐳 바다로 출발!', 1.1, '#ffffff');
  updateUIButtons();
}

function gameOver() {
  if (S.state === 'gameover') return;
  S.state = 'gameover';
  S.gameOverT = 0;
  S.newBest = S.score > S.startBest;
  if (S.newBest) S.best = S.score;
  saveProgress();
  Sound.play('gameover');
  Sound.bgmSet(false);
  if (S.newBest) {
    for (var i = 0; i < 3; i++) fxConfetti(rand(300, 980), rand(90, 200), 18, ['#ff6b6b', '#ffb84d', '#ffe66d', '#7ef29a', '#6bc8ff', '#c79bff']);
  }
  releaseAllInput();
  updateUIButtons();
}

function togglePause() {
  if (S.state === 'playing') {
    S.state = 'paused';
    Sound.bgmSet(false);
    releaseAllInput();
    saveProgress();
    updateUIButtons();
  } else if (S.state === 'paused') {
    S.state = 'playing';
    Sound.bgmSet(true, false);
    updateUIButtons();
  }
}

function toTitle() {
  S.state = 'title';
  Sound.bgmSet(false);
  releaseAllInput();
  pickups.length = 0; hazards.length = 0; particles.length = 0; floaters.length = 0;
  S.banner = null;
  resetWhale();
  updateUIButtons();
}

function toggleMute() {
  S.muted = !S.muted;
  Sound.setMuted(S.muted);
  Sound.unlock();
  saveProgress();
  updateUIButtons();
}

function updateUIButtons() {
  if (btnMute) {
    btnMute.textContent = S.muted ? '🔇' : '🔊';
    btnMute.title = S.muted ? '소리 켜기 (M)' : '음소거 (M)';
    btnMute.setAttribute('aria-label', S.muted ? '소리 켜기' : '음소거');
    btnMute.setAttribute('aria-pressed', S.muted ? 'true' : 'false');
  }
  if (btnPause) {
    var show = (S.state === 'playing' || S.state === 'paused');
    btnPause.style.display = show ? '' : 'none';
    btnPause.textContent = S.state === 'paused' ? '▶' : '⏸';
    btnPause.title = S.state === 'paused' ? '계속하기 (P)' : '일시정지 (P)';
    btnPause.setAttribute('aria-label', S.state === 'paused' ? '계속하기' : '일시정지');
  }
  if (document.body) {
    document.body.classList.toggle('is-playing', S.state === 'playing');
    document.body.classList.toggle('is-ready', S.ready);
  }
}

function uiRects() {
  return {
    start: { x: 372 - 186, y: 492 - 47, w: 372, h: 94 },
    resume: { x: 640 - 160, y: 408 - 40, w: 320, h: 80 },
    again: { x: 640 - 170, y: 500 - 42, w: 340, h: 84 },
    back: { x: 640 - 165, y: 598 - 28, w: 330, h: 56 }
  };
}

function goArcade() { window.location.href = '../junyoung_arcade/'; }

// ---------------------------------------------------------------- 점프
function pressJump() {
  if (S.state !== 'playing' || S.hitStop > 0) return;
  if (P.grounded) {
    P.grounded = false; P.vy = -JUMP_V; P.jumps = 1; P.cut = false; P.air = 0; P.squash = 0;
    Sound.play('jump');
    fxRing(P.x, WATER_Y + 10, 16, 92, '#ffffff', 0.45);
    for (var i = 0; i < 8; i++) fxDrop(P.x + rand(-46, 40), WATER_Y + 8, rand(-120, 120), rand(-300, -110), rand(3, 6), '#d9f4ff', rand(0.4, 0.7));
  } else if (P.jumps < 2) {
    P.vy = -DJUMP_V; P.jumps = 2; P.cut = false;
    Sound.play('double');
    // 물대포! — 아래로 향한 물줄기 + 고리
    fxRing(P.x, P.y + 30, 12, 110, '#c9f1ff', 0.4, false);
    for (var k = 0; k < 16; k++) fxDrop(P.x + rand(-30, 20), P.y + 26, rand(-230, 120), rand(60, 420), rand(4, 8), k % 2 ? '#e6f8ff' : '#7fd0ff', rand(0.35, 0.65));
    fxStar(P.x, P.y - 10, 0, -20, 16, '#ffffff', 0.35);
    floatText('물대포!', P.x, P.y - 78, '#d9f4ff', 26);
  }
}

function onJumpRelease() {
  if (S.state !== 'playing') return;
  if (!P.grounded && P.vy < -240 && !P.cut) { P.vy *= 0.55; P.cut = true; }
}

// ---------------------------------------------------------------- 스폰
function hy(h) { return WHALE_BASE_Y - h; }
function tier() { return Math.min(4, Math.floor(S.score / 250)); }

function spawnPickup(kind, x, y) {
  var r = kind === 'shell' ? 30 : (kind === 'gold' ? 27 : 24);
  var p = { kind: kind, x: x, y: y, r: r, t: Math.random() * 5, phase: Math.random() * Math.PI * 2 };
  pickups.push(p);
  return p;
}

function spawnFishArc(x, count, opt) {
  opt = opt || {};
  var n = count || 5;
  var base = opt.base == null ? 62 : opt.base;
  var amp = opt.amp == null ? 120 : opt.amp;
  for (var i = 0; i < n; i++) {
    var u = n === 1 ? 0.5 : i / (n - 1);
    spawnPickup('fish', x + i * 56, hy(base + Math.sin(u * Math.PI) * amp));
  }
}
function spawnFishLine(x, count, h, step) {
  for (var i = 0; i < count; i++) spawnPickup('fish', x + i * (step || 54), hy(h + Math.sin(i * 1.2) * 10));
}

function spawnHazard(kind, x, opt) {
  opt = opt || {};
  var hz = { kind: kind, x: x, t: 0, dead: false, phase: Math.random() * Math.PI * 2, rx: 24, ry: 26 };
  if (kind === 'shark') {
    hz.mode = 'warn';
    hz.leapT = 0;
    hz.dur = 0.96;
    hz.leapH = opt.leapH != null ? opt.leapH : 100;
    hz.y = WATER_Y + 60;
    hz.rx = 44; hz.ry = 46;
    // 0.77초 뒤 고래 x에 도달할 때 u≈0.8(내려오는 구간)에서 교차하도록
    hz.triggerX = opt.triggerX != null ? opt.triggerX : (WHALE_X + S.speed * 0.77);
  } else if (kind === 'chomper') {
    hz.y = WATER_Y - 36;
    hz.rx = 42; hz.ry = 34;
  } else {
    hz.h = opt.h != null ? opt.h : 48;
    hz.baseY = hy(hz.h);
    hz.y = hz.baseY;
    hz.rx = 24; hz.ry = 26;
  }
  hazards.push(hz);
  return hz;
}

function spawnRandomHazard(x) {
  var tr = tier();
  var pool = [['shark', 26], ['chomper', 22], ['buoyLow', 20], ['bomb', 16 + tr * 2], ['buoyHigh', 10 + tr * 2]];
  var total = 0, i;
  for (i = 0; i < pool.length; i++) total += pool[i][1];
  var r = Math.random() * total, k = 'chomper';
  for (i = 0; i < pool.length; i++) { r -= pool[i][1]; if (r <= 0) { k = pool[i][0]; break; } }
  if (k === 'shark') return spawnHazard('shark', x);
  if (k === 'chomper') return spawnHazard('chomper', x);
  if (k === 'buoyLow') return spawnHazard('buoy', x, { h: rand(40, 56) });
  if (k === 'buoyHigh') return spawnHazard('buoy', x, { h: rand(210, 260) });
  return spawnHazard('bomb', x, { h: rand(70, 230) });
}

// ---------------------------------------------------------------- 디렉터 (스폰 스케줄)
function directorSpawn() {
  var sp = S.speed;
  var gapBase = clamp(1.42 - (sp - 330) * 0.00115, 0.74, 1.42);
  var gap = gapBase + rand(0, 0.34);
  if (S.playTime < 2.4) { spawnFishArc(1340, 5); return 0.62; }
  var tr = tier();
  var w = [
    ['fishArc', 26],
    ['fishLow', 14],
    ['fishHigh', 8 + tr * 2],
    ['hazard', 40 + tr * 3],
    ['hazardFish', 20 + tr * 3]
  ];
  if (tr >= 1) w.push(['double', 8 + tr * 2]);
  var total = 0, i;
  for (i = 0; i < w.length; i++) total += w[i][1];
  var r = Math.random() * total, kind = 'fishArc';
  for (i = 0; i < w.length; i++) { r -= w[i][1]; if (r <= 0) { kind = w[i][0]; break; } }

  if (kind === 'fishArc') { spawnFishArc(1340, 5 + (Math.random() < 0.4 ? 1 : 0)); return gap; }
  if (kind === 'fishLow') { spawnFishLine(1340, 4, rand(55, 95), 54); return gap * 0.9; }
  if (kind === 'fishHigh') {
    spawnFishArc(1340, 4, { base: 150, amp: 110 });
    spawnPickup('gold', 1340 + 1.5 * 56, hy(268));
    return gap;
  }
  if (kind === 'hazard') { spawnRandomHazard(1340); return gap; }
  if (kind === 'hazardFish') {
    // 물고기 아치(점프 보상)와 함께 나오는 장애물은 낮은 것만 — 점프로 넘고 물고기를 먹는 조합
    var lowPick = Math.random();
    if (lowPick < 0.36) spawnHazard('chomper', 1340);
    else if (lowPick < 0.68) spawnHazard('buoy', 1340, { h: rand(40, 56) });
    else spawnHazard('shark', 1340);
    spawnFishArc(1340 + 40, 4, { base: 150, amp: 100 });
    return gap + 0.1;
  }
  if (kind === 'double') {
    spawnHazard('buoy', 1340, { h: rand(42, 56) });
    if (tr >= 2 && Math.random() < 0.5) spawnHazard('bomb', 1340 + 220, { h: rand(215, 255) });
    else spawnHazard('buoy', 1340 + 240, { h: rand(42, 56) });
    return gap + 0.35;
  }
  return gap;
}

function updateDirector(dt) {
  D.shellT -= dt;
  if (D.shellT <= 0) {
    D.shellT = rand(19, 26);
    if (S.shellT <= 0) spawnPickup('shell', 1340, hy(rand(90, 150)));
  }
  D.goldT -= dt;
  if (D.goldT <= 0) {
    D.goldT = rand(4.2, 7.2);
    spawnPickup('gold', 1340, hy(rand(70, 250)));
  }
  D.nextT -= dt;
  if (D.nextT <= 0) D.nextT = directorSpawn();
}

// ---------------------------------------------------------------- 획득
function collectPickup(p, idx) {
  pickups.splice(idx, 1);
  // 냠! — 먹는 순간 입을 빠르게 닫고 한 입 냠 문구 팝업
  P.chompT = 0.16;
  if (P.mouthOpen < 0.75) P.mouthOpen = 0.75;
  fxRing(P.x + 80, P.y + 8, 6, 34, '#ffe0ea', 0.26, false);
  if (p.kind === 'fish') {
    S.fishCount++;
    S.combo++; S.comboT = S.comboTimer; if (S.combo > S.bestCombo) S.bestCombo = S.combo;
    addScore(10);
    floatText('+10', p.x, p.y - 26, '#ffffff', 30);
    floatText('냠!', P.x + 118, P.y - 76, '#fff3b0', 30);
    Sound.play('fish');
    fxStar(p.x, p.y, rand(-60, 60), rand(-90, -20), 9, '#bfeaff', 0.55);
    fxRing(p.x, p.y, 8, 46, '#ffffff', 0.35, false);
    checkComboBonus(p);
  } else if (p.kind === 'gold') {
    S.goldCount++;
    S.combo += 2; S.comboT = S.comboTimer; if (S.combo > S.bestCombo) S.bestCombo = S.combo;
    addScore(50);
    floatText('+50', p.x, p.y - 30, '#ffe066', 40);
    floatText('콤보 UP!', p.x, p.y - 76, '#ffd23e', 24);
    floatText('꿀맛!', P.x + 124, P.y - 94, '#ffe066', 36);
    Sound.play('gold');
    for (var k = 0; k < 8; k++) fxStar(p.x, p.y, rand(-160, 160), rand(-180, 40), 10, k % 2 ? '#ffe066' : '#fff7c2', 0.7);
    fxRing(p.x, p.y, 10, 80, '#ffe066', 0.45, false);
    S.flash = Math.max(S.flash, 0.22);
    checkComboBonus(p);
  } else if (p.kind === 'shell') {
    floatText('우와!', P.x + 104, P.y - 74, '#ffd6ff', 34);
    activateShell(p);
  }
}

function checkComboBonus(p) {
  if (S.combo >= 5 && S.combo % 5 === 0) {
    var bonus = Math.min(200, 30 * Math.floor(S.combo / 5));
    addScore(bonus);
    floatText('콤보 보너스 +' + bonus, P.x, P.y - 112, '#ff9de2', 30);
    Sound.play('combo');
    fxConfetti(P.x, P.y - 40, 16, ['#ff9de2', '#ffe066', '#7fe0ff', '#a8f5b0']);
  }
}

function activateShell(src) {
  S.shellT = SHELL_TIME;
  S.shellCount++;
  showBanner('🌈 무지개 파도 무적 돌진!!', 1.5, '#ffffff');
  Sound.play('shell');
  S.flash = Math.max(S.flash, 0.55);
  S.shake = Math.max(S.shake, 10);
  fxRing(P.x, P.y, 20, 240, '#ffffff', 0.6, false);
  fxRing(P.x, P.y, 10, 180, '#b9f0ff', 0.5, false);
  var cols = ['#ff6b6b', '#ffb84d', '#ffe66d', '#7ef29a', '#6bc8ff', '#c79bff'];
  for (var k = 0; k < 26; k++) fxStar(P.x + rand(-60, 60), P.y + rand(-50, 50), rand(-260, 260), rand(-260, 120), 11, cols[k % 6], 0.9);
  fxConfetti(P.x, P.y - 30, 24, cols);
  floatText('무적 돌진!', P.x, P.y - 124, '#ffffff', 34);
}

// ---------------------------------------------------------------- 피격/격파
function fxBombPuff(x, y) {
  // 만화풍 연기 팡 + 그을음 콩알
  for (var i = 0; i < 8; i++) {
    addParticle({
      type: 'smoke', x: x + rand(-24, 26), y: y - 42 + rand(-20, 14),
      vx: rand(-45, 95), vy: rand(-190, -70), g: -55,
      life: rand(0.55, 0.95), size: rand(11, 20), col: i % 3 === 0 ? '#b9c0c9' : '#eef0f2'
    });
  }
  for (var k = 0; k < 14; k++) {
    addParticle({
      type: 'soot', x: x + rand(-10, 22), y: y + rand(-16, 14),
      vx: rand(-240, 210), vy: rand(-320, -80), g: 980,
      life: rand(0.45, 0.85), size: rand(2.5, 5.5), col: k % 2 ? '#3a3f4a' : '#5a616e'
    });
  }
  fxRing(x, y, 10, 88, 'rgba(70,78,92,0.9)', 0.4, false);
}

function hurtPlayer(kind, hx, hy) {
  if (S.state !== 'playing') return;
  if (S.invulnT > 0 || S.shellT > 0) return;
  S.hearts = Math.max(0, S.hearts - 1);
  S.invulnT = HURT_INVULN;
  S.lastHitKind = kind || '';
  S.combo = 0; S.comboT = 0;
  S.hitStop = 0.09; S.shake = kind === 'bomb' ? 19 : 16; S.flash = 0.5;
  Sound.play('hit');
  var px = hx == null ? P.x + 30 : hx, py = hy == null ? P.y - 6 : hy;
  fxRing(P.x, P.y, 16, 110, '#ff8a8a', 0.45, false);
  fxConfetti(P.x, P.y, 12, ['#ff8a8a', '#ffd0a0', '#ffffff']);
  floatText('-1 ♥', P.x, P.y - 92, '#ff6b6b', 34);
  if (kind === 'bomb') {
    P.sootT = 1.0;                       // 피격 후 잠깐 그을음
    P.chompT = 0.16;                     // 놀라서 입 다문 표정
    fxBombPuff(px, py);
    floatBubble('켁!', P.x + 104, P.y - 78, '#e0453e', 34);
  } else {
    floatBubble('앗!', P.x + 104, P.y - 78, '#e0453e', 32);
  }
  if (S.hearts <= 0) gameOver();
}

function smashHazard(hz, idx) {
  hazards.splice(idx, 1);
  S.smashCount++;
  addScore(20);
  floatText('파도 격파! +20', hz.x, hz.y - 44, '#ffe066', 28);
  Sound.play('smash');
  fxConfetti(hz.x, hz.y, 14, ['#ff6b6b', '#ffb84d', '#ffe66d', '#7ef29a', '#6bc8ff', '#c79bff']);
  fxRing(hz.x, hz.y, 12, 100, '#ffffff', 0.4, false);
  S.shake = Math.max(S.shake, 8);
}

function hurtHazardFx(hz) {
  fxConfetti(hz.x, hz.y, 8, ['#ffffff', '#ffd0a0', '#ff8a8a']);
  fxRing(hz.x, hz.y, 8, 70, '#ffffff', 0.35, false);
}

function hitHazard(hz) {
  var wx = P.x, wy = P.y - 4;
  var rx, ry;
  if (hz.kind === 'shark') {
    if (hz.mode !== 'leap' || hz.leapT < 0.06) return false;
    rx = 44; ry = 46;
  } else if (hz.kind === 'chomper') { rx = 42; ry = 34; }
  else { rx = 24; ry = 26; }
  var boost = S.shellT > 0 ? 28 : 0;
  var dx = (wx - hz.x) / (rx + WHALE_RX + boost);
  var dy = (wy - hz.y) / (ry + WHALE_RY + boost);
  return dx * dx + dy * dy < 1;
}

// ---------------------------------------------------------------- 업데이트: 고래
function updateWhale(dt) {
  var holding = isHolding();
  P.blinkT -= dt;
  if (P.blinkT <= 0) { P.blinkDur = 0.14; P.blinkT = rand(2.2, 4.6); }
  if (P.blinkDur > 0) P.blinkDur -= dt;

  if (!P.grounded) {
    P.air += dt;
    var g = GRAV;
    if (holding && P.vy > 0) g = GRAV * GLIDE_G;
    P.vy += g * dt;
    if (holding && P.vy > GLIDE_MAX) P.vy = GLIDE_MAX;
    P.y += P.vy * dt;
    if (P.y >= WHALE_BASE_Y) {
      var impact = P.vy;
      P.y = WHALE_BASE_Y; P.vy = 0; P.grounded = true; P.jumps = 0; P.air = 0; P.glide = false; P.cut = false;
      P.squash = 1;
      if (impact > 380) {
        Sound.play('land');
        fxRing(P.x, WHALE_BASE_Y + 26, 12, 96, '#ffffff', 0.45);
        for (var i = 0; i < 9; i++) fxDrop(P.x + rand(-44, 40), WHALE_BASE_Y + 18, rand(-150, 90), rand(-270, -90), rand(3, 6), '#d9f4ff', 0.6);
      }
    }
  } else {
    P.y = WHALE_BASE_Y;
  }

  P.glide = !P.grounded && holding && P.vy > 40;
  var target = 0;
  if (!P.grounded) { target = clamp(P.vy / 2600, -0.30, 0.34); if (P.glide) target = 0.16; }
  P.tilt += (target - P.tilt) * Math.min(1, dt * 11);

  if (P.glide && Math.random() < dt * 30) {
    fxDrop(P.x - 70 + rand(-10, 10), P.y + 18, -S.speed * 0.35 + rand(-30, 20), rand(-10, 40), rand(2, 4), '#e6f8ff', 0.4);
  }
  if (P.squash > 0) P.squash = Math.max(0, P.squash - dt * 6);

  P.spoutT -= dt;
  if (P.grounded && P.spoutT <= 0) { P.spoutT = rand(2.8, 5.5); P.spoutNext = 1.0; }
  if (P.spoutNext > 0) P.spoutNext -= dt;

  updateWhaleMouth(dt);
  if (P.sootT > 0) P.sootT = Math.max(0, P.sootT - dt);
}

// ---------------------------------------------------------------- 고래 입 벌리기
// 앞쪽(0 < dx < 172, |dy| < 98)에 물고기·황금 물고기·무지개 조개가 들어오면
// 가까울수록 크게 입을 벌리고, 먹는 순간(chompT)엔 빠르게 다문다.
function updateWhaleMouth(dt) {
  var target = 0;
  for (var i = 0; i < pickups.length; i++) {
    var pk = pickups[i];
    var dx = pk.x - P.x, dy = pk.y - (P.y - 4);
    if (dx > -12 && dx < 172 && Math.abs(dy) < 98) {
      var d = Math.hypot(Math.max(0, dx - 26), dy * 0.9);
      var amt = clamp(1.28 - d / 175, 0.32, 1);
      if (amt > target) target = amt;
    }
  }
  // 무적 돌진 중엔 신난 입 벌린 미소 유지
  if (S.shellT > 0) target = Math.max(target, 0.82 + 0.12 * Math.sin(S.t * 14));
  P.mouthTarget = target;
  if (P.chompT > 0) {
    P.chompT = Math.max(0, P.chompT - dt);
    P.mouthOpen += (0 - P.mouthOpen) * Math.min(1, dt * 30);   // 앙! 하고 재빨리 닫힘
  } else {
    var rate = target > P.mouthOpen ? 20 : 9;
    P.mouthOpen += (target - P.mouthOpen) * Math.min(1, dt * rate);
  }
  if (P.mouthOpen < 0.004) P.mouthOpen = 0;
}

function updateWhaleIdle(dt) {
  P.blinkT -= dt;
  if (P.blinkT <= 0) { P.blinkDur = 0.14; P.blinkT = rand(2.2, 4.6); }
  if (P.blinkDur > 0) P.blinkDur -= dt;
  if (P.squash > 0) P.squash = Math.max(0, P.squash - dt * 6);
  P.spoutT -= dt;
  if (P.spoutT <= 0) { P.spoutT = rand(2.8, 5.5); P.spoutNext = 1.0; }
  if (P.spoutNext > 0) P.spoutNext -= dt;
}

// ---------------------------------------------------------------- 업데이트: 픽업/장애물
function updatePickups(dt) {
  for (var i = pickups.length - 1; i >= 0; i--) {
    var p = pickups[i];
    p.t += dt;
    p.x -= S.speed * dt;
    var mx = P.x, my = P.y - 6;
    var dx = mx - p.x, dy = my - p.y;
    var d = Math.hypot(dx, dy);
    var magR = p.kind === 'shell' ? 70 : 96;
    if (d < magR && d > 0.5) {
      var pull = Math.min(1, dt * (p.kind === 'shell' ? 6 : 11));
      p.x += dx * pull; p.y += dy * pull;
    }
    if (Math.hypot(mx - p.x, my - p.y) < p.r + 44) { collectPickup(p, i); continue; }
    if (p.x < -90 || p.y < -130 || p.y > VH + 80) pickups.splice(i, 1);
  }
}

function updateHazards(dt) {
  for (var i = hazards.length - 1; i >= 0; i--) {
    var hz = hazards[i];
    hz.t += dt;
    hz.x -= S.speed * dt;
    if (hz.kind === 'shark') {
      if (hz.mode === 'warn') {
        hz.y = WATER_Y + 60;
        if (hz.x <= hz.triggerX) {
          hz.mode = 'leap'; hz.leapT = 0;
          Sound.play('land');
          fxSplashAt(hz.x, WATER_Y + 4, 12);
        }
      } else {
        hz.leapT += dt;
        var u = hz.leapT / hz.dur;
        hz.y = WATER_Y + 36 - (hz.leapH + 66) * Math.sin(Math.PI * clamp(u, 0, 1));
        if (u >= 1) { fxSplashAt(hz.x, WATER_Y + 4, 12); hazards.splice(i, 1); continue; }
      }
    } else if (hz.kind === 'chomper') {
      hz.y = WATER_Y - 36 + Math.sin(hz.t * 7 + hz.phase) * 5;
    } else if (hz.kind === 'buoy') {
      hz.y = hz.baseY + Math.sin(hz.t * 2.4 + hz.phase) * 7;
    } else if (hz.kind === 'bomb') {
      hz.y = hz.baseY + Math.sin(hz.t * 1.9 + hz.phase) * (10 + 4 * Math.sin(hz.t * 0.7));
    }
    if (hz.x < -170) { hazards.splice(i, 1); continue; }
    if (hitHazard(hz)) {
      if (S.shellT > 0) { smashHazard(hz, i); }
      else if (S.invulnT <= 0) {
        hurtPlayer(hz.kind, (hz.x + P.x) / 2 + 12, (hz.y + P.y) / 2 - 4);
        hurtHazardFx(hz);
        hazards.splice(i, 1);
        if (S.state !== 'playing') return;
      }
    }
  }
}

// ---------------------------------------------------------------- 업데이트: 전체
function update(dt) {
  if (S.state === 'loading' || S.state === 'paused') return;
  S.t += dt;

  if (S.state === 'title') {
    updateParticles(dt);
    updateWhaleIdle(dt);
    S.titleScroll += dt * 60;
    return;
  }

  if (S.state === 'gameover') {
    S.gameOverT += dt;
    S.shake = Math.max(0, S.shake - dt * 46);
    S.flash = Math.max(0, S.flash - dt * 2.4);
    if (S.banner) { S.banner.t += dt; if (S.banner.t >= S.banner.dur) S.banner = null; }
    updateParticles(dt);
    updateFloaters(dt);
    updateWhaleIdle(dt);
    return;
  }

  // ---- playing
  S.shake = Math.max(0, S.shake - dt * 46);
  S.flash = Math.max(0, S.flash - dt * 2.4);
  S.scorePop = Math.max(0, S.scorePop - dt * 5);
  if (S.banner) { S.banner.t += dt; if (S.banner.t >= S.banner.dur) S.banner = null; }
  updateParticles(dt);
  updateFloaters(dt);

  if (S.hitStop > 0) { S.hitStop -= dt; return; }

  S.playTime += dt;
  S.showHintT = Math.max(0, S.showHintT - dt);

  S.speed = Math.min(680, 330 + S.score * 0.42 + S.playTime * 1.05);
  S.scroll += S.speed * dt;
  S.dist += S.speed * dt;
  S.distAcc += S.speed * dt;
  while (S.distAcc >= 50) { S.distAcc -= 50; addScore(1); }

  if (S.comboT > 0) {
    S.comboT -= dt;
    if (S.comboT <= 0) { S.comboT = 0; S.combo = 0; }
  }
  if (S.invulnT > 0) S.invulnT = Math.max(0, S.invulnT - dt);
  if (S.shellT > 0) {
    S.shellT -= dt;
    if (S.shellT <= 0) {
      S.shellT = 0;
      Sound.play('shellEnd');
      fxRing(P.x, P.y, 16, 150, '#ffffff', 0.4, false);
    } else if (Math.random() < dt * 42) {
      var cols = ['#ff6b6b', '#ffb84d', '#ffe66d', '#7ef29a', '#6bc8ff', '#c79bff'];
      fxStar(P.x - 90 + rand(-20, 10), P.y + rand(-40, 40), -S.speed * 0.4 + rand(-40, 40), rand(-40, 40), rand(6, 12), cols[(Math.random() * cols.length) | 0], 0.5);
    }
  }
  if (S.themeMix < 1) S.themeMix = Math.min(1, S.themeMix + dt / S.themeDur);

  updateWhale(dt);
  updateDirector(dt);
  updatePickups(dt);
  updateHazards(dt);
}

// ============================================================================
//                                 그리기
// ============================================================================

var FONT_DRAW_PX_DUMMY;
function setFont(size, weight) {
  ctx.font = (weight || 900) + ' ' + size + 'px ' + FONT;
}
function strokeFillText(text, x, y, size, fill, stroke, strokeW, align, weight) {
  ctx.save();
  setFont(size, weight || 900);
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeW || Math.max(4, size * 0.18);
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawSparkle(x, y, r, col, stroke) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (var i = 0; i < 8; i++) {
    var a = i * Math.PI / 4;
    var rr2 = (i % 2 === 0) ? r : r * 0.3;
    var px = Math.cos(a) * rr2, py = Math.sin(a) * rr2;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = col; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1.5, r * 0.18); ctx.stroke(); }
  ctx.restore();
}

function makeGrain() {
  var c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  var g = c.getContext('2d');
  for (var i = 0; i < 2400; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,' + (0.05 + Math.random() * 0.1) + ')' : 'rgba(70,90,120,' + (0.02 + Math.random() * 0.05) + ')';
    var x = Math.random() * 256, y = Math.random() * 256;
    g.fillRect(x, y, 1 + Math.random() * 2.2, 1);
  }
  for (var k = 0; k < 26; k++) {
    g.strokeStyle = 'rgba(255,255,255,0.06)';
    g.lineWidth = 1;
    var sx = Math.random() * 256, sy = Math.random() * 256;
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + rand(-16, 16), sy + rand(-10, 10)); g.stroke();
  }
  return c;
}

function drawGrain() {
  if (!grainCanvas) return;
  if (!grainPattern) grainPattern = ctx.createPattern(grainCanvas, 'repeat');
  if (!grainPattern) return;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = grainPattern;
  ctx.fillRect(0, 0, VW, VH);
  ctx.restore();
}

// ---------------------------------------------------------------- 배경 (하늘·해·달·구름·언덕·바다)
function drawBackdrop(idx, alpha, scroll) {
  var T = THEMES[idx];
  ctx.save();
  ctx.globalAlpha = alpha;
  var sky = ctx.createLinearGradient(0, 0, 0, WATER_Y + 30);
  sky.addColorStop(0, T.sky[0]); sky.addColorStop(0.55, T.sky[1]); sky.addColorStop(1, T.sky[2]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);

  if (T.key === 'day') drawSun(1085, 118, 56, T);
  else if (T.key === 'sunset') drawSunsetSun(900, 404, 96, T);
  else drawNightSky(T, scroll);

  drawClouds(T, scroll);
  drawHills(T, scroll);
  drawSea(T, scroll);
  if (T.tint && T.tint !== 'rgba(255,255,255,0)') { ctx.fillStyle = T.tint; ctx.fillRect(0, 0, VW, VH); }
  ctx.restore();
}

function drawSun(x, y, r, T) {
  ctx.save();
  var gl = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.6);
  gl.addColorStop(0, T.sunGlow); gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(x, y); ctx.rotate(S.t * 0.25);
  ctx.fillStyle = T.sun;
  for (var i = 0; i < 12; i++) {
    ctx.rotate(Math.PI * 2 / 12);
    ctx.beginPath(); ctx.moveTo(r + 10, -7); ctx.lineTo(r + (i % 2 ? 26 : 38), 0); ctx.lineTo(r + 10, 7); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = T.sun; ctx.fill();
  ctx.strokeStyle = 'rgba(180,120,20,0.55)'; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = '#8a5a1a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x - r * 0.32, y - r * 0.08, r * 0.16, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + r * 0.32, y - r * 0.08, r * 0.16, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y + r * 0.18, r * 0.34, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  ctx.fillStyle = 'rgba(255,120,80,0.45)';
  ctx.beginPath(); ctx.ellipse(x - r * 0.52, y + r * 0.22, r * 0.16, r * 0.10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + r * 0.52, y + r * 0.22, r * 0.16, r * 0.10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawSunsetSun(x, y, r, T) {
  ctx.save();
  var gl = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 2.8);
  gl.addColorStop(0, T.sunGlow); gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 2.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  var g = ctx.createLinearGradient(0, y - r, 0, y + r);
  g.addColorStop(0, '#ffe27a'); g.addColorStop(0.55, '#ffb347'); g.addColorStop(1, '#ff7a4d');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(180,80,30,0.5)'; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = '#8a3a1a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x - r * 0.32, y - r * 0.1, r * 0.17, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + r * 0.32, y - r * 0.1, r * 0.17, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y + r * 0.2, r * 0.34, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  ctx.fillStyle = 'rgba(255,90,70,0.4)';
  ctx.beginPath(); ctx.ellipse(x - r * 0.55, y + r * 0.24, r * 0.17, r * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + r * 0.55, y + r * 0.24, r * 0.17, r * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  // 노을 구름 띠
  ctx.fillStyle = 'rgba(255,220,170,0.35)';
  rr(ctx, x - r * 1.9, y + r * 0.5, r * 3.8, 10, 5); ctx.fill();
  rr(ctx, x - r * 1.6, y + r * 0.74, r * 3.2, 9, 4.5); ctx.fill();
  ctx.restore();
}

function drawNightSky(T, scroll) {
  // 별
  for (var i = 0; i < STARS.length; i++) {
    var st = STARS[i];
    var tw = 0.55 + 0.45 * Math.sin(S.t * st.spd + st.ph);
    ctx.save();
    ctx.globalAlpha = ctx.globalAlpha * tw;
    if (st.r > 2.8) drawSparkle(st.x, st.y, st.r * 2.1, '#fff8d0', null);
    else { ctx.fillStyle = '#fff8d0'; ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  // 달
  var mx = 1088, my = 120, mr = 48;
  ctx.save();
  var gl = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 2.4);
  gl.addColorStop(0, T.sunGlow); gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(mx, my, mr * 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3b8'; ctx.fill();
  ctx.strokeStyle = 'rgba(180,150,60,0.5)'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = 'rgba(230,205,120,0.55)';
  ctx.beginPath(); ctx.ellipse(mx - 20, my - 16, 10, 7, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(mx + 16, my + 14, 12, 8, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(mx + 24, my - 20, 6, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#6a5a2a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(mx - mr * 0.3, my - 2, mr * 0.16, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.beginPath(); ctx.arc(mx + mr * 0.3, my - 2, mr * 0.16, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.beginPath(); ctx.arc(mx, my + mr * 0.22, mr * 0.26, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  ctx.restore();
}

function paintCloud(x, y, s, col, shade) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(-56, 8, 30, 0, Math.PI * 2);
  ctx.arc(-18, -8, 40, 0, Math.PI * 2);
  ctx.arc(26, -2, 34, 0, Math.PI * 2);
  ctx.arc(62, 12, 26, 0, Math.PI * 2);
  ctx.rect(-56, 8, 120, 30);
  ctx.fill();
  ctx.fillStyle = shade; ctx.globalAlpha *= 0.55;
  ctx.beginPath(); ctx.ellipse(4, 34, 64, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawClouds(T, scroll) {
  var span = VW + 380;
  for (var i = 0; i < CLOUDS.length; i++) {
    var c = CLOUDS[i];
    var x = ((c.x - scroll * 0.045 * c.s - S.t * c.spd) % span + span) % span - 190;
    paintCloud(x, c.y, c.s, T.cloud, T.cloudShade);
  }
}

function drawHills(T, scroll) {
  ctx.save();
  var off = (scroll * 0.02) % 900;
  for (var k = 0; k < 2; k++) {
    var bx = 300 + k * 900 - off;
    ctx.fillStyle = T.hill2;
    ctx.beginPath(); ctx.moveTo(bx - 190, WATER_Y + 6);
    ctx.quadraticCurveTo(bx - 90, WATER_Y - 64, bx, WATER_Y - 36);
    ctx.quadraticCurveTo(bx + 100, WATER_Y - 86, bx + 210, WATER_Y + 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = T.hill;
    ctx.beginPath(); ctx.moveTo(bx + 120, WATER_Y + 6);
    ctx.quadraticCurveTo(bx + 200, WATER_Y - 46, bx + 300, WATER_Y - 14);
    ctx.quadraticCurveTo(bx + 360, WATER_Y - 22, bx + 430, WATER_Y + 6);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawSea(T, scroll) {
  var g = ctx.createLinearGradient(0, WATER_Y - 4, 0, VH);
  g.addColorStop(0, T.sea0); g.addColorStop(0.42, T.sea1); g.addColorStop(1, T.sea2);
  ctx.fillStyle = g; ctx.fillRect(0, WATER_Y - 2, VW, VH - WATER_Y + 2);
  ctx.save();
  ctx.globalAlpha *= 0.5; ctx.strokeStyle = T.foam; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, WATER_Y); ctx.lineTo(VW, WATER_Y); ctx.stroke();
  ctx.restore();

  var rows = [
    { y: WATER_Y + 14, amp: 6, wl: 170, spd: 0.55, lw: 3.5, a: 0.6 },
    { y: WATER_Y + 70, amp: 9, wl: 230, spd: 0.32, lw: 4.5, a: 0.55 },
    { y: WATER_Y + 140, amp: 12, wl: 300, spd: 0.2, lw: 5.5, a: 0.5 },
    { y: WATER_Y + 218, amp: 14, wl: 380, spd: 0.12, lw: 6.5, a: 0.45 }
  ];
  for (var r = 0; r < rows.length; r++) {
    var R = rows[r];
    var off = scroll * R.spd;
    var x, yy;
    // 아래쪽 밴드 채우기
    ctx.save();
    ctx.beginPath();
    for (x = -20; x <= VW + 20; x += 12) {
      yy = R.y + Math.sin((x + off) / R.wl * Math.PI * 2) * R.amp + Math.sin((x + off * 1.6) / (R.wl * 0.47) * Math.PI * 2) * R.amp * 0.35;
      if (x === -20) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.lineTo(VW + 20, VH + 10); ctx.lineTo(-20, VH + 10); ctx.closePath();
    ctx.fillStyle = T.bands[r]; ctx.fill();
    ctx.restore();
    // 물결 마루 흰 선
    ctx.save();
    ctx.beginPath();
    for (x = -20; x <= VW + 20; x += 12) {
      yy = R.y + Math.sin((x + off) / R.wl * Math.PI * 2) * R.amp + Math.sin((x + off * 1.6) / (R.wl * 0.47) * Math.PI * 2) * R.amp * 0.35;
      if (x === -20) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.strokeStyle = T.foam; ctx.globalAlpha *= R.a; ctx.lineWidth = R.lw;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
  }
}

function drawFrontWave() {
  var T = THEMES[S.themeCur];
  var off = S.scroll * 0.85;
  var x, yy;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-20, VH + 10);
  ctx.lineTo(-20, WATER_Y + 4);
  for (x = -20; x <= VW + 20; x += 14) {
    yy = WATER_Y + 7 + Math.sin((x + off) / 120 * Math.PI * 2) * 7 + Math.sin((x + off * 1.4) / 61 * Math.PI * 2) * 3;
    ctx.lineTo(x, yy);
  }
  ctx.lineTo(VW + 20, VH + 10); ctx.closePath();
  ctx.fillStyle = T.sea1; ctx.globalAlpha = 0.5; ctx.fill();
  ctx.globalAlpha = 0.95; ctx.strokeStyle = T.foam; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  for (x = -20; x <= VW + 20; x += 14) {
    yy = WATER_Y + 7 + Math.sin((x + off) / 120 * Math.PI * 2) * 7 + Math.sin((x + off * 1.4) / 61 * Math.PI * 2) * 3;
    if (x === -20) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
  }
  ctx.stroke();
  // 흰 거품 덩어리
  ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.9;
  for (var i = 0; i < 8; i++) {
    var fx = ((i * 190 - off * 0.9) % (VW + 160) + (VW + 160)) % (VW + 160) - 80;
    var fy = WATER_Y + 4 + Math.sin((fx + off) / 120 * Math.PI * 2) * 6;
    ctx.beginPath(); ctx.arc(fx, fy, 8 + (i % 3) * 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(fx + 14, fy + 3, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawAmbientBubbles() {
  ctx.save();
  var span = VW + 80;
  for (var i = 0; i < 10; i++) {
    var x = (((i * 137 - S.scroll * 0.12) % span) + span) % span - 40;
    var ph = (S.t * (0.2 + (i % 3) * 0.06) + i * 0.37) % 1;
    var y = VH + 10 - ph * (VH - WATER_Y + 30);
    if (y < WATER_Y + 14) continue;
    var r = 3 + (i % 4) * 1.6;
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 * (1 - ph) + 0.1) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- 고래
function whaleBodyPath(c) {
  c.beginPath();
  c.moveTo(90, 4);
  c.bezierCurveTo(88, -34, 48, -54, -4, -54);
  c.bezierCurveTo(-50, -54, -82, -32, -90, -4);
  c.bezierCurveTo(-92, 24, -62, 46, -14, 50);
  c.bezierCurveTo(38, 54, 80, 38, 90, 4);
  c.closePath();
}
function whaleTailPath(c) {
  c.beginPath();
  c.moveTo(-78, -6);
  c.bezierCurveTo(-100, -18, -122, -44, -142, -50);
  c.bezierCurveTo(-146, -24, -134, -6, -110, 0);
  c.bezierCurveTo(-132, 10, -140, 30, -132, 44);
  c.bezierCurveTo(-112, 36, -94, 18, -78, 8);
  c.closePath();
}

function drawWhaleSpout(lx, ly, level) {
  ctx.save();
  ctx.translate(lx, ly);
  ctx.strokeStyle = '#e9f8ff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (var s = -1; s <= 1; s += 2) {
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(s * 22, -30 * level, s * 34, -14 * level);
    ctx.stroke();
  }
  ctx.fillStyle = '#cdeeff';
  for (var i = 0; i < 5; i++) {
    var ph = (S.t * 2.2 + i * 0.23) % 1;
    var sx = (i % 2 ? 1 : -1) * (14 + i * 5) * level;
    var sy = -6 - Math.sin(ph * Math.PI) * 36 * level + ph * 10;
    ctx.beginPath(); ctx.arc(sx, sy, 3.2 - ph * 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawGlideWings() {
  ctx.save();
  ctx.strokeStyle = 'rgba(230,248,255,0.9)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (var k = 0; k < 2; k++) {
    var sd = k === 0 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(-20, 30);
    ctx.quadraticCurveTo(-46, 30 + sd * 26, -84, 22 + sd * 30);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-30, 18);
    ctx.quadraticCurveTo(-56, 10 + sd * 30, -96, 4 + sd * 26);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWhale(x, y, tilt, sc, o) {
  o = o || {};
  var blink = !!o.blink;
  var xEyes = !!o.xEyes;                 // 피격 무적 중 X_X 눈
  var mouthOpen = clamp(o.mouthOpen || 0, 0, 1);
  var squash = o.squash || 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(sc * (1 + squash * 0.10), sc * (1 - squash * 0.14));

  var tailAng = Math.sin(S.t * 5.2) * 0.13 + (o.grounded ? 0 : clamp((o.vy || 0) / 2400, -0.25, 0.3));
  var bodyGrad = ctx.createLinearGradient(0, -58, 0, 54);
  bodyGrad.addColorStop(0, '#84aad0');
  bodyGrad.addColorStop(0.45, '#5f86b0');
  bodyGrad.addColorStop(1, '#4b6f99');

  // --- 꼬리 (몸통 뒤)
  ctx.save();
  ctx.translate(-84, -2); ctx.rotate(tailAng); ctx.translate(84, 2);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  whaleTailPath(ctx); ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 16; ctx.stroke(); ctx.fillStyle = '#fffdf4'; ctx.fill();
  whaleTailPath(ctx); ctx.fillStyle = '#587ea8'; ctx.fill();
  whaleTailPath(ctx); ctx.strokeStyle = '#2f4257'; ctx.lineWidth = 3.6; ctx.stroke();
  ctx.restore();

  // --- 몸통 흰 종이 테두리
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  whaleBodyPath(ctx); ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 17; ctx.stroke(); ctx.fillStyle = '#fffdf4'; ctx.fill();
  whaleBodyPath(ctx); ctx.fillStyle = bodyGrad; ctx.fill();

  // --- 배/점/크레용 질감 (몸통 클립)
  ctx.save();
  whaleBodyPath(ctx); ctx.clip();
  ctx.fillStyle = '#f4f9fc';
  ctx.beginPath();
  ctx.moveTo(98, 12);
  ctx.bezierCurveTo(64, 30, 24, 42, -28, 42);
  ctx.bezierCurveTo(-68, 42, -94, 22, -100, 4);
  ctx.lineTo(-100, 86); ctx.lineTo(98, 86);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#b6cbdc'; ctx.lineWidth = 3;
  for (var i = 0; i < 4; i++) {
    var yy = 20 + i * 8;
    ctx.beginPath();
    ctx.moveTo(80 - i * 9, yy);
    ctx.bezierCurveTo(46 - i * 8, yy + 10, 4 - i * 4, yy + 13, -40 - i * 2, yy + 7);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(60, 92, 130, 0.55)';
  var spots = [[-46, -33, 9, 5], [-20, -40, 11, 6], [10, -38, 9, 5], [36, -27, 8, 5], [-66, -20, 7, 4]];
  for (var s = 0; s < spots.length; s++) {
    var sp = spots[s];
    ctx.beginPath(); ctx.ellipse(sp[0], sp[1], sp[2], sp[3], 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 3;
  for (var h = 0; h < 4; h++) {
    ctx.beginPath(); ctx.moveTo(-70 + h * 22, -46 + h * 2); ctx.lineTo(-58 + h * 22, -30 + h * 2); ctx.stroke();
  }
  ctx.restore();

  // --- 몸통 외곽선
  whaleBodyPath(ctx); ctx.strokeStyle = '#2f4257'; ctx.lineWidth = 3.8; ctx.stroke();

  // --- 가슴 지느러미
  ctx.save();
  var finFlap = Math.sin(S.t * 6.4) * 0.16 + (o.glide ? 0.45 : 0);
  ctx.translate(14, 20); ctx.rotate(finFlap);
  ctx.beginPath();
  ctx.moveTo(-10, -4);
  ctx.bezierCurveTo(0, 28, 26, 46, 44, 40);
  ctx.bezierCurveTo(38, 22, 24, 4, 12, -6);
  ctx.closePath();
  ctx.fillStyle = '#4f76a2'; ctx.fill();
  ctx.strokeStyle = '#2f4257'; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.restore();

  // --- 눈 (피격 무적 중엔 굵고 귀여운 X_X 눈!)
  if (xEyes) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(41, -25); ctx.lineTo(63, -7); ctx.moveTo(63, -25); ctx.lineTo(41, -7); ctx.stroke();
    ctx.strokeStyle = '#22303f'; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.moveTo(41, -25); ctx.lineTo(63, -7); ctx.moveTo(63, -25); ctx.lineTo(41, -7); ctx.stroke();
  } else if (blink) {
    ctx.strokeStyle = '#22303f'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(42, -15); ctx.quadraticCurveTo(52, -8, 62, -15); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(52, -16, 12.5, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.strokeStyle = '#22303f'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(56, -15, 7, 0, Math.PI * 2); ctx.fillStyle = '#22303f'; ctx.fill();
    ctx.beginPath(); ctx.arc(58.5, -18, 2.6, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
  }
  // 볼터치
  ctx.fillStyle = 'rgba(255, 150, 175, 0.45)';
  ctx.beginPath(); ctx.ellipse(36, 2, 9, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  // --- 입: 닫혀 있을 땐 수줍은 미소, 벌리면 분홍 입속·목구멍·혀가 보이는 앙!
  if (mouthOpen <= 0.06) {
    ctx.strokeStyle = '#2f4257'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(70, 8); ctx.quadraticCurveTo(78, 17, 86, 6); ctx.stroke();
  } else {
    var mo = mouthOpen;
    var mouthPath = function () {
      ctx.beginPath();
      ctx.moveTo(62, 8);
      ctx.quadraticCurveTo(74, 3 - 11 * mo, 88, 6 - 14 * mo);
      ctx.quadraticCurveTo(95 + 3 * mo, 8 + 3 * mo, 86 + 3 * mo, 13 + 15 * mo);
      ctx.quadraticCurveTo(74, 17 + 15 * mo, 62, 8);
      ctx.closePath();
    };
    ctx.lineJoin = 'round';
    mouthPath(); ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 9; ctx.stroke();
    mouthPath();
    var mg = ctx.createLinearGradient(62, 0, 94, 26);
    mg.addColorStop(0, '#7c2447'); mg.addColorStop(1, '#c83d68');
    ctx.fillStyle = mg; ctx.fill();
    ctx.save(); mouthPath(); ctx.clip();
    ctx.fillStyle = 'rgba(90, 20, 45, 0.45)';                 // 목구멍 그늘
    ctx.beginPath(); ctx.ellipse(70, 12 + 6 * mo, 12, 8 + 4 * mo, 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff7fa0';                                // 분홍 혀
    ctx.beginPath(); ctx.ellipse(82, 19 + 11 * mo, 15, 7 + 7 * mo, 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.ellipse(82, 16 + 10 * mo, 8, 2.6, 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    mouthPath(); ctx.strokeStyle = '#2f4257'; ctx.lineWidth = 3.4; ctx.stroke();
    // 입꼬리 살짝 올라간 미소 주름
    ctx.strokeStyle = '#2f4257'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(70, 4); ctx.quadraticCurveTo(64, 2, 61, 5); ctx.stroke();
  }

  // --- 폭탄 그을음 (피격 직후 잠깐)
  if (o.soot) {
    var sa = clamp(o.soot, 0, 1);
    ctx.save();
    ctx.globalAlpha *= 0.55 * sa;
    ctx.fillStyle = '#262b34';
    var smudges = [[4, -36, 16, 9, -0.3], [40, -40, 11, 7, 0.25], [-26, -10, 13, 8, 0.2], [26, 26, 13, 7, 0.1], [-54, 24, 10, 6, -0.15]];
    for (var sm = 0; sm < smudges.length; sm++) {
      var sg = smudges[sm];
      ctx.beginPath(); ctx.ellipse(sg[0], sg[1], sg[2], sg[3], sg[4], 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  if (o.spout) drawWhaleSpout(-6, -54, o.spout);
  if (o.glide) drawGlideWings();
  ctx.restore();
}

function drawGiantWave(x, y, t) {
  ctx.save();
  ctx.translate(x, y);
  var cols = ['#ff6b6b', '#ffb84d', '#ffe66d', '#7ef29a', '#6bc8ff', '#c79bff'];
  for (var i = 0; i < cols.length; i++) {
    ctx.strokeStyle = cols[i];
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 4 + i);
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, 6, 150 + i * 8 + Math.sin(t * 5 + i) * 4, Math.PI * 0.86 + Math.sin(t * 2) * 0.1, Math.PI * 2.2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.scale(1.28, 1.22);
  var wob = Math.sin(t * 6) * 6;
  ctx.beginPath();
  ctx.moveTo(-196, 64);
  ctx.bezierCurveTo(-156, -30, -114, -96 + wob, -42, -104 + wob);
  ctx.bezierCurveTo(20, -110 + wob, 74, -72, 62, -20);
  ctx.bezierCurveTo(56, 10, 22, 6, 26, -18);
  ctx.bezierCurveTo(16, -44, -24, -40, -46, -8);
  ctx.bezierCurveTo(-70, 28, -88, 58, -114, 68);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 16; ctx.stroke(); ctx.fillStyle = '#fffdf4'; ctx.fill();
  var wg = ctx.createLinearGradient(0, -110, 0, 70);
  wg.addColorStop(0, '#d4f6ff'); wg.addColorStop(0.55, '#74cdf4'); wg.addColorStop(1, '#3a98d8');
  ctx.fillStyle = wg; ctx.fill();
  ctx.strokeStyle = '#2b5d86'; ctx.lineWidth = 3.6; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (var k = 0; k < 7; k++) {
    var a = -0.3 + k * 0.42;
    ctx.beginPath(); ctx.arc(-30 + Math.cos(a) * 92, -42 + Math.sin(a) * 62, 9 - k * 0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- 물고기/조개/장애물/꽃게
function drawFish(x, y, t, gold, sc) {
  sc = sc || 1;
  var bob = Math.sin(t * 3.2) * 3;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(sc, sc);
  if (gold) {
    var gl = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
    gl.addColorStop(0, 'rgba(255,240,150,0.8)'); gl.addColorStop(1, 'rgba(255,240,150,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
  }
  // 꼬리 (오른쪽)
  ctx.save(); ctx.translate(24, 0); ctx.rotate(Math.sin(t * 12) * 0.35);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(20, -15); ctx.quadraticCurveTo(13, 0, 20, 15); ctx.closePath();
  ctx.lineJoin = 'round'; ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 12; ctx.stroke(); ctx.fillStyle = '#fffdf4'; ctx.fill();
  ctx.fillStyle = gold ? '#ffb733' : '#4a93cc'; ctx.fill();
  ctx.strokeStyle = gold ? '#8a5208' : '#274a66'; ctx.lineWidth = 3.2; ctx.stroke();
  ctx.restore();
  // 몸통
  ctx.beginPath(); ctx.ellipse(0, 0, 27, 18, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 12; ctx.stroke(); ctx.fillStyle = '#fffdf4'; ctx.fill();
  var g = ctx.createLinearGradient(0, -18, 0, 18);
  if (gold) { g.addColorStop(0, '#fff07a'); g.addColorStop(0.55, '#ffd23e'); g.addColorStop(1, '#ffa41f'); }
  else { g.addColorStop(0, '#a6dbf9'); g.addColorStop(0.55, '#63acdf'); g.addColorStop(1, '#3d86c0'); }
  ctx.fillStyle = g; ctx.fill();
  // 등지느러미
  ctx.beginPath(); ctx.moveTo(-6, -16); ctx.quadraticCurveTo(4, -32, 16, -15); ctx.closePath();
  ctx.fillStyle = gold ? '#ffb733' : '#3f86c0'; ctx.fill();
  ctx.strokeStyle = gold ? '#8a5208' : '#274a66'; ctx.lineWidth = 3; ctx.stroke();
  // 몸통 외곽
  ctx.beginPath(); ctx.ellipse(0, 0, 27, 18, 0, 0, Math.PI * 2);
  ctx.strokeStyle = gold ? '#8a5208' : '#274a66'; ctx.lineWidth = 3.4; ctx.stroke();
  // 줄무늬
  ctx.strokeStyle = gold ? 'rgba(200,110,10,0.55)' : 'rgba(30,90,140,0.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(4, -12); ctx.quadraticCurveTo(10, 0, 4, 12); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-5, -13); ctx.quadraticCurveTo(1, 0, -5, 13); ctx.stroke();
  // 눈
  ctx.beginPath(); ctx.arc(-15, -4, 6.2, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.strokeStyle = '#22303f'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(-16.5, -4, 3.2, 0, Math.PI * 2); ctx.fillStyle = '#22303f'; ctx.fill();
  // 미소
  ctx.strokeStyle = '#22303f'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-26, 5); ctx.quadraticCurveTo(-20, 10, -13, 7); ctx.stroke();
  // 금빛 반짝임
  if (gold) {
    for (var i = 0; i < 3; i++) {
      var a = t * 2.2 + i * 2.1;
      drawSparkle(Math.cos(a) * 32, Math.sin(a) * 22 - 4, 5 + Math.sin(t * 7 + i) * 2, '#fff7b8', '#ffb733');
    }
  }
  ctx.restore();
}

function drawShell(x, y, t) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 3) * 4);
  ctx.rotate(Math.sin(t * 2) * 0.15);
  var sc = 1 + 0.06 * Math.sin(t * 5);
  ctx.scale(sc, sc);
  var gl = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
  gl.addColorStop(0, 'rgba(255,255,255,0.85)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();

  var cx = 0, cy = 18, R = 34, ribs = 7;
  var fan = function () {
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy + 7);
    ctx.arc(cx, cy, R, Math.PI, Math.PI * 2, false);
    ctx.lineTo(cx + 9, cy + 7);
    ctx.closePath();
  };
  fan(); ctx.lineJoin = 'round'; ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 14; ctx.stroke(); ctx.fillStyle = '#fffdf4'; ctx.fill();
  ctx.save(); fan(); ctx.clip();
  var cols = ['#ff5f6d', '#ff9f43', '#ffe14d', '#57d977', '#4aa8ff', '#a86bff', '#ff7ad9'];
  for (var i = 0; i < ribs; i++) {
    var a0 = Math.PI * (1 + i / ribs), a1 = Math.PI * (1 + (i + 1) / ribs);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a0) * (R + 4), cy + Math.sin(a0) * (R + 4));
    ctx.arc(cx, cy, R + 4, a0, a1, false);
    ctx.closePath();
    ctx.fillStyle = cols[i % cols.length]; ctx.fill();
  }
  ctx.restore();
  fan(); ctx.strokeStyle = '#5a3a6e'; ctx.lineWidth = 3.2; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.2;
  for (var k = 1; k < ribs; k++) {
    var a = Math.PI * (1 + k / ribs);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (R - 3), cy + Math.sin(a) * (R - 3)); ctx.stroke();
  }
  // 힌지
  ctx.beginPath(); ctx.ellipse(cx, cy + 5, 11, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3e0'; ctx.fill(); ctx.strokeStyle = '#5a3a6e'; ctx.lineWidth = 3; ctx.stroke();
  drawSparkle(-19, -18, 7, '#ffffff', '#ffd23e');
  drawSparkle(21, -7, 5, '#fff7b8', '#ffb733');
  ctx.restore();
}

function drawPacShark(x, y, rot, sc, t, o) {
  o = o || {};
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
  var open = o.open != null ? o.open : (0.42 + 0.22 * Math.sin(t * 13));
  var cx = 16, cy = 0, R = 74;
  var bodyPath = function () {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, Math.PI + open, 3 * Math.PI - open, false);
    ctx.closePath();
  };
  // 등지느러미 (뒤)
  ctx.beginPath(); ctx.moveTo(14, -R + 12); ctx.quadraticCurveTo(40, -R - 28, 66, -R + 22); ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#4f76a2'; ctx.lineWidth = 10; ctx.stroke();
  ctx.fillStyle = '#4f76a2'; ctx.fill(); ctx.strokeStyle = '#243a52'; ctx.lineWidth = 3.4; ctx.stroke();
  // 몸통
  bodyPath(); ctx.lineJoin = 'round'; ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 17; ctx.stroke(); ctx.fillStyle = '#fffdf4'; ctx.fill();
  var g = ctx.createLinearGradient(0, -R, 0, R);
  g.addColorStop(0, '#84add5'); g.addColorStop(0.5, '#5d86b3'); g.addColorStop(0.62, '#a9c8e2'); g.addColorStop(1, '#e8f2fa');
  bodyPath(); ctx.fillStyle = g; ctx.fill();
  // 아가미
  ctx.strokeStyle = 'rgba(40,70,100,0.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, R - 16, -0.5, 0.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, R - 28, -0.45, 0.45); ctx.stroke();
  bodyPath(); ctx.strokeStyle = '#243a52'; ctx.lineWidth = 3.8; ctx.stroke();
  // 이빨 (입 양쪽 가장자리에서 안쪽으로)
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#243a52'; ctx.lineWidth = 2.6; ctx.lineJoin = 'round';
  for (var s = 0; s < 2; s++) {
    var a = s === 0 ? Math.PI - open : Math.PI + open;
    var dirx = a < Math.PI ? -Math.sin(a) : Math.sin(a);
    var diry = a < Math.PI ? Math.cos(a) : -Math.cos(a);
    var ex = Math.cos(a), ey = Math.sin(a);
    for (var k = 0; k < 4; k++) {
      var r0 = 60 - k * 13;
      if (r0 - 5 < 18) break;
      var bx1 = cx + ex * (r0 - 5.5), by1 = cy + ey * (r0 - 5.5);
      var bx2 = cx + ex * (r0 + 5.5), by2 = cy + ey * (r0 + 5.5);
      var ax = cx + ex * r0 + dirx * 11, ay = cy + ey * r0 + diry * 11;
      ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(ax, ay); ctx.lineTo(bx2, by2); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
  }
  // 눈
  ctx.beginPath(); ctx.arc(cx + 30, -30, 12.5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.strokeStyle = '#22303f'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx + 27, -29, 6.5, 0, Math.PI * 2); ctx.fillStyle = '#22303f'; ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 25, -32, 2.4, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  // 치켜올린 눈썹
  ctx.strokeStyle = '#22303f'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx + 16, -46); ctx.lineTo(cx + 42, -38); ctx.stroke();
  // 볼터치
  ctx.fillStyle = 'rgba(255,140,150,0.35)';
  ctx.beginPath(); ctx.ellipse(cx + 54, -8, 8, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawSharkWarn(hz) {
  var pulse = 0.5 + 0.5 * Math.sin(S.t * 10 + hz.phase);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.ellipse(hz.x, WATER_Y + 8, 34 + pulse * 10, 9 + pulse * 3, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(hz.x, WATER_Y + 8, 18 + pulse * 6, 5 + pulse * 2, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#5d86b3'; ctx.strokeStyle = '#243a52'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(hz.x - 12, WATER_Y + 6); ctx.quadraticCurveTo(hz.x, WATER_Y - 24 - pulse * 4, hz.x + 14, WATER_Y + 6); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (var i = 0; i < 3; i++) {
    var ph = (S.t * 1.6 + i * 0.4 + hz.phase) % 1;
    ctx.beginPath(); ctx.arc(hz.x - 14 + i * 14, WATER_Y + 2 - ph * 18, 4 - ph * 1.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawBuoy(x, y, t, phase) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 2.2 + phase) * 0.1);
  ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 13; ctx.stroke(); ctx.fillStyle = '#fffdf4'; ctx.fill();
  var g = ctx.createRadialGradient(-8, -10, 4, 0, 0, 30);
  g.addColorStop(0, '#ff8a72'); g.addColorStop(0.6, '#ea4a4a'); g.addColorStop(1, '#b82f38');
  ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#fff7ec'; ctx.fillRect(-30, -7, 60, 14);
  ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(-30, 5, 60, 5);
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.strokeStyle = '#6e1f2a'; ctx.lineWidth = 3.4; ctx.stroke();
  // 꼭지 & 깃대 & 점멸등
  ctx.fillStyle = '#8d99a8'; rr(ctx, -9, -40, 18, 14, 4); ctx.fill(); ctx.strokeStyle = '#33414f'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(0, -58); ctx.strokeStyle = '#33414f'; ctx.lineWidth = 4; ctx.stroke();
  var blink = 0.5 + 0.5 * Math.sin(t * 8 + phase);
  if (blink > 0.4) { ctx.fillStyle = 'rgba(255,240,120,0.4)'; ctx.beginPath(); ctx.arc(0, -63, 14, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = blink > 0.4 ? '#ffe25a' : '#b98f2a';
  ctx.beginPath(); ctx.arc(0, -63, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#33414f'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 17, Math.PI * 1.12, Math.PI * 1.45); ctx.stroke();
  ctx.restore();
}

function drawBomb(x, y, t, phase) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 1.7 + phase) * 0.12);
  var pulse = 0.5 + 0.5 * Math.sin(t * 6 + phase);
  ctx.strokeStyle = 'rgba(255,90,90,' + (0.35 + pulse * 0.4) + ')'; ctx.lineWidth = 3;
  ctx.setLineDash([6, 7]);
  ctx.beginPath(); ctx.arc(0, 0, 36 + pulse * 3, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 13; ctx.stroke(); ctx.fillStyle = '#fffdf4'; ctx.fill();
  var g = ctx.createRadialGradient(-9, -10, 3, 0, 0, 30);
  g.addColorStop(0, '#5c6c8d'); g.addColorStop(0.6, '#33415e'); g.addColorStop(1, '#1c2740');
  ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#e8484a'; ctx.fillRect(-30, -5, 60, 10);
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.strokeStyle = '#141d33'; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.fillStyle = '#8d99a8'; rr(ctx, -8, -35, 16, 12, 3); ctx.fill(); ctx.strokeStyle = '#141d33'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = '#6e5a3a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -35); ctx.quadraticCurveTo(10, -48, 4, -56); ctx.stroke();
  var fs = 8 + pulse * 5;
  drawSparkle(4, -60, fs, '#fff2a0', '#ff9b2e');
  drawSparkle(4, -60, fs * 0.55, '#ffffff', '#ffd23e');
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 17, Math.PI * 1.1, Math.PI * 1.42); ctx.stroke();
  ctx.restore();
}

function drawCrab(x, y, s, t) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 2 + 0.5) * 4);
  ctx.scale(s, s);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 다리
  ctx.strokeStyle = '#b85a14'; ctx.lineWidth = 7;
  for (var sd = -1; sd <= 1; sd += 2) {
    for (var i = 0; i < 3; i++) {
      var lx = sd * (24 + i * 10), ly = 14 + i * 2;
      ctx.beginPath(); ctx.moveTo(sd * 18, 12); ctx.quadraticCurveTo(lx, ly, lx + sd * 10, ly + 18); ctx.stroke();
    }
  }
  // 집게발
  for (var sdx = -1; sdx <= 1; sdx += 2) {
    ctx.save();
    ctx.translate(sdx * 44, -14);
    ctx.rotate(sdx * (0.5 + Math.sin(t * 3 + sdx) * 0.22));
    ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 22;
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(sdx * 8, -16); ctx.stroke();
    ctx.strokeStyle = '#e8722a'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(sdx * 8, -16); ctx.stroke();
    ctx.beginPath(); ctx.arc(sdx * 10, -26, 14, 0, Math.PI * 2); ctx.fillStyle = '#f08a3c'; ctx.fill();
    ctx.strokeStyle = '#8a3a12'; ctx.lineWidth = 3.2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sdx * 10, -38); ctx.lineTo(sdx * 18, -22);
    ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 8; ctx.stroke();
    ctx.strokeStyle = '#8a3a12'; ctx.lineWidth = 3.2; ctx.stroke();
    ctx.restore();
  }
  // 몸통
  ctx.beginPath(); ctx.ellipse(0, 0, 46, 34, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 14; ctx.stroke(); ctx.fillStyle = '#fffdf4'; ctx.fill();
  var g = ctx.createLinearGradient(0, -34, 0, 34);
  g.addColorStop(0, '#ffa64d'); g.addColorStop(0.6, '#f07f2e'); g.addColorStop(1, '#d9621f');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#8a3a12'; ctx.lineWidth = 3.6; ctx.stroke();
  // 눈 자루
  for (var sde = -1; sde <= 1; sde += 2) {
    ctx.beginPath(); ctx.moveTo(sde * 15, -28); ctx.lineTo(sde * 17, -44);
    ctx.strokeStyle = '#8a3a12'; ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath(); ctx.arc(sde * 17, -48, 8.5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.strokeStyle = '#22303f'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(sde * 18.5, -47, 3.6, 0, Math.PI * 2); ctx.fillStyle = '#22303f'; ctx.fill();
  }
  // 웃는 입
  ctx.strokeStyle = '#3a1c0c'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, -2, 17, Math.PI * 0.16, Math.PI * 0.84); ctx.stroke();
  // 볼터치
  ctx.fillStyle = 'rgba(255,120,120,0.45)';
  ctx.beginPath(); ctx.ellipse(-27, 2, 8, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(27, 2, 8, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- 파티클/플로터 그리기
function drawParticles() {
  for (var i = 0; i < particles.length; i++) {
    var p = particles[i];
    var u = p.t / p.maxLife;
    ctx.save();
    if (p.type === 'drop') {
      ctx.globalAlpha = 1 - u * 0.65;
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, p.size * (1 - u * 0.4)), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath(); ctx.arc(p.x - p.size * 0.25, p.y - p.size * 0.25, Math.max(0.4, p.size * 0.3), 0, Math.PI * 2); ctx.fill();
    } else if (p.type === 'ring') {
      var rad = lerp(p.size, p.r1, easeOut(u));
      ctx.globalAlpha = 1 - u;
      ctx.strokeStyle = p.col; ctx.lineWidth = Math.max(1, (1 - u) * 5 + 1);
      ctx.beginPath();
      if (p.flat) ctx.ellipse(p.x, p.y, rad, rad * 0.34, 0, 0, Math.PI * 2);
      else ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.type === 'star') {
      ctx.globalAlpha = 1 - u * 0.75;
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      drawSparkle(0, 0, p.size * (1 - u * 0.45), p.col, null);
    } else if (p.type === 'confetti') {
      ctx.globalAlpha = 1 - u * 0.7;
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.col;
      ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
      ctx.strokeStyle = 'rgba(40,60,80,0.35)'; ctx.lineWidth = 1.2;
      ctx.strokeRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
    } else if (p.type === 'smoke') {
      // 만화풍 몽글몽글 연기
      var sr = p.size * (0.7 + u * 1.45);
      ctx.globalAlpha = Math.min(1, (1 - u) * 1.5) * 0.92;
      ctx.fillStyle = p.col;
      ctx.strokeStyle = 'rgba(60,72,90,0.6)'; ctx.lineWidth = 3;
      for (var sk = 0; sk < 3; sk++) {
        var sox = sk === 0 ? 0 : (sk === 1 ? -sr * 0.78 : sr * 0.74);
        var soy = sk === 0 ? -sr * 0.16 : sr * 0.28;
        var srk = sk === 0 ? sr : sr * 0.68;
        ctx.beginPath(); ctx.arc(p.x + sox, p.y + soy, srk, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
    } else if (p.type === 'soot') {
      ctx.globalAlpha = 1 - u * 0.8;
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.6, p.size * (1 - u * 0.5)), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawFloaters() {
  for (var i = 0; i < floaters.length; i++) {
    var f = floaters[i];
    var u = f.t / f.dur;
    var sc = f.t < 0.12 ? 0.6 + 0.4 * (f.t / 0.12) : 1;
    ctx.save();
    ctx.globalAlpha = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1;
    ctx.translate(f.x, f.y); ctx.scale(sc, sc);
    if (f.bubble) {
      // 짧은 말풍선 (피격 "켁!" / "앗!")
      setFont(f.size, 900);
      var tw = ctx.measureText(f.text).width;
      var bw = tw + 38, bh = f.size + 24;
      ctx.fillStyle = '#fffdf4';
      rr(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2); ctx.fill();
      ctx.strokeStyle = '#173a5c'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-bw * 0.16, bh / 2 - 1);
      ctx.lineTo(-bw * 0.36, bh / 2 + 21);
      ctx.lineTo(bw * 0.04, bh / 2 - 1);
      ctx.closePath();
      ctx.fillStyle = '#fffdf4'; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-bw * 0.16, bh / 2);
      ctx.lineTo(-bw * 0.36, bh / 2 + 21);
      ctx.lineTo(bw * 0.04, bh / 2);
      ctx.strokeStyle = '#173a5c'; ctx.lineWidth = 4; ctx.stroke();
      strokeFillText(f.text, 0, 1, f.size, f.col, null, 0, 'center', 900);
    } else {
      strokeFillText(f.text, 0, 0, f.size, f.col, '#173a5c', Math.max(5, f.size * 0.24));
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- HUD/버튼/화면
function drawHeart(x, y, s, full) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s / 16, s / 16);
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.bezierCurveTo(-22, -2, -16, -18, -6.5, -16);
  ctx.bezierCurveTo(-2.5, -15.5, 0, -11, 0, -8);
  ctx.bezierCurveTo(0, -11, 2.5, -15.5, 6.5, -16);
  ctx.bezierCurveTo(16, -18, 22, -2, 0, 14);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 6; ctx.stroke();
  if (full) {
    ctx.fillStyle = '#ff5470'; ctx.fill();
    ctx.strokeStyle = '#8a1f38'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(-7, -8, 4, 2.4, -0.5, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
    ctx.strokeStyle = '#6f87a0'; ctx.lineWidth = 2.6; ctx.stroke();
  }
  ctx.restore();
}

function drawBigButton(cx, cy, w, h, label, kind, pulse) {
  ctx.save();
  ctx.translate(cx, cy);
  var sc = pulse || 1;
  ctx.scale(sc, sc);
  ctx.fillStyle = 'rgba(20, 50, 80, 0.30)';
  ctx.beginPath(); ctx.ellipse(0, h * 0.5, w * 0.44, h * 0.17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kind === 'green' ? '#b85e0c' : '#c96a10';
  rr(ctx, -w / 2, -h / 2 + 7, w, h, h / 2); ctx.fill();
  var g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  if (kind === 'green') { g.addColorStop(0, '#a6f584'); g.addColorStop(1, '#35b34a'); }
  else { g.addColorStop(0, '#ffe25a'); g.addColorStop(0.5, '#ffb52e'); g.addColorStop(1, '#ff8a1f'); }
  ctx.fillStyle = g; rr(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fill();
  ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 7; rr(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.stroke();
  ctx.strokeStyle = '#7a3c08'; ctx.lineWidth = 4; rr(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  rr(ctx, -w / 2 + 24, -h / 2 + 10, w - 48, h * 0.27, h * 0.135); ctx.fill();
  strokeFillText(label, 0, 2, Math.min(46, h * 0.48), '#4a2200', '#fff7d6', 8);
  ctx.restore();
}

function drawMiniButton(cx, cy, w, h, label) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#ffffff'; rr(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fill();
  ctx.strokeStyle = '#24527e'; ctx.lineWidth = 3.4; rr(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.stroke();
  strokeFillText(label, 0, 1, 24, '#24527e', null, 0);
  ctx.restore();
}

function drawLogoText(text, x, y, size, colors) {
  ctx.save();
  setFont(size, 900);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  var yy = y + size * 0.06;
  ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = size * 0.22; ctx.strokeText(text, x, yy);
  ctx.strokeStyle = '#184a7e'; ctx.lineWidth = size * 0.10; ctx.strokeText(text, x, yy);
  var g = ctx.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.5);
  g.addColorStop(0, colors[1]); g.addColorStop(0.55, colors[0]); g.addColorStop(1, colors[0]);
  ctx.fillStyle = g; ctx.fillText(text, x, yy);
  ctx.restore();
}

function drawCoverCard(cx, cy, size, t) {
  ctx.save();
  ctx.translate(cx, cy + Math.sin(t * 1.6) * 5);
  ctx.rotate(-0.03 + Math.sin(t * 1.1) * 0.008);
  // 종이 그림자
  ctx.save();
  ctx.shadowColor = 'rgba(10, 40, 70, 0.38)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 16;
  ctx.fillStyle = '#fffdf4'; rr(ctx, -size / 2 - 12, -size / 2 - 12, size + 24, size + 24, 30); ctx.fill();
  ctx.restore();
  // 그림
  ctx.save();
  rr(ctx, -size / 2, -size / 2, size, size, 22); ctx.clip();
  if (coverReady && IMG.cover && IMG.cover.naturalWidth > 0) {
    ctx.drawImage(IMG.cover, -size / 2, -size / 2, size, size);
  } else {
    var g = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
    g.addColorStop(0, '#8fd8ff'); g.addColorStop(0.6, '#bfeeff'); g.addColorStop(1, '#3aa8dd');
    ctx.fillStyle = g; ctx.fillRect(-size / 2, -size / 2, size, size);
    drawWhale(0, 20, -0.1, 1.5, { grounded: true });
  }
  ctx.restore();
  // 테두리
  rr(ctx, -size / 2 - 12, -size / 2 - 12, size + 24, size + 24, 30);
  ctx.strokeStyle = '#2f5d8a'; ctx.lineWidth = 3.5; ctx.stroke();
  rr(ctx, -size / 2, -size / 2, size, size, 22);
  ctx.strokeStyle = 'rgba(47,93,138,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  // 마스킹 테이프 2개
  ctx.save(); ctx.translate(-size / 2 + 50, -size / 2 - 4); ctx.rotate(-0.5);
  ctx.fillStyle = 'rgba(255, 226, 120, 0.84)'; ctx.fillRect(-42, -14, 84, 28);
  ctx.strokeStyle = 'rgba(200,150,30,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(-42, -14, 84, 28);
  ctx.restore();
  ctx.save(); ctx.translate(size / 2 - 50, -size / 2 - 4); ctx.rotate(0.5);
  ctx.fillStyle = 'rgba(255, 226, 120, 0.84)'; ctx.fillRect(-42, -14, 84, 28);
  ctx.strokeStyle = 'rgba(200,150,30,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(-42, -14, 84, 28);
  ctx.restore();
  ctx.restore();
  // 4호 배지
  ctx.save();
  ctx.translate(cx - size / 2 + 12, cy - size / 2 + 8);
  ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fillStyle = '#ff6b6b'; ctx.fill();
  ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 7; ctx.stroke();
  ctx.strokeStyle = '#8a1f2a'; ctx.lineWidth = 3; ctx.stroke();
  strokeFillText('4호', 0, 2, 28, '#ffffff', null, 0);
  ctx.restore();
}

function drawTitleScene() {
  var t = S.t;
  var cx = 372;

  // 바다 위 타이틀 고래 & 꽃게
  var wx = 930 + Math.sin(t * 0.7) * 46;
  var wy = 648 + Math.sin(t * 2.2) * 5;
  ctx.save();
  ctx.globalAlpha = 0.95;
  drawWhale(wx, wy, Math.sin(t * 1.4) * 0.03, 0.62, {
    grounded: true, blink: P.blinkDur > 0, squash: P.squash,
    spout: P.spoutNext > 0 ? clamp(P.spoutNext, 0.4, 1) : 0
  });
  ctx.restore();
  drawCrab(126, 652, 0.94, t);
  drawAmbientBubbles();

  // 배지
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.93)'; rr(ctx, cx - 170, 82, 340, 46, 23); ctx.fill();
  ctx.strokeStyle = '#2f5d8a'; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.restore();
  strokeFillText('준영이 오락실 · 4호 게임', cx, 106, 24, '#2f5d8a', null, 0);

  // 제목
  drawLogoText('고래', cx, 188 + Math.sin(t * 2.2) * 5, 124, ['#1e7fd6', '#57c9ff']);
  drawLogoText('파도 점프', cx, 302 + Math.sin(t * 2.2 + 0.8) * 5, 98, ['#0f6dc4', '#3fb5ff']);
  // 부제
  strokeFillText('톡톡 두 번 점프! 파도를 넘고 물고기를 먹어라!', cx, 372, 25, '#173a5c', '#ffffff', 8);

  // 조작 안내 칩 3개
  var chips = [['👆', '탭 = 점프'], ['💦', '공중 탭 = 물대포!'], ['🪂', '꾹 누르면 활강']];
  var chipW = 200, chipGap = 14;
  var totalW = chips.length * chipW + (chips.length - 1) * chipGap;
  var chipX = cx - totalW / 2;
  for (var i = 0; i < chips.length; i++) {
    var x = chipX + i * (chipW + chipGap);
    ctx.save();
    ctx.fillStyle = 'rgba(255,252,240,0.95)'; rr(ctx, x, 398, chipW, 46, 23); ctx.fill();
    ctx.strokeStyle = '#2f5d8a'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
    strokeFillText(chips[i][0] + ' ' + chips[i][1], x + chipW / 2, 422, 20, '#22476b', null, 0, 'center', 800);
  }

  // 시작 버튼
  var R = uiRects().start;
  drawBigButton(R.x + R.w / 2, R.y + R.h / 2, R.w, R.h, '게임 시작!', 'start', 1 + Math.sin(t * 4.2) * 0.025);
  strokeFillText(S.touch ? '화면을 탭하면 시작!' : 'Space / Enter / 화면 탭', cx, 562, 20, '#22476b', '#ffffff', 6);

  // 최고 점수
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.93)'; rr(ctx, cx - 150, 588, 300, 48, 24); ctx.fill();
  ctx.strokeStyle = '#c58a12'; ctx.lineWidth = 3.2; ctx.stroke();
  ctx.restore();
  strokeFillText('🏆 최고 점수  ' + S.best + '점', cx, 612, 24, '#8a5a08', null, 0);

  // 커버 카드
  drawCoverCard(985, 356, 456, t);

  // 반짝이
  for (var k = 0; k < 6; k++) {
    var a = t * 0.7 + k * 1.1;
    drawSparkle(705 + Math.cos(a) * 40, 130 + Math.sin(a * 1.3) * 36, 9 + Math.sin(t * 3 + k) * 3, '#ffffff', '#7fd8ff');
  }
}

function drawHUD() {
  // 하트 3개
  for (var i = 0; i < S.maxHearts; i++) {
    var hx = 44 + i * 46, hy2 = 112;
    var full = i < S.hearts;
    var beat = (full && S.hearts === 1) ? 1 + Math.sin(S.t * 10) * 0.08 : 1;
    drawHeart(hx, hy2, 17 * beat, full);
  }
  // 점수
  var pop = 1 + S.scorePop * 0.12;
  ctx.save(); ctx.translate(VW / 2, 76); ctx.scale(pop, pop);
  strokeFillText(String(S.score), 0, 0, 58, '#173a5c', '#ffffff', 14);
  ctx.restore();
  strokeFillText('점수', VW / 2, 30, 20, '#173a5c', '#ffffff', 6);
  strokeFillText('최고 ' + S.best, VW / 2, 118, 20, '#2b5d8a', 'rgba(255,255,255,0.92)', 5, 'center', 800);

  // 콤보
  if (S.combo >= 2) {
    var cw = 190, x0 = VW / 2 - cw / 2, y0 = 170;
    var pct = clamp(S.comboT / S.comboTimer, 0, 1);
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; rr(ctx, x0, y0, cw, 10, 5); ctx.fill();
    ctx.fillStyle = '#ff7ab8'; rr(ctx, x0, y0, cw * pct, 10, 5); ctx.fill();
    ctx.restore();
    var cp = 1 + 0.06 * Math.sin(S.t * 14);
    ctx.save(); ctx.translate(VW / 2, y0 - 16); ctx.scale(cp, cp);
    strokeFillText('콤보 x ' + S.combo, 0, 0, 27, '#ff4f9e', '#ffffff', 8);
    ctx.restore();
  }

  // 테마 표시 pill (좌측 상단, 하트 아래)
  var T = THEMES[S.themeCur];
  var label = T.icon + ' ' + T.name;
  ctx.save();
  setFont(19, 800);
  var tw = ctx.measureText(label).width + 32;
  var px = 24, py = 146;
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; rr(ctx, px, py, tw, 36, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(47,93,138,0.55)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.restore();
  strokeFillText(label, px + tw / 2, py + 19, 19, '#22476b', null, 0, 'center', 800);

  // 무지개 파도 파워 바
  if (S.shellT > 0) {
    var w = 420, h = 22, bx0 = VW / 2 - w / 2, by0 = VH - 30;
    var pct2 = clamp(S.shellT / SHELL_TIME, 0, 1);
    var blink = S.shellT < 1 ? (0.55 + 0.45 * Math.sin(S.t * 22)) : 1;
    ctx.save();
    ctx.globalAlpha *= blink;
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; rr(ctx, bx0, by0, w, h, 11); ctx.fill();
    var rainbow = ['#ff5f6d', '#ff9f43', '#ffe14d', '#57d977', '#4aa8ff', '#a86bff'];
    ctx.save(); rr(ctx, bx0, by0, Math.max(4, w * pct2), h, 11); ctx.clip();
    var bw = w / rainbow.length;
    for (var r = 0; r < rainbow.length; r++) { ctx.fillStyle = rainbow[r]; ctx.fillRect(bx0 + r * bw, by0, bw + 1, h); }
    ctx.restore();
    ctx.strokeStyle = '#2b5d8a'; ctx.lineWidth = 3; rr(ctx, bx0, by0, w, h, 11); ctx.stroke();
    strokeFillText('🌈 무지개 파도 무적 돌진!  ' + S.shellT.toFixed(1) + '초', VW / 2, by0 - 22, 26, '#ffffff', '#24527e', 8);
    ctx.restore();
  }

  // 이동 거리 (하단 좌측)
  strokeFillText(Math.floor(S.dist / 12) + ' m', 28, VH - 28, 22, '#ffffff', '#24527e', 6, 'left', 800);

  // 조작 힌트 (초반 6초)
  if (S.showHintT > 0 && S.state === 'playing') {
    var a = clamp(Math.min(1, S.showHintT / 1.2) * Math.min(1, (6 - S.showHintT) / 0.5 + 0.2), 0, 1);
    var hint = S.touch
      ? '화면 탭 = 점프  ·  공중에서 한 번 더 = 물대포 점프!  ·  꾹 누르면 활강'
      : '탭 / Space = 점프  ·  공중에서 한 번 더 = 물대포 점프!  ·  꾹 누르면 활강';
    ctx.save();
    ctx.globalAlpha *= a;
    setFont(23, 800);
    var hw = ctx.measureText(hint).width + 46;
    ctx.fillStyle = 'rgba(18, 52, 88, 0.72)'; rr(ctx, VW / 2 - hw / 2, VH - 140, hw, 46, 23); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.globalAlpha *= a;
    strokeFillText(hint, VW / 2, VH - 117, 23, '#ffffff', null, 0, 'center', 800);
    ctx.restore();
  }
}

function drawBanner() {
  var b = S.banner;
  if (!b) return;
  var u = b.t / b.dur;
  var sc = b.t < 0.18 ? easeOut(b.t / 0.18) * 0.9 + 0.1 : 1;
  var a = u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1;
  ctx.save();
  ctx.globalAlpha *= clamp(a, 0, 1);
  ctx.translate(VW / 2, 222);
  ctx.scale(sc, sc);
  setFont(44, 900);
  var w = ctx.measureText(b.text).width + 76;
  ctx.fillStyle = 'rgba(20, 58, 100, 0.8)'; rr(ctx, -w / 2, -38, w, 76, 38); ctx.fill();
  ctx.strokeStyle = '#fffdf4'; ctx.lineWidth = 5; rr(ctx, -w / 2, -38, w, 76, 38); ctx.stroke();
  strokeFillText(b.text, 0, 2, 44, b.col, '#184a7e', 8);
  ctx.restore();
}

function drawPauseOverlay() {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 30, 58, 0.55)'; ctx.fillRect(0, 0, VW, VH);
  ctx.fillStyle = '#fffdf4'; rr(ctx, 360, 176, 560, 372, 34); ctx.fill();
  ctx.strokeStyle = '#24527e'; ctx.lineWidth = 4.5; ctx.stroke();
  strokeFillText('⏸ 일시정지', 640, 246, 52, '#173a5c', '#ffffff', 0);
  strokeFillText('잠깐 숨 고르는 중… 🐳', 640, 306, 26, '#3b6b96', null, 0);
  var R = uiRects().resume;
  drawBigButton(R.x + R.w / 2, R.y + R.h / 2, R.w, R.h, '계속하기', 'green', 1);
  strokeFillText('P / Esc 를 눌러도 계속돼요', 640, 496, 21, '#3b6b96', null, 0);
  ctx.restore();
}

function drawGameOver() {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 30, 58, 0.55)'; ctx.fillRect(0, 0, VW, VH);
  ctx.fillStyle = '#fffdf4'; rr(ctx, 330, 62, 620, 596, 34); ctx.fill();
  ctx.strokeStyle = '#24527e'; ctx.lineWidth = 4.5; ctx.stroke();

  if (S.newBest) strokeFillText('🏆 신기록!!', 640, 126, 60, '#ff8a1f', '#fff0c2', 12);
  else strokeFillText('게임 오버!', 640, 128, 60, '#173a5c', '#d9ecff', 10);

  strokeFillText('점수', 640, 186, 22, '#3b6b96', null, 0, 'center', 800);
  strokeFillText(String(S.score), 640, 242, 92, '#173a5c', '#ffffff', 16);
  strokeFillText('최고 점수 ' + S.best + '점', 640, 300, 24, '#8a5a08', null, 0, 'center', 800);

  var stats = [
    ['🐟 먹은 물고기', S.fishCount + '마리'],
    ['✨ 황금 물고기', S.goldCount + '마리'],
    ['🔥 최고 콤보', 'x ' + S.bestCombo],
    ['🏄 이동 거리', Math.floor(S.dist / 12) + ' m']
  ];
  var boxX = 396, boxY = 318, boxW = 488, boxH = 132;
  ctx.fillStyle = 'rgba(191, 232, 255, 0.35)'; rr(ctx, boxX, boxY, boxW, boxH, 22); ctx.fill();
  ctx.strokeStyle = 'rgba(47,93,138,0.35)'; ctx.lineWidth = 2.6; ctx.stroke();
  for (var i = 0; i < 4; i++) {
    var col = i % 2, row = Math.floor(i / 2);
    var x = boxX + boxW * (col === 0 ? 0.27 : 0.73), y = boxY + 42 + row * 56;
    strokeFillText(stats[i][0], x, y - 14, 19, '#3b6b96', null, 0, 'center', 700);
    strokeFillText(stats[i][1], x, y + 14, 26, '#173a5c', null, 0, 'center', 900);
  }

  var R = uiRects().again;
  drawBigButton(640, 500, R.w, R.h, '다시 하기', 'start', 1 + Math.sin(S.t * 4.2) * 0.02);
  drawMiniButton(640, 598, 330, 56, '← 오락실로 돌아가기');
  strokeFillText(S.touch ? '다시 하기 버튼을 탭!' : 'Space / Enter / 다시 하기 탭', 640, 642, 18, '#3b6b96', null, 0);
  ctx.restore();
}

// ---------------------------------------------------------------- 렌더
function render() {
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, VW, VH);

  if (S.state === 'loading') {
    ctx.fillStyle = '#8fd8ff'; ctx.fillRect(0, 0, VW, VH);
    strokeFillText('🐳 바다 준비 중…', VW / 2, VH / 2, 44, '#173a5c', '#ffffff', 10);
    return;
  }

  if (S.state === 'title') {
    drawBackdrop(0, 1, S.titleScroll);
    drawTitleScene();
    drawGrain();
    return;
  }

  // ---- 인게임 (playing / paused / gameover)
  var scroll = S.scroll;
  if (S.themeMix >= 1) {
    drawBackdrop(S.themeCur, 1, scroll);
  } else {
    drawBackdrop(S.themePrev, 1, scroll);
    drawBackdrop(S.themeCur, easeInOut(S.themeMix), scroll);
  }

  // 화면 흔들림
  var shx = 0, shy = 0;
  if (S.shake > 0.5) {
    shx = Math.sin(S.t * 71) * S.shake;
    shy = Math.cos(S.t * 63) * S.shake * 0.7;
  }
  ctx.save();
  ctx.translate(shx, shy);

  drawAmbientBubbles();
  drawCrab(118, WATER_Y + 178 + Math.sin(S.t * 1.6) * 5, 0.82, S.t);

  // 고래 물그림자
  var hgt = clamp((WHALE_BASE_Y - P.y) / 300, 0, 1);
  ctx.save();
  ctx.globalAlpha = 0.28 * (1 - hgt * 0.6);
  ctx.fillStyle = '#0d4d7c';
  ctx.beginPath(); ctx.ellipse(P.x + 8, WATER_Y + 22, 84 - hgt * 30, 14 - hgt * 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // 픽업
  for (var i = 0; i < pickups.length; i++) {
    var p = pickups[i];
    if (p.kind === 'fish') drawFish(p.x, p.y, p.t, false, 1.05);
    else if (p.kind === 'gold') drawFish(p.x, p.y, p.t, true, 1.14);
    else if (p.kind === 'shell') drawShell(p.x, p.y, p.t);
  }

  // 장애물
  for (var h = 0; h < hazards.length; h++) {
    var hz = hazards[h];
    if (hz.kind === 'shark') {
      if (hz.mode === 'warn') drawSharkWarn(hz);
      else {
        var u = clamp(hz.leapT / hz.dur, 0, 1);
        var rot = 0.3 * Math.cos(Math.PI * u) - 0.05;
        drawPacShark(hz.x, hz.y, rot, 1.02, S.t, { open: 0.5 + 0.2 * Math.sin(S.t * 14) });
      }
    } else if (hz.kind === 'chomper') {
      drawPacShark(hz.x, hz.y, 0.06 * Math.sin(S.t * 4 + hz.phase), 0.78, S.t, { open: 0.42 + 0.3 * Math.abs(Math.sin(S.t * 7 + hz.phase)) });
    } else if (hz.kind === 'buoy') {
      drawBuoy(hz.x, hz.y, S.t, hz.phase);
    } else if (hz.kind === 'bomb') {
      drawBomb(hz.x, hz.y, S.t, hz.phase);
    }
  }

  // 고래
  var blink = S.invulnT > 0 && S.shellT <= 0;
  var wAlpha = blink ? (0.35 + 0.65 * Math.abs(Math.sin(S.t * 24))) : 1;
  var whaleY = P.y + (P.grounded ? Math.sin(S.t * 2.4) * 4 : 0);
  var wSc = 1 + (S.shellT > 0 ? 0.12 : 0);
  if (S.shellT > 0) drawGiantWave(P.x, whaleY, S.t);
  ctx.save();
  ctx.globalAlpha = wAlpha;
  drawWhale(P.x, whaleY, P.tilt, wSc, {
    grounded: P.grounded, vy: P.vy, glide: P.glide, squash: P.squash,
    blink: P.blinkDur > 0,
    xEyes: S.invulnT > 0 && S.shellT <= 0,
    mouthOpen: P.mouthOpen,
    soot: P.sootT > 0 ? clamp(P.sootT / 0.45, 0, 1) : 0,
    spout: (!P.grounded || S.shellT > 0) ? 1 : (P.spoutNext > 0 ? clamp(P.spoutNext, 0.4, 1) : 0)
  });
  ctx.restore();

  // 앞쪽 수면 파도 (고래 아랫부분을 살짝 덮어 물에 떠 보이게)
  drawFrontWave();

  drawParticles();
  drawFloaters();
  ctx.restore();

  // HUD & 오버레이
  drawHUD();
  drawBanner();
  if (S.state === 'paused') drawPauseOverlay();
  if (S.state === 'gameover') drawGameOver();

  if (S.flash > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(S.flash, 0, 1) * 0.55;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, VW, VH);
    ctx.restore();
  }
  drawGrain();
}

// ---------------------------------------------------------------- 루프
var lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) lastTs = ts;
  var dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (!isFinite(dt) || dt < 0) dt = 0;
  if (dt > 0.05) dt = 0.05;
  update(dt);
  render();
}

// ---------------------------------------------------------------- 이벤트
function canvasPoint(e) {
  var r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (VW / r.width), y: (e.clientY - r.top) * (VH / r.height) };
}
function pointInRect(pt, rc) { return pt.x >= rc.x && pt.x <= rc.x + rc.w && pt.y >= rc.y && pt.y <= rc.y + rc.h; }

function onPointerDown(e) {
  e.preventDefault();
  Sound.unlock();
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  var pt = canvasPoint(e);
  if (S.state === 'title') {
    if (S.ready) startGame();
    return;
  }
  if (S.state === 'gameover') {
    if (S.gameOverT < 0.5) return;
    var R = uiRects();
    if (pointInRect(pt, R.again)) { startGame(); return; }
    if (pointInRect(pt, R.back)) { goArcade(); return; }
    return;
  }
  if (S.state === 'paused') {
    var Rp = uiRects();
    if (pointInRect(pt, Rp.resume)) togglePause();
    return;
  }
  if (S.state === 'playing') {
    if (!input.pointers[e.pointerId]) { input.pointers[e.pointerId] = true; input.pointerCount++; }
    pressJump();
  }
}
function onPointerUp(e) {
  if (input.pointers[e.pointerId]) {
    delete input.pointers[e.pointerId];
    input.pointerCount = Math.max(0, input.pointerCount - 1);
    if (!isHolding()) onJumpRelease();
  }
}

function onKeyDown(e) {
  var code = e.code;
  var tag = e.target && e.target.tagName;
  if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
    if (tag !== 'BUTTON' && tag !== 'A') e.preventDefault();
  }
  if (e.repeat) return;
  if (document.activeElement && (document.activeElement.tagName === 'BUTTON' || document.activeElement.tagName === 'A')) {
    try { document.activeElement.blur(); } catch (err) {}
  }
  Sound.unlock();
  if (code === 'KeyM') { toggleMute(); return; }
  if (code === 'KeyP' || code === 'Escape') {
    if (S.state === 'playing' || S.state === 'paused') { e.preventDefault(); togglePause(); }
    return;
  }
  var isJump = (code === 'Space' || code === 'ArrowUp' || code === 'KeyW');
  var isConfirm = (code === 'Enter');
  if (S.state === 'title') {
    if (isJump || isConfirm) { e.preventDefault(); if (S.ready) startGame(); }
    return;
  }
  if (S.state === 'playing') {
    if (isJump) {
      e.preventDefault();
      if (!input.keyJump) { input.keyJump = true; pressJump(); }
    }
    return;
  }
  if (S.state === 'gameover') {
    if ((isJump || isConfirm) && S.gameOverT > 0.5) { e.preventDefault(); startGame(); }
    return;
  }
  if (S.state === 'paused') {
    if (isJump || isConfirm) { e.preventDefault(); togglePause(); }
    return;
  }
}

function onKeyUp(e) {
  var code = e.code;
  if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
    if (input.keyJump) {
      input.keyJump = false;
      if (!isHolding()) onJumpRelease();
    }
  }
}

function resize() {
  var w = window.innerWidth, h = window.innerHeight;
  var sc = Math.min(w / VW, h / VH);
  var cw = Math.max(1, Math.floor(VW * sc)), ch = Math.max(1, Math.floor(VH * sc));
  canvas.style.width = cw + 'px';
  canvas.style.height = ch + 'px';
}

// ---------------------------------------------------------------- 초기화
function init() {
  canvas = document.getElementById('game');
  ctx = canvas.getContext('2d');

  var saved = Store.get(SAVE_KEY, null);
  if (saved && typeof saved === 'object') {
    S.best = (typeof saved.best === 'number' && saved.best >= 0) ? Math.floor(saved.best) : 0;
    S.muted = !!saved.muted;
  }
  Sound.setMuted(S.muted);
  S.touch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) ||
    !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  grainCanvas = makeGrain();
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 80); });

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('lostpointercapture', onPointerUp);
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('blur', function () { releaseAllInput(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      releaseAllInput();
      if (S.state === 'playing') { S.state = 'paused'; Sound.bgmSync(false); updateUIButtons(); }
    }
  });

  btnMute = document.getElementById('btnMute');
  btnPause = document.getElementById('btnPause');
  btnBack = document.getElementById('btnBack');
  if (btnMute) btnMute.addEventListener('click', function (e) { e.preventDefault(); toggleMute(); try { btnMute.blur(); } catch (err) {} });
  if (btnPause) btnPause.addEventListener('click', function (e) { e.preventDefault(); togglePause(); try { btnPause.blur(); } catch (err) {} });

  updateUIButtons();
  Sound.bgmInit();

  // 커버 일러스트 로드 (실패해도 게임은 시작)
  IMG.cover = new Image();
  var done = false;
  var finish = function () {
    if (done) return;
    done = true;
    S.ready = true;
    S.state = 'title';
    updateUIButtons();
  };
  IMG.cover.onload = function () { coverReady = true; finish(); };
  IMG.cover.onerror = function () { coverReady = false; finish(); };
  IMG.cover.src = 'assets/cover.png';
  setTimeout(finish, 3500);

  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- 디버그/테스트 API
window.__game = {
  version: '1.1.0',
  get ready() { return S.ready; },
  get state() { return S.state; },
  get score() { return S.score; },
  get best() { return S.best; },
  get hearts() { return S.hearts; },
  get combo() { return S.combo; },
  get shellT() { return S.shellT; },
  get invulnT() { return S.invulnT; },
  get mouthOpen() { return P.mouthOpen; },
  get mouthTarget() { return P.mouthTarget; },
  get chompT() { return P.chompT; },
  get sootT() { return P.sootT; },
  get xEyes() { return S.invulnT > 0 && S.shellT <= 0; },
  get lastHitKind() { return S.lastHitKind; },
  get bubbles() { return floaters.filter(function (f) { return !!f.bubble; }).map(function (f) { return f.text; }); },
  get floatTexts() { return floaters.map(function (f) { return f.text; }); },
  get speed() { return S.speed; },
  get theme() { return THEMES[S.themeCur].key; },
  get themeIdx() { return S.themeCur; },
  get themeMix() { return S.themeMix; },
  get muted() { return Sound.muted; },
  get soundLast() { return Sound.last; },
  get soundLog() { return Sound.log; },
  get coverReady() { return coverReady && !!(IMG.cover && IMG.cover.naturalWidth > 0); },
  S: S, P: P, Sound: Sound, pickups: pickups, hazards: hazards, particles: particles, floaters: floaters,
  uiRects: uiRects,
  start: function () { startGame(); },
  restart: function () { startGame(); },
  pause: function () { togglePause(); },
  toTitle: function () { toTitle(); },
  press: function () { if (S.state === 'playing') { input.keyJump = true; pressJump(); } },
  release: function () { input.keyJump = false; onJumpRelease(); },
  spawnPickup: function (kind, dx, h) {
    return spawnPickup(kind, P.x + (dx == null ? 220 : dx), hy(h == null ? 80 : h));
  },
  spawnHazard: function (kind, dx, h, opt) {
    return spawnHazard(kind, P.x + (dx == null ? 320 : dx), { h: h, leapH: opt && opt.leapH, triggerX: opt && opt.triggerX });
  },
  giveShell: function () { if (S.state === 'playing') activateShell(); },
  hurt: function () { S.invulnT = 0; hurtPlayer(); },
  hurtBy: function (kind) { S.invulnT = 0; hurtPlayer(kind || 'bomb', P.x + 24, P.y - 10); },
  setHearts: function (n) { S.hearts = clamp(n | 0, 0, S.maxHearts); },
  setInvuln: function (n) { S.invulnT = Math.max(0, n || 0); },
  setScore: function (n) { S.score = Math.max(0, n | 0); syncTheme(); },
  addScore: function (n) { addScore(n | 0); },
  clearField: function () { pickups.length = 0; hazards.length = 0; particles.length = 0; floaters.length = 0; },
  setHold: function (v) { input.keyJump = !!v; },
  setWhaleY: function (h) { P.y = WHALE_BASE_Y - (h || 0); P.grounded = false; }
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

})();
