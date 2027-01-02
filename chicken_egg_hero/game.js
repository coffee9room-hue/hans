/* =========================================================================
   준영이의 꼬꼬 대파 히어로 — game.js (part 1: 상수 · 유틸 · 사운드 · 풀)
   - 둘째 아들 준영이(초4)가 직접 그린 닭 캐릭터(대파 + 닭 모양 알 총),
     1000톤 근육 닭(달걀후라이 변신) 손그림을 그대로 주인공으로 사용.
   - 모든 그래픽은 assets/*.png(준영이 그림 누끼) + 캔버스 절차 드로잉.
   - 효과음은 Web Audio 합성, BGM은 assets/bgm.mp3(Suno 'Cluck Hero Arcade' v1, 55.88초 루프).
   ========================================================================= */
(() => {
'use strict';

// ---------------------------------------------------------------- 상수
const VW = 1280, VH = 720;          // 논리 캔버스 크기 (16:9)
const GROUND_Y = 600;                // 땅 표면 y
const GRAVITY = 2300;
const MAX_STAGE = 3;
const SAVE_KEY = 'chickenEggHero.v1';
const SKIN_KEY = 'chickenEggHero.skin';   // 'illust' | 'hand'
const FONT = '"Noto Sans KR","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic","Jua","sans-serif"';
const TAU = Math.PI * 2;

// 플레이어(꼬꼬) 크기
const HERO_H = 128;
const HERO_W = HERO_H * 456 / 480;
const HERO_HW = 26, HERO_HH = 44;       // 히트박스 반폭/반높이(중심은 발에서 46 위)
const MUSCLE_SCALE = 2.325;             // 근육 닭 변신 시 1.55배 × 1.5 = 2.325배 (기존 대비 1.5배 확대)
const MUSCLE_H = HERO_H * MUSCLE_SCALE; // ≈ 297.6
const MUSCLE_W = MUSCLE_H * 488 / 760;
const MUSCLE_CY = 117;                  // 히트박스 중심 높이(발에서 위로) — 기존 78 × 1.5
const MUSCLE_HW = 60, MUSCLE_HH = 111;  // 히트박스 반폭/반높이 — 기존 40/74 × 1.5
const MUSCLE_TIME = 10;                 // 변신 지속 10초
// 총(닭 모양 알 총) 메타 — gun.png 실측 비율
const GUN_GH = 78;
const GUN_GW = GUN_GH * 324 / 300;
const GUN_GRIP_X = 0.1668, GUN_GRIP_Y = 0.5789, GUN_MUZZLE_X = 0.8566;

// ---------------------------------------------------------------- 유틸
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sign = (v) => (v < 0 ? -1 : 1);
const now = () => performance.now() / 1000;

function rectsOverlap(ax, ay, ahw, ahh, bx, by, bhw, bhh) {
  return Math.abs(ax - bx) < ahw + bhw && Math.abs(ay - by) < ahh + bhh;
}
function circleRect(cx, cy, r, rx, ry, rhw, rhh) {
  const nx = clamp(cx, rx - rhw, rx + rhw);
  const ny = clamp(cy, ry - rhh, ry + rhh);
  const dx = cx - nx, dy = cy - ny;
  return dx * dx + dy * dy <= r * r;
}

// localStorage 안전 래퍼 (사생활 보호 모드 등에서도 죽지 않게)
const Store = {
  get(key, fallback) {
    try {
      const v = window.localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  },
  set(key, val) {
    try { window.localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* ignore */ }
  }
};

// ---------------------------------------------------------------- 사운드 (Web Audio 합성)
const Sound = {
  ctx: null, master: null, muted: false, noiseBuf: null, active: 0,
  bgm: null, bgmRate: 1, BGM_SRC: 'assets/bgm.mp3', BGM_VOL: 0.4, BGM_RATE_MUSCLE: 1.12,
  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.7);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    } catch (e) { this.ctx = null; }
  },
  unlock() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      try { this.ctx.resume().catch(() => {}); } catch (e) { /* ignore */ }
    }
  },
  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    if (this.muted) this.bgmPause();
  },
  // ---- BGM (assets/bgm.mp3 · loop · 볼륨 0.4) ----
  bgmInit() {
    if (this.bgm) return this.bgm;
    try {
      const a = new Audio(this.BGM_SRC);
      a.loop = true;
      a.preload = 'auto';
      a.volume = this.BGM_VOL;
      try { a.playbackRate = this.bgmRate; } catch (e) { /* ignore */ }
      this.bgm = a;
    } catch (e) { this.bgm = null; }
    return this.bgm;
  },
  bgmPlay() {
    const a = this.bgmInit();
    if (!a || this.muted) return;
    try {
      const pr = a.play();
      if (pr && typeof pr.catch === 'function') pr.catch(() => {});   // 자동재생 정책 차단은 조용히 무시
    } catch (e) { /* ignore */ }
  },
  bgmPause() {
    if (!this.bgm) return;
    try { this.bgm.pause(); } catch (e) { /* ignore */ }
  },
  bgmRestart() {
    const a = this.bgmInit();
    if (!a) return;
    try { a.currentTime = 0; } catch (e) { /* ignore */ }
    this.bgmSetRate(1);
    this.bgmPlay();
  },
  bgmSetRate(r) {
    this.bgmRate = r;
    if (!this.bgm) return;
    try { this.bgm.playbackRate = r; } catch (e) { /* ignore */ }
  },
  tone(o) {
    if (!this.ctx || this.muted || this.active > 48) return;
    try {
      const ctx = this.ctx;
      const t0 = ctx.currentTime + (o.delay || 0);
      const dur = o.dur || 0.12;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(Math.max(20, o.freq || 440), t0);
      if (o.to != null && o.to !== o.freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
      }
      const vol = o.vol == null ? 0.16 : o.vol;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + (o.attack || 0.008));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(this.master);
      this.active++;
      osc.onended = () => { this.active = Math.max(0, this.active - 1); try { osc.disconnect(); g.disconnect(); } catch (e) {} };
      osc.start(t0); osc.stop(t0 + dur + 0.03);
    } catch (e) { /* ignore */ }
  },
  noise(o) {
    if (!this.ctx || this.muted || !this.noiseBuf || this.active > 48) return;
    try {
      const ctx = this.ctx;
      const t0 = ctx.currentTime + (o.delay || 0);
      const dur = o.dur || 0.15;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = o.type || 'bandpass';
      f.Q.value = o.q || 1.1;
      f.frequency.setValueAtTime(Math.max(40, o.f0 || 1200), t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(40, o.f1 || o.f0 || 1200), t0 + dur);
      const g = ctx.createGain();
      const vol = o.vol == null ? 0.18 : o.vol;
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      this.active++;
      src.onended = () => { this.active = Math.max(0, this.active - 1); try { src.disconnect(); f.disconnect(); g.disconnect(); } catch (e) {} };
      src.start(t0); src.stop(t0 + dur + 0.03);
    } catch (e) { /* ignore */ }
  },
  // ---- 효과음 ----
  shoot() { this.tone({ freq: 900, to: 340, dur: 0.07, type: 'square', vol: 0.055 }); this.noise({ f0: 2400, f1: 800, dur: 0.04, vol: 0.05 }); },
  shootBig() { this.tone({ freq: 620, to: 180, dur: 0.12, type: 'sawtooth', vol: 0.075 }); this.noise({ f0: 1600, f1: 300, dur: 0.07, vol: 0.08 }); },
  hit() { this.noise({ f0: 1900, f1: 500, dur: 0.07, vol: 0.16 }); this.tone({ freq: 300, to: 140, dur: 0.06, type: 'triangle', vol: 0.09 }); },
  pop() { this.tone({ freq: 520, to: 1100, dur: 0.09, type: 'triangle', vol: 0.14 }); this.noise({ f0: 1400, f1: 400, dur: 0.09, vol: 0.10, delay: 0.01 }); },
  jump() { this.tone({ freq: 300, to: 760, dur: 0.14, type: 'triangle', vol: 0.14 }); },
  onion() { this.noise({ f0: 500, f1: 2800, dur: 0.16, vol: 0.16, q: 0.8 }); this.noise({ f0: 2400, f1: 500, dur: 0.2, vol: 0.14, delay: 0.10, q: 0.9 }); this.tone({ freq: 700, to: 1900, dur: 0.12, type: 'sawtooth', vol: 0.06 }); },
  slam() { this.tone({ freq: 150, to: 42, dur: 0.5, type: 'sine', vol: 0.42 }); this.noise({ f0: 900, f1: 90, dur: 0.42, vol: 0.34, type: 'lowpass', q: 0.7, delay: 0.05 }); this.tone({ freq: 90, to: 60, dur: 0.3, type: 'square', vol: 0.1, delay: 0.03 }); },
  pick() { this.tone({ freq: 660, to: 990, dur: 0.08, type: 'sine', vol: 0.16 }); this.tone({ freq: 990, to: 1320, dur: 0.1, type: 'sine', vol: 0.14, delay: 0.06 }); },
  power() { [523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.12, type: 'square', vol: 0.09, delay: i * 0.055 })); },
  transform() {
    // 🍳 → 1000톤 근육 닭! 웅장한 팡파르
    const seq = [392, 523, 659, 784, 1047, 1319];
    seq.forEach((f, i) => this.tone({ freq: f, dur: 0.16, type: 'square', vol: 0.11, delay: i * 0.07 }));
    [262, 330, 392, 523].forEach((f) => this.tone({ freq: f, dur: 0.9, type: 'sawtooth', vol: 0.055, delay: 0.42, attack: 0.02 }));
    this.tone({ freq: 180, to: 70, dur: 0.7, type: 'sine', vol: 0.34, delay: 0.0 });
    this.noise({ f0: 400, f1: 5200, dur: 0.5, vol: 0.14, delay: 0.3, q: 0.6 });
  },
  revert() { this.tone({ freq: 700, to: 330, dur: 0.22, type: 'triangle', vol: 0.13 }); },
  boss() { this.tone({ freq: 120, to: 70, dur: 0.7, type: 'sawtooth', vol: 0.16 }); this.tone({ freq: 180, to: 90, dur: 0.7, type: 'square', vol: 0.07, delay: 0.05 }); this.noise({ f0: 300, f1: 90, dur: 0.6, vol: 0.12, type: 'lowpass' }); },
  hurt() { this.tone({ freq: 240, to: 80, dur: 0.24, type: 'square', vol: 0.16 }); this.noise({ f0: 1200, f1: 200, dur: 0.18, vol: 0.14 }); },
  denied() { this.tone({ freq: 200, to: 160, dur: 0.1, type: 'square', vol: 0.07 }); },
  stageClear() {
    [523, 523, 523, 659, 784, 659, 784, 1047].forEach((f, i) =>
      this.tone({ freq: f, dur: i === 7 ? 0.5 : 0.14, type: 'square', vol: 0.10, delay: i * 0.12 }));
  },
  allClear() {
    const mel = [[523, 0], [659, 0.13], [784, 0.26], [1047, 0.39], [880, 0.56], [1047, 0.69], [1319, 0.82], [1568, 1.0]];
    mel.forEach(([f, d]) => this.tone({ freq: f, dur: d > 0.9 ? 0.8 : 0.18, type: 'square', vol: 0.11, delay: d }));
    [262, 330, 392, 523, 659].forEach((f) => this.tone({ freq: f, dur: 0.9, type: 'sawtooth', vol: 0.05, delay: 1.0, attack: 0.03 }));
  },
  gameover() {
    [523, 466, 392, 330, 262, 196].forEach((f, i) => this.tone({ freq: f, dur: 0.28, type: 'triangle', vol: 0.14, delay: i * 0.16 }));
  },
  pause() { this.tone({ freq: 520, to: 420, dur: 0.09, type: 'square', vol: 0.08 }); },
  firework() { this.noise({ f0: 1800, f1: 200, dur: 0.35, vol: 0.12, q: 0.6 }); this.tone({ freq: 700, to: 120, dur: 0.3, type: 'triangle', vol: 0.07 }); }
};

// ---------------------------------------------------------------- 이미지 · 스킨(✨ 일러스트 ↔ 🎨 손그림)
// IMG는 "현재 적용 중인 스킨"의 활성 이미지 4종을 가리킨다. 스킨을 바꾸면 4종이 한 번에 교체된다.
const IMG = { hero: null, gun: null, muscle: null, kettle: null };
const SKIN_ORDER = ['illust', 'hand'];
const SKIN_DEFS = {
  illust: {
    label: '✨ 일러스트',
    hero: { src: 'assets/hero_illust.png', anchorX: 0.555 },            // 발 중심(스프라이트 폭 대비)
    gun: { src: 'assets/gun_illust.png', gripX: 0.24, gripY: 0.66, muzzleX: 0.955 },
    muscle: { src: 'assets/muscle_hero_illust.png' },
    kettle: { src: 'assets/kettlebell_illust.png' }
  },
  hand: {
    label: '🎨 손그림',
    hero: { src: 'assets/hero.png', anchorX: 0.5 },
    gun: { src: 'assets/gun.png', gripX: GUN_GRIP_X, gripY: GUN_GRIP_Y, muzzleX: GUN_MUZZLE_X },
    muscle: { src: 'assets/muscle_hero.png' },
    kettle: { src: 'assets/kettlebell.png' }
  }
};
const IMG_CACHE = { illust: {}, hand: {} };
let skinPref = 'illust';

function loadAssets() {
  const jobs = [];
  for (const skin of SKIN_ORDER) {
    for (const key of ['hero', 'gun', 'muscle', 'kettle']) {
      jobs.push(new Promise((resolve) => {
        const im = new Image();
        im.onload = () => { IMG_CACHE[skin][key] = im; resolve({ skin, key, ok: true }); };
        im.onerror = () => { IMG_CACHE[skin][key] = null; resolve({ skin, key, ok: false }); };
        im.src = SKIN_DEFS[skin][key].src;
      }));
    }
  }
  return Promise.all(jobs);
}
function skinHas(skin) {
  const c = IMG_CACHE[skin];
  return !!(c && c.hero && c.gun && c.muscle && c.kettle);
}
// pref: 사용자가 고른 스킨. 일러스트 이미지가 없으면 손그림으로 안전하게 대체한다.
function applySkin(pref, save) {
  skinPref = (pref === 'hand') ? 'hand' : 'illust';
  S.skin = (skinPref === 'illust' && skinHas('illust')) ? 'illust' : 'hand';
  const c = IMG_CACHE[S.skin];
  IMG.hero = c.hero || null; IMG.gun = c.gun || null; IMG.muscle = c.muscle || null; IMG.kettle = c.kettle || null;
  if (save) Store.set(SKIN_KEY, skinPref);
}
function toggleSkin() {
  applySkin(skinPref === 'illust' ? 'hand' : 'illust', true);
  Sound.tone({ freq: 660, to: 990, dur: 0.09, type: 'triangle', vol: 0.1 });
}
function imgAspect(im, fb) {
  return (im && im.naturalWidth && im.naturalHeight) ? im.naturalWidth / im.naturalHeight : fb;
}
function heroAnchorX() {
  const d = SKIN_DEFS[S.skin] || SKIN_DEFS.hand;
  return d.hero.anchorX;
}

// ---------------------------------------------------------------- 풀(고정 크기)
function makePool(n, factory) {
  const arr = [];
  for (let i = 0; i < n; i++) { const o = factory(); o.alive = false; arr.push(o); }
  return arr;
}
function alloc(pool) {
  for (let i = 0; i < pool.length; i++) if (!pool[i].alive) { pool[i].alive = true; return pool[i]; }
  return null;
}

// 파티클 (껍질·노른자·먼지·별·링·폭죽)
const MAX_PARTICLES = 520;
const particles = makePool(MAX_PARTICLES, () => ({
  alive: false, kind: 'dot', x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 1,
  life: 0, max: 1, size: 8, col: '#fff', rot: 0, vr: 0, grow: 0, text: '', textSize: 24, a: 1
}));

// 떠오르는 점수 텍스트
const MAX_TEXTS = 40;
const floatTexts = makePool(MAX_TEXTS, () => ({
  alive: false, text: '', x: 0, y: 0, vy: -70, life: 0, max: 0.9, size: 26, col: '#fff', stroke: '#4a2c12'
}));

// 플레이어 알 총알
const MAX_PB = 160;
const pBullets = makePool(MAX_PB, () => ({
  alive: false, x: 0, y: 0, vx: 0, vy: 0, r: 12, dmg: 1, pierce: 0, kind: 'egg', life: 0, rot: 0, spin: 0, hitT: 0, lastHit: null, hits: []
}));

// 적 탄
const MAX_EB = 260;
const eBullets = makePool(MAX_EB, () => ({
  alive: false, x: 0, y: 0, vx: 0, vy: 0, r: 10, kind: 'seed', life: 0, rot: 0
}));

// 적
const MAX_ENEMIES = 32;
const enemies = makePool(MAX_ENEMIES, () => ({
  alive: false, type: 'jelly', x: 0, y: 0, vx: 0, vy: 0, vw: 58, vh: 52, hw: 29, hh: 26,
  hp: 1, maxHp: 1, score: 100, t: 0, phase: 0, flash: 0, facing: -1, onGround: false,
  hopCd: 0, shootCd: 0, ringCd: 0, summonCd: 0, hops: 0, baseY: 0, boss: false, dying: 0,
  hurtT: 0, hue: 0, name: '', enter: 0, dead: false, squish: 0, throwT: 0
}));

// 아이템
const MAX_ITEMS = 16;
const items = makePool(MAX_ITEMS, () => ({
  alive: false, kind: 'goldEgg', x: 0, y: 0, vy: 0, baseY: 0, t: 0, floating: true, landed: false, life: 0, alpha: 1
}));
// =========================================================================
//  part 2: 게임 상태 · 스테이지 정의 · 배경(스케치북 파스텔) 프리렌더 · 그리기 헬퍼
// =========================================================================

// ---------------------------------------------------------------- 전역 상태
const S = {
  state: 'loading',          // loading | title | playing | paused | stageclear | clear | gameover
  ready: false,
  loadError: false,
  time: 0,                   // 전체 렌더 애니메이션 시간
  t: 0,                      // 플레이 시간
  score: 0, best: 0, combo: 0, comboT: 0, maxCombo: 0,
  stageIdx: 0, stageT: 0, stage: null,
  camX: 0, shake: 0, flash: 0, flashCol: '#ffffff', hitstop: 0,
  banner: null,              // { text, sub, t, dur, col }
  boss: null, bossSpawned: false, bossDeadT: 0,
  eggNext: 9, eggActive: false, powerNext: 14, powerAlt: 0,
  clearT: 0, overT: 0, fwT: 0,
  showTouch: false,
  muted: false,
  skin: 'illust',            // 현재 적용 중인 스킨(illus | hand) — 기본값 ✨ 일러스트
  buttons: [],               // 이번 프레임 클릭 가능한 UI 영역 {id,x,y,w,h,r?}
  viewScale: 1,
  titleCam: 0,
  spawnCursor: 0
};

// ---------------------------------------------------------------- 플레이어
const P = {
  x: 200, y: GROUND_Y, vx: 0, vy: 0,
  onGround: true, facing: 1,
  hp: 3, maxHp: 3, inv: 0,
  fireCd: 0, recoil: 0,
  jumpBuf: 0, coyote: 0,
  gauge: 0, gaugeMax: 100,
  swingT: 0, swingDur: 0.42, swingHit: false,
  slamT: 0, slamDur: 0.55, slamHit: false, slamCd: 0, muscleHitCd: 0,
  power: 'normal', powerT: 0, powerMax: 12,
  muscleT: 0, muscleMax: MUSCLE_TIME,
  stepT: 0,
  dead: false, deadT: 0
};

// ---------------------------------------------------------------- 입력 상태
const keys = { left: false, right: false, shoot: false };
const touch = { left: false, right: false, fire: false, jump: false, onion: false };
let jumpPress = false, onionPress = false;   // 한 프레임성 엣지 트리거

// ---------------------------------------------------------------- 스테이지 정의
// spawns[i].x = 카메라 오른쪽 끝이 이 월드 x에 닿으면 등장(화면 밖 오른쪽에서 들어옴)
const STAGE_DEFS = [
  {
    id: 0, title: 'Stage 1', name: '잔디 농장', theme: 'farm', length: 3900,
    bossTrigger: 3230, bossType: 'kingSlime',
    spawns: [
      { x: 1340, type: 'jelly' },
      { x: 1560, type: 'jelly' },
      { x: 1810, type: 'bee', n: 2 },
      { x: 2080, type: 'pan' },
      { x: 2330, type: 'jelly', n: 2 },
      { x: 2580, type: 'bee', n: 2 },
      { x: 2820, type: 'pan' },
      { x: 3030, type: 'jelly', n: 3 }
    ]
  },
  {
    id: 1, title: 'Stage 2', name: '노을 들판', theme: 'sunset', length: 4300,
    bossTrigger: 3630, bossType: 'goldPan',
    spawns: [
      { x: 1340, type: 'bee', n: 2 },
      { x: 1560, type: 'jelly', n: 2 },
      { x: 1800, type: 'pan' },
      { x: 2040, type: 'bee', n: 2 },
      { x: 2260, type: 'jelly', n: 3 },
      { x: 2480, type: 'pan' },
      { x: 2700, type: 'bee', n: 2 },
      { x: 2920, type: 'pan' },
      { x: 3120, type: 'jelly', n: 2 },
      { x: 3300, type: 'bee', n: 3 },
      { x: 3460, type: 'pan' }
    ]
  },
  {
    id: 2, title: 'Stage 3', name: '부엌 카운터', theme: 'kitchen', length: 4700,
    bossTrigger: 4030, bossType: 'panKing',
    spawns: [
      { x: 1340, type: 'jelly', n: 2 },
      { x: 1520, type: 'pan' },
      { x: 1740, type: 'bee', n: 3 },
      { x: 1980, type: 'jelly', n: 3 },
      { x: 2220, type: 'pan' },
      { x: 2420, type: 'bee', n: 2 },
      { x: 2620, type: 'pan', n: 2 },
      { x: 2860, type: 'jelly', n: 3 },
      { x: 3080, type: 'bee', n: 3 },
      { x: 3300, type: 'pan' },
      { x: 3500, type: 'bee', n: 2 },
      { x: 3700, type: 'jelly', n: 3 },
      { x: 3860, type: 'pan' }
    ]
  }
];

// 적 기본 능력치
const ENEMY_DEF = {
  jelly:     { vw: 58,  vh: 52,  hp: 2, score: 100 },
  miniJelly: { vw: 44,  vh: 40,  hp: 1, score: 80 },
  bee:       { vw: 52,  vh: 44,  hp: 1, score: 150 },
  pan:       { vw: 90,  vh: 88,  hp: 4, score: 250 },
  kingSlime: { vw: 216, vh: 172, hp: 48,  score: 3000, boss: true, name: '킹 슬라임' },
  goldPan:   { vw: 236, vh: 208, hp: 78,  score: 4000, boss: true, name: '거대 황금 프라이팬' },
  panKing:   { vw: 256, vh: 236, hp: 115, score: 5000, boss: true, name: '황금 프라이팬 킹' }
};

// ---------------------------------------------------------------- 캔버스 헬퍼
function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function rrect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawText(ctx, str, x, y, size, opt) {
  const o = opt || {};
  const lw = o.lw != null ? o.lw : Math.max(3, size * 0.15);
  ctx.save();
  ctx.globalAlpha *= (o.alpha != null ? o.alpha : 1);
  ctx.font = `${o.weight || 900} ${size}px ${o.font || FONT}`;
  ctx.textAlign = o.align || 'center';
  ctx.textBaseline = o.baseline || 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  if (lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = o.stroke || '#3a2412'; ctx.strokeText(str, x, y); }
  ctx.fillStyle = o.fill || '#ffffff';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function heartPath(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.42);
  ctx.bezierCurveTo(x - s * 1.25, y - s * 0.35, x - s * 0.55, y - s * 1.05, x, y - s * 0.42);
  ctx.bezierCurveTo(x + s * 0.55, y - s * 1.05, x + s * 1.25, y - s * 0.35, x, y + s * 0.42);
  ctx.closePath();
}

function starPath(ctx, x, y, r1, r2, n, rot) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? r1 : r2;
    const a = (rot || 0) + i * Math.PI / n;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawTiled(ctx, img, offsetX, y, par) {
  const w = img.width;
  const ox = (((offsetX * (par == null ? 1 : par)) % w) + w) % w;
  for (let x = -ox; x < VW; x += w) ctx.drawImage(img, x, y);
}

// ---------------------------------------------------------------- 배경 프리렌더
const bgCache = {};

function buildTheme(theme) {
  if (bgCache[theme]) return bgCache[theme];
  const T = { theme };
  if (theme === 'farm') buildFarm(T);
  else if (theme === 'sunset') buildSunset(T);
  else buildKitchen(T);
  bgCache[theme] = T;
  return T;
}

// 주기 함수로 언덕을 그려 타일 이음새가 없게 함
function paintHill(c, W, baseY, amp, waves, phase, color) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, VH);
  for (let x = 0; x <= W; x += 8) {
    const y = baseY + Math.sin((x / W) * TAU * waves + phase) * amp +
      Math.sin((x / W) * TAU * waves * 2 + phase * 1.7) * amp * 0.32;
    c.lineTo(x, y);
  }
  c.lineTo(W, VH);
  c.closePath();
  c.fill();
}

function paintCloud(g, x, y, s, col, shade) {
  g.save();
  g.translate(x, y); g.scale(s, s);
  g.fillStyle = col;
  g.beginPath();
  g.arc(-52, 8, 30, 0, TAU); g.arc(-18, -12, 40, 0, TAU);
  g.arc(26, -6, 34, 0, TAU); g.arc(58, 10, 26, 0, TAU);
  g.rect(-52, 6, 112, 30);
  g.fill();
  if (shade) {
    g.fillStyle = shade; g.globalAlpha = 0.5;
    g.beginPath(); g.ellipse(4, 30, 62, 10, 0, 0, TAU); g.fill();
  }
  g.restore();
}

// ---- Stage 1: 잔디 농장 ----
function buildFarm(T) {
  const W = VW, H = VH;
  const far = mk(W, H), f = far.getContext('2d');
  const g = f.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#7fd4ff'); g.addColorStop(0.55, '#bdeeff'); g.addColorStop(1, '#e9fbff');
  f.fillStyle = g; f.fillRect(0, 0, W, H);
  // 해
  f.save(); f.translate(1060, 118);
  f.fillStyle = '#fff3a3'; f.globalAlpha = 0.55;
  for (let i = 0; i < 12; i++) { f.save(); f.rotate(i * TAU / 12); f.fillRect(-7, -130, 14, 40); f.restore(); }
  f.globalAlpha = 1; f.fillStyle = '#ffe873'; f.beginPath(); f.arc(0, 0, 66, 0, TAU); f.fill();
  f.fillStyle = '#fff6b8'; f.beginPath(); f.arc(-16, -16, 30, 0, TAU); f.fill();
  f.strokeStyle = '#c98a00'; f.lineWidth = 5; f.lineCap = 'round';
  f.beginPath(); f.arc(-20, -4, 9, Math.PI * 1.1, Math.PI * 1.9); f.stroke();
  f.beginPath(); f.arc(20, -4, 9, Math.PI * 1.1, Math.PI * 1.9); f.stroke();
  f.beginPath(); f.arc(0, 14, 18, 0.15, Math.PI - 0.15); f.stroke();
  f.restore();
  paintCloud(f, 220, 130, 1.15, '#ffffff', '#cfe9f7');
  paintCloud(f, 600, 90, 0.85, '#ffffff', '#cfe9f7');
  paintCloud(f, 900, 190, 0.7, '#ffffff', '#cfe9f7');
  paintCloud(f, 1170, 252, 0.6, '#ffffff', '#cfe9f7');
  paintHill(f, W, 512, 34, 2, 0.6, '#a9e08a');
  paintHill(f, W, 548, 24, 3, 2.1, '#97d77a');
  T.far = far;

  const mid = mk(W, H), m = mid.getContext('2d');
  function tree(x, base, s, crown, crown2) {
    m.save(); m.translate(x, base); m.scale(s, s);
    m.fillStyle = '#a5713f'; rrect(m, -10, -70, 20, 76, 6); m.fill();
    m.fillStyle = crown; m.beginPath(); m.arc(0, -96, 52, 0, TAU); m.arc(-38, -72, 36, 0, TAU); m.arc(40, -72, 36, 0, TAU); m.fill();
    m.fillStyle = crown2; m.beginPath(); m.arc(-14, -112, 26, 0, TAU); m.arc(20, -104, 20, 0, TAU); m.fill();
    m.restore();
  }
  tree(170, 600, 1.1, '#69c25a', '#86d672');
  tree(530, 600, 0.88, '#74ca62', '#93dd7c');
  tree(975, 600, 1.02, '#65bd57', '#82d26e');
  // 울타리 (80px 간격 → 1280에 딱 맞아 이음새 없음)
  m.fillStyle = '#fff8ea'; m.strokeStyle = '#e2cda2'; m.lineWidth = 4;
  for (let x = 6; x < W; x += 80) { rrect(m, x, 548, 18, 58, 6); m.fill(); m.stroke(); }
  rrect(m, 0, 562, W, 14, 6); m.fill(); m.stroke();
  rrect(m, 0, 588, W, 14, 6); m.fill(); m.stroke();
  m.fillStyle = '#7fd066';
  for (const bx of [300, 760, 1150]) {
    m.beginPath(); m.arc(bx, 606, 34, Math.PI, 0); m.arc(bx + 34, 606, 26, Math.PI, 0); m.arc(bx - 34, 606, 24, Math.PI, 0); m.fill();
  }
  T.mid = mid;

  const gr = mk(W, 140), gg = gr.getContext('2d');
  gg.fillStyle = '#c99a5e'; gg.fillRect(0, 0, W, 140);
  gg.fillStyle = '#b9884d';
  for (let i = 0; i < 90; i++) { const x = (i * 173 + 31) % W, y = 34 + (i * 53) % 96; gg.beginPath(); gg.ellipse(x, y, 5 + (i % 3) * 2, 3, 0, 0, TAU); gg.fill(); }
  gg.fillStyle = '#6ecf4b'; gg.fillRect(0, 0, W, 28);
  gg.fillStyle = '#59b93b';
  gg.beginPath(); gg.moveTo(0, 28);
  for (let x = 0; x < W; x += 32) gg.quadraticCurveTo(x + 16, 40, x + 32, 28);
  gg.lineTo(W, 0); gg.lineTo(0, 0); gg.closePath(); gg.fill();
  gg.fillStyle = '#8ee06a'; gg.fillRect(0, 0, W, 8);
  T.ground = gr;
}

// ---- Stage 2: 노을 들판 ----
function buildSunset(T) {
  const W = VW, H = VH;
  const far = mk(W, H), f = far.getContext('2d');
  const g = f.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#ff8a5c'); g.addColorStop(0.42, '#ffb36b'); g.addColorStop(0.72, '#ffd88f'); g.addColorStop(1, '#ffeebb');
  f.fillStyle = g; f.fillRect(0, 0, W, H);
  f.save(); f.translate(880, 468);
  f.fillStyle = '#ff7a4d'; f.globalAlpha = 0.30; f.beginPath(); f.arc(0, 0, 225, 0, TAU); f.fill();
  f.globalAlpha = 0.45; f.beginPath(); f.arc(0, 0, 176, 0, TAU); f.fill();
  f.globalAlpha = 1; f.fillStyle = '#ff7043'; f.beginPath(); f.arc(0, 0, 130, 0, TAU); f.fill();
  f.fillStyle = '#ffb066'; f.beginPath(); f.arc(0, 0, 94, 0, TAU); f.fill();
  f.fillStyle = '#ffe28a';
  f.beginPath(); f.arc(-30, -20, 24, 0, TAU); f.fill(); f.beginPath(); f.arc(34, 22, 16, 0, TAU); f.fill();
  f.restore();
  paintCloud(f, 260, 150, 1.2, '#ffd0b0', '#ff9d7d');
  paintCloud(f, 640, 110, 0.8, '#ffd7bb', '#ffa486');
  paintCloud(f, 1050, 210, 0.75, '#ffc7a6', '#ff9a7a');
  paintCloud(f, 480, 250, 0.55, '#ffdcc4', '#ffab8f');
  f.strokeStyle = '#8a4a3a'; f.lineWidth = 4; f.lineCap = 'round';
  for (const [bx, by, s] of [[420, 200, 1], [470, 170, 0.8], [540, 215, 0.7], [980, 150, 0.9]]) {
    f.beginPath(); f.moveTo(bx - 14 * s, by); f.quadraticCurveTo(bx - 5 * s, by - 9 * s, bx, by);
    f.quadraticCurveTo(bx + 5 * s, by - 9 * s, bx + 14 * s, by); f.stroke();
  }
  paintHill(f, W, 500, 40, 2, 1.0, '#d98a63');
  paintHill(f, W, 545, 30, 3, 2.6, '#c97a55');
  T.far = far;

  const mid = mk(W, H), m = mid.getContext('2d');
  // 황금 밀밭 물결 (주기 함수)
  m.fillStyle = '#e3a94b';
  m.beginPath(); m.moveTo(0, 600);
  for (let x = 0; x <= W; x += 8) m.lineTo(x, 588 + Math.sin((x / W) * TAU * 4) * 10);
  m.lineTo(W, 720); m.lineTo(0, 720); m.closePath(); m.fill();
  m.fillStyle = '#f0bd58';
  for (let x = 8; x < W; x += 46) { m.beginPath(); m.ellipse(x, 612 + (x % 3) * 5, 10, 26, 0.15, 0, TAU); m.fill(); }
  function hay(x, y, s) {
    m.save(); m.translate(x, y); m.scale(s, s);
    m.fillStyle = '#e8b54f'; m.beginPath(); m.arc(0, 0, 46, Math.PI, 0); m.fill();
    m.strokeStyle = '#c89030'; m.lineWidth = 4; m.beginPath(); m.arc(0, 0, 30, Math.PI, 0); m.stroke();
    m.restore();
  }
  hay(230, 606, 1.0); hay(760, 606, 0.8); hay(1120, 606, 1.05);
  // 허수아비
  m.save(); m.translate(520, 604);
  m.fillStyle = '#8a5a3c'; m.fillRect(-6, -110, 12, 112); m.fillRect(-48, -84, 96, 10);
  m.fillStyle = '#e2574c'; m.beginPath(); m.arc(0, -126, 26, 0, TAU); m.fill();
  m.fillStyle = '#f7e2a1'; m.beginPath(); m.arc(0, -126, 18, 0, TAU); m.fill();
  m.fillStyle = '#4a3326'; m.beginPath(); m.arc(-6, -130, 3, 0, TAU); m.arc(6, -130, 3, 0, TAU); m.fill();
  m.strokeStyle = '#4a3326'; m.lineWidth = 3; m.beginPath(); m.arc(0, -122, 7, 0.15, Math.PI - 0.15); m.stroke();
  m.fillStyle = '#b8524a'; m.beginPath(); m.moveTo(-34, -142); m.lineTo(34, -142); m.lineTo(0, -176); m.closePath(); m.fill();
  m.restore();
  T.mid = mid;

  const gr = mk(W, 140), gg = gr.getContext('2d');
  gg.fillStyle = '#b97a45'; gg.fillRect(0, 0, W, 140);
  gg.fillStyle = '#a56a3a';
  for (let i = 0; i < 70; i++) { const x = (i * 191 + 13) % W, y = 40 + (i * 67) % 92; gg.beginPath(); gg.ellipse(x, y, 6 + (i % 3) * 2, 3, 0, 0, TAU); gg.fill(); }
  gg.fillStyle = '#e5ac4b'; gg.fillRect(0, 0, W, 26);
  gg.fillStyle = '#cf9337';
  gg.beginPath(); gg.moveTo(0, 26);
  for (let x = 0; x < W; x += 32) gg.quadraticCurveTo(x + 16, 37, x + 32, 26);
  gg.lineTo(W, 0); gg.lineTo(0, 0); gg.closePath(); gg.fill();
  gg.fillStyle = '#f4c45f'; gg.fillRect(0, 0, W, 8);
  T.ground = gr;
}

// ---- Stage 3: 부엌 카운터 ----
function buildKitchen(T) {
  const W = VW, H = VH;
  const far = mk(W, H), f = far.getContext('2d');
  f.fillStyle = '#fff3d6'; f.fillRect(0, 0, W, H);
  f.strokeStyle = '#f3ddb0'; f.lineWidth = 3;
  for (let y = 0; y <= 520; y += 86) { f.beginPath(); f.moveTo(0, y); f.lineTo(W, y); f.stroke(); }
  for (let row = 0; row < 7; row++) {
    const off = (row % 2) * 64;
    for (let x = -128 + off; x <= W; x += 128) { f.beginPath(); f.moveTo(x, row * 86); f.lineTo(x, row * 86 + 86); f.stroke(); }
  }
  // 창문
  f.save(); f.translate(210, 150);
  f.fillStyle = '#8b5e3c'; rrect(f, -118, -96, 246, 206, 16); f.fill();
  f.fillStyle = '#a9e4ff'; rrect(f, -104, -82, 218, 178, 8); f.fill();
  f.fillStyle = '#ffe873'; f.beginPath(); f.arc(50, -36, 30, 0, TAU); f.fill();
  f.fillStyle = '#ffffff'; f.beginPath(); f.arc(-40, -10, 22, 0, TAU); f.arc(-16, -14, 28, 0, TAU); f.arc(8, -4, 20, 0, TAU); f.fill();
  f.fillStyle = '#9fd77a'; f.beginPath(); f.moveTo(-104, 80); f.quadraticCurveTo(-20, 30, 60, 76); f.quadraticCurveTo(90, 60, 114, 80); f.lineTo(114, 96); f.lineTo(-104, 96); f.closePath(); f.fill();
  f.fillStyle = '#8b5e3c'; f.fillRect(-6, -82, 12, 178); f.fillRect(-104, -2, 218, 10);
  f.fillStyle = '#ff9fb0';
  f.beginPath(); f.moveTo(-118, -96); f.quadraticCurveTo(-70, -40, -118, 20); f.quadraticCurveTo(-86, -40, -118, -96); f.fill();
  f.fillStyle = '#ffb8c4'; rrect(f, -142, -110, 272, 22, 8); f.fill();
  f.restore();
  // 선반 + 단지
  f.fillStyle = '#d9a066'; rrect(f, 760, 236, 380, 18, 6); f.fill();
  f.fillStyle = '#b97a45'; f.fillRect(760, 250, 380, 8);
  const jars = [[790, '#ffd1d1', 44, 70], [846, '#c8f0c0', 40, 56], [900, '#ffe9a0', 46, 84], [960, '#c5dcff', 40, 62], [1016, '#ffd6e8', 44, 76], [1076, '#fff2b3', 38, 52]];
  for (const [jx, jc, jw, jh] of jars) {
    f.fillStyle = jc; rrect(f, jx, 236 - jh, jw, jh, 10); f.fill();
    f.fillStyle = 'rgba(255,255,255,0.55)'; rrect(f, jx + 6, 236 - jh + 8, 8, jh - 20, 4); f.fill();
    f.fillStyle = '#a5714a'; rrect(f, jx - 3, 236 - jh - 10, jw + 6, 14, 5); f.fill();
  }
  // 벽시계
  f.save(); f.translate(610, 130);
  f.fillStyle = '#ff8a8a'; f.beginPath(); f.arc(0, 0, 44, 0, TAU); f.fill();
  f.fillStyle = '#fffaf0'; f.beginPath(); f.arc(0, 0, 34, 0, TAU); f.fill();
  f.strokeStyle = '#4a3326'; f.lineWidth = 5; f.lineCap = 'round';
  f.beginPath(); f.moveTo(0, 0); f.lineTo(0, -22); f.stroke();
  f.beginPath(); f.moveTo(0, 0); f.lineTo(16, 6); f.stroke();
  f.fillStyle = '#4a3326'; f.beginPath(); f.arc(0, 0, 4, 0, TAU); f.fill();
  f.restore();
  // 걸린 프라이팬들
  function hangPan(x, len, r, col) {
    f.fillStyle = '#7a5a40'; rrect(f, x - 6, 60, 12, len + 4, 5); f.fill();
    f.fillStyle = col; f.beginPath(); f.arc(x, 60 + len + r, r, 0, TAU); f.fill();
    f.fillStyle = 'rgba(255,255,255,0.25)'; f.beginPath(); f.arc(x - r * 0.3, 60 + len + r - r * 0.3, r * 0.35, 0, TAU); f.fill();
  }
  hangPan(420, 60, 40, '#5a5f68'); hangPan(470, 110, 30, '#ffcf4a'); hangPan(1210, 46, 36, '#e2574c');
  f.fillStyle = '#bfe6ff'; rrect(f, 660, 60, 60, 96, 8); f.fill();
  f.strokeStyle = '#9fd0ef'; f.lineWidth = 3;
  for (let i = 0; i < 3; i++) { f.beginPath(); f.moveTo(666 + i * 18, 70); f.lineTo(666 + i * 18, 146); f.stroke(); }
  T.far = far;

  const mid = mk(W, H), m = mid.getContext('2d');
  function potSm(x) {
    m.fillStyle = '#8d99a8'; rrect(m, x - 46, 512, 92, 74, 12); m.fill();
    m.fillStyle = '#a8b3c0'; rrect(m, x - 52, 506, 104, 14, 7); m.fill();
    m.fillStyle = '#ffd54a'; m.beginPath(); m.arc(x, 498, 10, 0, TAU); m.fill();
    m.fillStyle = '#6c7887'; rrect(m, x - 64, 530, 16, 10, 5); m.fill(); rrect(m, x + 48, 530, 16, 10, 5); m.fill();
  }
  function toaster(x) {
    m.fillStyle = '#ffb3c1'; rrect(m, x - 52, 520, 104, 66, 16); m.fill();
    m.fillStyle = '#e88ea0'; rrect(m, x - 34, 512, 52, 14, 6); m.fill();
    m.fillStyle = '#ffe9a0'; rrect(m, x - 30, 526, 20, 10, 4); m.fill();
    m.fillStyle = '#fff1f4'; rrect(m, x + 14, 548, 26, 10, 5); m.fill();
  }
  function bowl(x) {
    m.fillStyle = '#c9e6ff'; m.beginPath(); m.arc(x, 562, 48, 0, Math.PI); m.fill();
    m.fillStyle = '#ff7a7a'; m.beginPath(); m.arc(x - 20, 556, 17, 0, TAU); m.fill();
    m.fillStyle = '#ffc94d'; m.beginPath(); m.arc(x + 6, 552, 18, 0, TAU); m.fill();
    m.fillStyle = '#a8e06a'; m.beginPath(); m.arc(x + 28, 558, 15, 0, TAU); m.fill();
  }
  potSm(330); toaster(720); bowl(1090);
  T.mid = mid;

  const gr = mk(W, 140), gg = gr.getContext('2d');
  gg.fillStyle = '#c98a55'; gg.fillRect(0, 0, W, 140);
  gg.fillStyle = '#e3b076'; gg.fillRect(0, 0, W, 34);
  gg.fillStyle = '#f0c288'; gg.fillRect(0, 0, W, 10);
  gg.strokeStyle = '#b5793f'; gg.lineWidth = 3;
  for (let y = 44; y < 140; y += 26) { gg.beginPath(); gg.moveTo(0, y); gg.lineTo(W, y); gg.stroke(); }
  for (let i = 0; i < 20; i++) { const x = (i * 211 + 40) % W; gg.beginPath(); gg.moveTo(x, 44); gg.lineTo(x, 140); gg.stroke(); }
  gg.fillStyle = '#a86b38'; gg.fillRect(0, 34, W, 6);
  T.ground = gr;
}

// 종이 질감 노이즈 (한 번만 만들어 타일)
let paperPattern = null;
function getPaperPattern(c) {
  if (paperPattern) return paperPattern;
  const cv = mk(160, 160), g = cv.getContext('2d');
  const im = g.createImageData(160, 160);
  for (let i = 0; i < im.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 90;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  paperPattern = c.createPattern(cv, 'repeat');
  return paperPattern;
}
// =========================================================================
//  part 3: 이펙트 · 스폰 · 게임 진행 함수 · 입력
// =========================================================================

// ---------------------------------------------------------------- 파티클/이펙트 헬퍼
function pfDot(x, y, vx, vy, life, size, col, g, drag) {
  const p = alloc(particles); if (!p) return null;
  p.kind = 'dot'; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = p.max = life; p.size = size; p.col = col;
  p.g = g || 0; p.drag = drag == null ? 1.2 : drag; p.rot = 0; p.vr = 0; p.grow = 0; p.a = 1;
  return p;
}
function pfRing(x, y, r0, r1, life, col, lw) {
  const p = alloc(particles); if (!p) return null;
  p.kind = 'ring'; p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.life = p.max = life; p.size = r0; p.grow = (r1 - r0) / life;
  p.col = col; p.rot = 0; p.vr = 0; p.a = 1; p.textSize = lw || 6; p.g = 0; p.drag = 1;
  return p;
}
function pfStar(x, y, vx, vy, life, size, col) {
  const p = alloc(particles); if (!p) return null;
  p.kind = 'star'; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = p.max = life; p.size = size; p.col = col;
  p.g = 420; p.drag = 1.4; p.rot = rand(0, TAU); p.vr = rand(-8, 8); p.grow = 0; p.a = 1;
  return p;
}
function pfShell(x, y, vx, vy, life, size, col) {
  const p = alloc(particles); if (!p) return null;
  p.kind = 'shell'; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = p.max = life; p.size = size; p.col = col;
  p.g = 900; p.drag = 0.6; p.rot = rand(0, TAU); p.vr = rand(-10, 10); p.grow = 0; p.a = 1;
  return p;
}
function pfYolk(x, y, vx, vy, life, size) {
  const p = alloc(particles); if (!p) return null;
  p.kind = 'yolk'; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = p.max = life; p.size = size; p.col = '#ffc21f';
  p.g = 1200; p.drag = 0.5; p.rot = 0; p.vr = 0; p.grow = 0; p.a = 1;
  return p;
}
function pfText(text, x, y, col, size, stroke) {
  const t = alloc(floatTexts); if (!t) return null;
  t.text = text; t.x = x; t.y = y; t.vy = -78; t.life = t.max = 0.95; t.size = size || 26; t.col = col || '#fff'; t.stroke = stroke || '#3a2412';
  return t;
}

// 알 명중 스플랫 (노른자 톡 + 껍질 조각 + 별)
function fxEggSplat(x, y, n, big) {
  const cnt = n || 6;
  for (let i = 0; i < cnt; i++) {
    const a = rand(0, TAU), s = rand(120, 420) * (big ? 1.3 : 1);
    pfYolk(x, y, Math.cos(a) * s, Math.sin(a) * s - 80, rand(0.35, 0.6), rand(4, 8) * (big ? 1.4 : 1));
  }
  for (let i = 0; i < cnt + 2; i++) {
    const a = rand(-Math.PI, 0) + rand(-0.3, 0.3), s = rand(160, 480);
    pfShell(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.3, 0.55), rand(5, 9) * (big ? 1.4 : 1), '#fffdf5');
  }
  pfStar(x, y, 0, -40, 0.22, (big ? 26 : 16), '#fff2a0');
  pfRing(x, y, 6, big ? 66 : 40, 0.22, '#fff3b0', 5);
}
function fxDust(x, y, n, dir) {
  for (let i = 0; i < (n || 5); i++) {
    pfDot(x + rand(-12, 12), y - rand(0, 8), (dir || 0) * rand(20, 120) + rand(-70, 70), -rand(20, 110), rand(0.25, 0.5), rand(5, 11), 'rgba(255,255,255,0.85)', -60, 2.2);
  }
}
function fxFirework(x, y) {
  const cols = ['#ff6b9a', '#ffd84d', '#7fe0ff', '#a6ff8a', '#c79bff', '#ff9d5c'];
  const c1 = cols[randi(0, cols.length - 1)], c2 = cols[randi(0, cols.length - 1)];
  pfRing(x, y, 8, rand(90, 140), 0.5, c1, 5);
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * TAU + rand(-0.1, 0.1), s = rand(150, 380);
    pfDot(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.6, 1.1), rand(4, 8), i % 2 ? c1 : c2, 240, 1.9);
  }
  Sound.firework();
}

function setBanner(text, dur, col, sub) {
  S.banner = { text, sub: sub || '', t: 0, dur: dur || 1.8, col: col || '#fff3a8' };
}

// ---------------------------------------------------------------- 적 스폰
function spawnEnemy(type, x, y) {
  const def = ENEMY_DEF[type];
  if (!def) return null;
  const e = alloc(enemies);
  if (!e) return null;
  e.type = type; e.vw = def.vw; e.vh = def.vh; e.hw = def.vw * 0.5; e.hh = def.vh * 0.5;
  e.hp = def.hp; e.maxHp = def.hp; e.score = def.score;
  e.boss = !!def.boss; e.name = def.name || '';
  if (!e.boss && S.stageIdx > 0) { e.hp += S.stageIdx; e.maxHp = e.hp; }
  e.x = x; e.y = (y != null ? y : GROUND_Y - e.hh);
  e.vx = 0; e.vy = 0; e.t = rand(0, 3); e.phase = rand(0, TAU); e.flash = 0; e.hurtT = 0;
  e.facing = -1; e.onGround = (y == null); e.hops = 0; e.hue = randi(0, 5); e.dying = 0; e.enter = 0;
  e.hopCd = rand(0.35, 0.75); e.shootCd = rand(1.3, 2.1); e.ringCd = rand(2.5, 4.0); e.summonCd = rand(4.5, 7.5);
  e.baseY = e.y;
  if (type === 'bee') { e.baseY = (y != null ? y : GROUND_Y - 112 - rand(0, 40)); e.y = e.baseY; e.onGround = false; }
  if (e.boss) { e.hw = def.vw * 0.46; e.hh = def.vh * 0.46; }
  return e;
}

function spawnBoss(type) {
  const def = ENEMY_DEF[type];
  const x = Math.min(S.stage.length - 110, S.camX + VW + 200);
  const e = spawnEnemy(type, x, GROUND_Y - def.vh * 0.46);
  if (!e) return;
  S.boss = e; S.bossSpawned = true;
  if (type === 'goldPan' || type === 'panKing') { e.onGround = false; e.baseY = GROUND_Y - def.vh * 0.46 - 34; e.y = e.baseY; }
  Sound.boss();
  S.shake = Math.max(S.shake, 12);
  setBanner('보스 등장! ' + def.name, 2.2, '#ff8a8a', '⚠');
}

// ---------------------------------------------------------------- 아이템 스폰
function spawnItem(kind, x, y, floating) {
  const it = alloc(items);
  if (!it) return null;
  it.kind = kind; it.x = x; it.y = y; it.baseY = y; it.vy = floating ? 0 : -380;
  it.t = rand(0, 3); it.floating = !!floating; it.landed = !!floating; it.life = 0; it.alpha = 1;
  return it;
}

function spawnFriedEggItem() {
  // 첫 등장: Stage 1 시작 9초(8~12초 안). 플레이어 앞쪽, 점프로 닿는 높이에 반짝이며 떠 있음.
  const minX = S.camX + 360, maxX = S.camX + VW - 150;
  const x = clamp(P.x + 470, minX, maxX);
  spawnItem('friedEgg', x, GROUND_Y - rand(150, 200), true);
  S.eggActive = true;
  pfRing(x, GROUND_Y - 150, 10, 90, 0.5, '#ffe066', 6);
}

function spawnPowerItem() {
  const kinds = ['goldEgg', 'friedBig'];
  const kind = kinds[S.powerAlt % 2]; S.powerAlt++;
  const minX = S.camX + 360, maxX = S.camX + VW - 150;
  const x = clamp(P.x + rand(360, 560), minX, maxX);
  spawnItem(kind, x, GROUND_Y - rand(150, 200), true);
}

// ---------------------------------------------------------------- 게임 진행
function clearField() {
  for (const e of enemies) e.alive = false;
  for (const b of pBullets) b.alive = false;
  for (const b of eBullets) b.alive = false;
  for (const it of items) it.alive = false;
  for (const p of particles) p.alive = false;
  for (const t of floatTexts) t.alive = false;
  S.boss = null; S.bossSpawned = false; S.spawnCursor = 0;
  S.banner = null; S.shake = 0; S.flash = 0; S.hitstop = 0;
  S.bossDeadT = 0; S.eggActive = false;
}

function resetPlayer(full) {
  P.x = 200; P.y = GROUND_Y; P.vx = 0; P.vy = 0; P.onGround = true; P.facing = 1;
  P.inv = 0.8; P.fireCd = 0; P.recoil = 0; P.jumpBuf = 0; P.coyote = 0;
  P.swingT = 0; P.swingHit = false; P.slamT = 0; P.slamHit = false; P.slamCd = 0;
  P.power = 'normal'; P.powerT = 0;
  P.muscleT = 0; P.stepT = 0; P.dead = false; P.deadT = 0;
  Sound.bgmSetRate(1);              // 변신 중 상태로 리셋돼도 BGM 속도는 원래대로
  if (full) { P.hp = P.maxHp; P.gauge = 0; }
}

// ---------------------------------------------------------------- BGM 상태 동기화
// 게임 중(playing·stageclear·clear)에만 재생. 일시정지·게임오버·타이틀·탭 숨김·음소거는 정지.
function bgmShouldPlay() {
  return !S.muted && !document.hidden &&
    (S.state === 'playing' || S.state === 'stageclear' || S.state === 'clear');
}
function bgmSync(restart) {
  if (!bgmShouldPlay()) { Sound.bgmPause(); return; }
  if (restart) Sound.bgmRestart(); else Sound.bgmPlay();
}

function updateBest() {
  if (S.score > S.best) {
    S.best = S.score;
    Store.set(SAVE_KEY, { best: S.best, muted: S.muted });
  }
}

function startGame() {
  Sound.unlock();
  S.score = 0; S.combo = 0; S.comboT = 0; S.maxCombo = 0; S.t = 0;
  P.hp = P.maxHp; P.gauge = 0;
  beginStage(0);
  bgmSync(true);                    // '게임 시작!' 클릭(사용자 제스처)에서 BGM 처음부터 재생
}
function restartGame() { startGame(); }

function beginStage(i) {
  S.stageIdx = i; S.stage = STAGE_DEFS[i];
  S.stageT = 0; S.camX = 0; S.combo = 0; S.comboT = 0;
  clearField();
  resetPlayer(i === 0);
  if (i > 0) P.hp = Math.min(P.maxHp, P.hp + 1);   // 스테이지 시작 시 하트 +1
  S.eggNext = (i === 0) ? 9 : 7;
  S.eggActive = false;
  S.powerNext = 13;
  S.powerAlt = 0;
  S.state = 'playing';
  S.clearT = 0;
  clearHeldInput();
  buildTheme(STAGE_DEFS[i].theme);
  setBanner(STAGE_DEFS[i].title + ' · ' + STAGE_DEFS[i].name, 2.2, '#fff2a8', 'START!');
  jumpPress = false; onionPress = false;
}

function togglePause() {
  if (S.state === 'playing') { S.state = 'paused'; Sound.pause(); clearHeldInput(); }
  else if (S.state === 'paused') { S.state = 'playing'; Sound.pause(); }
  bgmSync(false);
}

function clearHeldInput() {
  keys.left = keys.right = keys.shoot = false;
  pointerControls.clear();
  syncTouch();
  jumpPress = false; onionPress = false;
}

function gameOver() {
  if (S.state !== 'playing') return;
  S.state = 'gameover'; S.overT = 0; P.dead = true;
  clearHeldInput();
  updateBest();
  Sound.gameover();
  bgmSync(false);                   // 게임오버: BGM 정지(게임오버 멜로디만)
}

function stageCleared() {
  if (S.state !== 'playing') return;
  S.state = 'stageclear'; S.clearT = 0; S.fwT = 0;
  clearHeldInput();
  updateBest();
  Sound.stageClear();
  bgmSync(false);                   // 스테이지 클리어: BGM은 이어서 재생
  for (let i = 0; i < 3; i++) fxFirework(rand(200, VW - 200), rand(120, 340));
}

function afterStageClear() {
  if (S.stageIdx < MAX_STAGE - 1) {
    beginStage(S.stageIdx + 1);
  } else {
    S.state = 'clear'; S.clearT = 0; S.fwT = 0;
    updateBest();
    Sound.allClear();
  }
  bgmSync(false);
}

function toTitle() {
  S.state = 'title';
  clearHeldInput();
  clearField();
  resetPlayer(true);
  S.score = 0; S.combo = 0;
  buildTheme('farm');
  bgmSync(false);                   // 타이틀: BGM 정지
}

// ---------------------------------------------------------------- 입력: 키보드
function onKeyDown(e) {
  const k = e.code;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].indexOf(k) >= 0) e.preventDefault();
  Sound.unlock();
  if (k === 'ArrowLeft' || k === 'KeyA') keys.left = true;
  if (k === 'ArrowRight' || k === 'KeyD') keys.right = true;
  if (k === 'ArrowUp' || k === 'KeyW') { if (!e.repeat) jumpPress = true; }
  if (k === 'Space') {
    if (e.repeat) { /* 꾹 누르면 연사: shoot 는 계속 true */ }
    keys.shoot = true;
    if (S.state === 'title') { startGame(); }
    else if (S.state === 'gameover' || S.state === 'clear') { restartGame(); }
  }
  if (k === 'KeyX' || k === 'KeyE') { if (!e.repeat) onionPress = true; }
  if (k === 'KeyP' || k === 'Escape') { if (!e.repeat) togglePause(); }
  if (k === 'Enter') {
    if (e.repeat) return;
    if (S.state === 'title') startGame();
    else if (S.state === 'paused') togglePause();
    else if (S.state === 'gameover' || S.state === 'clear') restartGame();
  }
  if (k === 'KeyM') { toggleMute(); }
}
function onKeyUp(e) {
  const k = e.code;
  if (k === 'ArrowLeft' || k === 'KeyA') keys.left = false;
  if (k === 'ArrowRight' || k === 'KeyD') keys.right = false;
  if (k === 'Space') keys.shoot = false;
}

function toggleMute() {
  S.muted = !S.muted;
  Sound.setMuted(S.muted);
  Store.set(SAVE_KEY, { best: S.best, muted: S.muted });
  bgmSync(false);                   // 음소거: 즉시 정지 / 해제: 게임 중이면 재생
}

// ---------------------------------------------------------------- 입력: 포인터(마우스·터치)
const pointerControls = new Map();   // pointerId -> control id

// 터치 버튼 배치(논리 좌표)
const TOUCH_BTNS = {
  left:  { x: 92,  y: 626, r: 56, label: '◀' },
  right: { x: 222, y: 626, r: 56, label: '▶' },
  fire:  { x: 1146, y: 628, r: 66, label: '알!' },
  jump:  { x: 1022, y: 560, r: 50, label: '점프' },
  onion: { x: 1222, y: 512, r: 52, label: '대파!' }
};

function pointerHitControl(lx, ly) {
  for (const id in TOUCH_BTNS) {
    const b = TOUCH_BTNS[id];
    const dx = lx - b.x, dy = ly - b.y;
    if (dx * dx + dy * dy <= (b.r + 6) * (b.r + 6)) return id;
  }
  return null;
}

function applyControl(id, down) {
  if (down) {
    if (id === 'jump') jumpPress = true;
    if (id === 'onion') onionPress = true;
  }
  syncTouch();
}

// pointerControls(pointerId → control)에서 버튼 눌림 상태를 다시 계산한다.
// 같은 버튼을 두 손가락으로 누르고 하나만 떼도 계속 눌린 상태가 유지된다.
function syncTouch() {
  touch.left = touch.right = touch.fire = touch.jump = touch.onion = false;
  pointerControls.forEach((c) => { if (c in touch) touch[c] = true; });
}

function uiButtonAt(lx, ly) {
  for (let i = S.buttons.length - 1; i >= 0; i--) {
    const b = S.buttons[i];
    if (b.r != null) {
      const dx = lx - b.x, dy = ly - b.y;
      if (dx * dx + dy * dy <= (b.r + 4) * (b.r + 4)) return b;
    } else if (lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) return b;
  }
  return null;
}

function doUiAction(id) {
  if (id === 'mute') toggleMute();
  else if (id === 'skin') toggleSkin();
  else if (id === 'pause') togglePause();
  else if (id === 'start' || id === 'restart') { startGame(); }
  else if (id === 'resume') { togglePause(); }
  else if (id === 'title') { toTitle(); }
}
// =========================================================================
//  part 4: 업데이트 로직 (플레이어 · 무기 · 적 · 아이템 · 충돌 · 상태 전환)
// =========================================================================

// ---------------------------------------------------------------- 메인 업데이트
function update(dt) {
  S.time += dt;
  if (S.state === 'paused' || S.state === 'loading') return;
  if (S.state === 'title') { S.titleCam += dt * 26; return; }
  if (S.state === 'gameover') { S.overT += dt; updateParticles(dt); updateFloatTexts(dt); S.shake = Math.max(0, S.shake - dt * 40); return; }
  if (S.state === 'clear') {
    S.clearT += dt; updateFireworks(dt); updateParticles(dt); updateFloatTexts(dt);
    return;
  }
  if (S.state === 'stageclear') {
    S.clearT += dt; updateFireworks(dt); updateParticles(dt); updateFloatTexts(dt);
    if (S.clearT > 3.0) afterStageClear();
    return;
  }
  if (S.state !== 'playing') return;

  // 히트스톱(변신·보스 격파 순간 짧은 정지)
  if (S.hitstop > 0) {
    S.hitstop -= dt;
    updateParticles(dt * 0.25);
    return;
  }
  updatePlaying(dt);
}

function updatePlaying(dt) {
  S.t += dt; S.stageT += dt;
  if (S.banner) { S.banner.t += dt; if (S.banner.t > S.banner.dur) S.banner = null; }
  S.shake = Math.max(0, S.shake - dt * 46);
  S.flash = Math.max(0, S.flash - dt * 2.8);
  if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }

  updatePlayer(dt);
  updateSpawning(dt);
  updateBullets(dt);
  updateEnemies(dt);
  updateItems(dt);
  collideAll();
  updateParticles(dt);
  updateFloatTexts(dt);

  // 카메라 (플레이어 추적, 스테이지 범위 고정)
  const stage = S.stage;
  const targetCam = clamp(P.x - 400, 0, stage.length - VW);
  S.camX += (targetCam - S.camX) * Math.min(1, dt * 8);
  S.camX = clamp(S.camX, 0, stage.length - VW);

  if (S.bossDeadT > 0) {
    S.bossDeadT -= dt;
    if (S.bossDeadT <= 0) { stageCleared(); return; }
  }
  jumpPress = false; onionPress = false;
}

// ---------------------------------------------------------------- 플레이어
const GUN_GRIP_LOCAL = { x: 34, y: -46 };

function muzzlePos() {
  const rot = -P.recoil * 0.12;
  const gx = GUN_GRIP_LOCAL.x - P.recoil * 10;
  const gy = GUN_GRIP_LOCAL.y - P.recoil * 2;
  const gd = SKIN_DEFS[S.skin].gun;
  const gW = GUN_GH * imgAspect(IMG.gun, 324 / 300);
  const len = (gd.muzzleX - gd.gripX) * gW;           // 그립→총구 거리(현재 스킨 스프라이트 비율)
  const mx = gx + Math.cos(rot) * len;
  const my = gy + Math.sin(rot) * len;
  return { x: P.x + P.facing * mx, y: P.y + my };
}

function updatePlayer(dt) {
  const inL = keys.left || touch.left, inR = keys.right || touch.right;
  const wantShoot = keys.shoot || touch.fire;
  const moving = (inR && !inL) ? 1 : (inL && !inR) ? -1 : 0;
  const muscle = P.muscleT > 0;
  const speed = muscle ? 345 : 330;

  if (moving !== 0) P.facing = moving;

  // 수평 이동(부드러운 가속)
  const targetVx = moving * speed;
  P.vx += (targetVx - P.vx) * Math.min(1, dt * (P.onGround ? 16 : 9));
  if (moving === 0 && Math.abs(P.vx) < 5) P.vx = 0;

  // 점프 버퍼 + 코요테 타임
  P.jumpBuf = Math.max(0, P.jumpBuf - dt);
  if (jumpPress) { P.jumpBuf = 0.13; jumpPress = false; }
  if (P.onGround) P.coyote = 0.09; else P.coyote = Math.max(0, P.coyote - dt);
  if (P.jumpBuf > 0 && P.coyote > 0) {
    P.vy = -790; P.onGround = false; P.jumpBuf = 0; P.coyote = 0;
    Sound.jump();
    fxDust(P.x, P.y, 5);
    if (muscle) { S.shake = Math.max(S.shake, 7); fxDust(P.x, P.y, 8); }
  }

  // 중력 + 이동
  P.vy += GRAVITY * dt;
  if (P.vy > 1900) P.vy = 1900;
  P.x += P.vx * dt;
  P.y += P.vy * dt;
  P.x = clamp(P.x, 40, S.stage.length - 40);

  if (P.y >= GROUND_Y) {
    if (!P.onGround) {
      fxDust(P.x, GROUND_Y, 6);
      if (muscle) { S.shake = Math.max(S.shake, 9); fxDust(P.x, GROUND_Y, 10); }
    }
    P.y = GROUND_Y; P.vy = 0; P.onGround = true;
  } else P.onGround = false;

  // 근육 닭 변신 타이머
  if (muscle) {
    P.muscleT -= dt;
    if (P.onGround && Math.abs(P.vx) > 60) {
      P.stepT -= dt;
      if (P.stepT <= 0) {
        P.stepT = 0.28;
        S.shake = Math.max(S.shake, 4.5);
        fxDust(P.x - P.facing * 24, GROUND_Y, 4, -P.facing);
        Sound.tone({ freq: 74, to: 44, dur: 0.09, type: 'sine', vol: 0.2 });
      }
    }
    if (P.muscleT <= 0) endMuscle();
  }
  if (P.powerT > 0) { P.powerT -= dt; if (P.powerT <= 0) P.power = 'normal'; }
  if (P.inv > 0) P.inv -= dt;
  if (P.gauge < P.gaugeMax) P.gauge = Math.min(P.gaugeMax, P.gauge + dt * 5.5);
  if (P.recoil > 0) P.recoil = Math.max(0, P.recoil - dt * 9);
  if (P.fireCd > 0) P.fireCd -= dt;
  if (P.slamCd > 0) P.slamCd -= dt;
  if (P.muscleHitCd > 0) P.muscleHitCd -= dt;

  // 알 발사 (꾹 누르면 연사)
  if (wantShoot && P.fireCd <= 0) fireWeapon();

  // 대파 / 1000톤 케틀벨
  if (onionPress) {
    onionPress = false;
    if (muscle) {
      if (P.slamCd <= 0 && P.slamT <= 0) startSlam();
    } else if (P.gauge >= P.gaugeMax && P.swingT <= 0) {
      startSwing();
    } else {
      Sound.denied();
    }
  }
  if (P.swingT > 0) {
    P.swingT -= dt;
    if (!P.swingHit && P.swingT <= P.swingDur - 0.05) { P.swingHit = true; applySwingHit(); }
    if (P.swingT <= 0) { P.swingT = 0; P.swingHit = false; }
  }
  if (P.slamT > 0) {
    P.slamT -= dt;
    const elapsed = P.slamDur - P.slamT;
    if (!P.slamHit && elapsed >= 0.30) { P.slamHit = true; applySlamHit(); }
    if (P.slamT <= 0) { P.slamT = 0; P.slamHit = false; }
  }
}

// ---------------------------------------------------------------- 무기
const PB_DEF = {
  egg:     { r: 12, dmg: 1, pierce: 0, spd: 1000 },
  gold:    { r: 15, dmg: 2, pierce: 1, spd: 1040 },
  fried:   { r: 32, dmg: 4, pierce: 99, spd: 780 },
  bigGold: { r: 24, dmg: 3, pierce: 2, spd: 1080 }
};

function spawnPB(x, y, ang, kind) {
  const d = PB_DEF[kind];
  const b = alloc(pBullets);
  if (!b) return null;
  b.kind = kind; b.x = x; b.y = y;
  b.vx = P.facing * Math.cos(ang) * d.spd;
  b.vy = Math.sin(ang) * d.spd;
  b.r = d.r; b.dmg = d.dmg; b.pierce = d.pierce;
  b.life = 2.2; b.rot = Math.atan2(b.vy, b.vx); b.spin = 0; b.hitT = 0; b.lastHit = null;
  b.hits.length = 0;                 // 이 총알이 이미 맞힌 적 목록(관통 시 같은 적 재타격 방지)
  return b;
}

function fireWeapon() {
  if (P.muscleT > 0) {
    // 💪 변신 중: 대형 황금알 3연발(관통)
    const mx = P.x + P.facing * 63, my = P.y - 183;
    spawnPB(mx, my, -0.24, 'bigGold');
    spawnPB(mx, my, 0, 'bigGold');
    spawnPB(mx, my, 0.24, 'bigGold');
    P.fireCd = 0.125; P.recoil = 1;
    Sound.shootBig();
    pfStar(P.x + P.facing * 105, my, rand(-40, 40), rand(-60, -10), 0.18, 26, '#ffe066');
    return;
  }
  // 총구는 시각용, 알은 몸 앞쪽에서 출발( 붙어 있는 적도 맞도록 )
  const m = muzzlePos();
  const sx = P.x + P.facing * 54;
  P.recoil = 1;
  if (P.power === 'gold') {
    spawnPB(sx, m.y, -0.17, 'gold');
    spawnPB(sx, m.y, 0, 'gold');
    spawnPB(sx, m.y, 0.17, 'gold');
    P.fireCd = 0.145; Sound.shoot();
  } else if (P.power === 'fried') {
    spawnPB(sx, m.y, 0, 'fried');
    P.fireCd = 0.20; Sound.shootBig();
  } else {
    spawnPB(sx, m.y, rand(-0.025, 0.025), 'egg');
    P.fireCd = 0.125; Sound.shoot();
  }
}

// 대파 스페셜(근접 · 적 탄 반사)
function startSwing() {
  P.gauge = 0; P.swingT = P.swingDur; P.swingHit = false;
  P.inv = Math.max(P.inv, 0.75);
  Sound.onion();
  S.shake = Math.max(S.shake, 6);
  pfRing(P.x + P.facing * 110, P.y - 76, 30, 240, 0.3, '#b8ff9a', 9);
}

function applySwingHit() {
  const cx = P.x + P.facing * 120, cy = P.y - 76, R = 205;
  let hits = 0;
  for (const e of enemies) {
    if (!e.alive) continue;
    if ((e.x - P.x) * P.facing < -40) continue;          // 앞쪽만
    const dx = e.x - cx, dy = e.y - cy;
    const rr = R + e.hw * 0.6;
    if (dx * dx + dy * dy <= rr * rr) {
      damageEnemy(e, e.boss ? 11 : 8, P.x, 'onion');
      if (e.alive && !e.boss) { e.vx = P.facing * 300; if (!e.onGround) e.vy -= 200; }
      hits++;
    }
  }
  // 적 탄 → 황금알로 반사!
  let reflected = 0;
  for (const b of eBullets) {
    if (!b.alive) continue;
    const dx = b.x - cx, dy = b.y - cy;
    if (dx * dx + dy * dy <= R * R && (b.x - P.x) * P.facing > -50) {
      b.alive = false;
      const nb = alloc(pBullets);
      if (nb) {
        nb.kind = 'gold'; nb.x = b.x; nb.y = b.y; nb.vx = P.facing * 960; nb.vy = clamp(b.vy, -200, 200) + rand(-40, 40);
        nb.r = 14; nb.dmg = 2; nb.pierce = 1; nb.life = 1.6; nb.rot = 0; nb.spin = 0; nb.hitT = 0; nb.lastHit = null; nb.hits.length = 0;
      }
      pfStar(b.x, b.y, P.facing * 140, rand(-120, 40), 0.25, 12, '#ffe066');
      reflected++;
    }
  }
  if (hits + reflected > 0) S.shake = Math.max(S.shake, 9);
}

// 💪 1000톤 케틀벨 내려찍기
function startSlam() {
  P.slamT = P.slamDur; P.slamHit = false; P.slamCd = 1.15;
  P.inv = Math.max(P.inv, 0.35);
  Sound.tone({ freq: 280, to: 880, dur: 0.16, type: 'sawtooth', vol: 0.09 });
}

function applySlamHit() {
  const ix = P.x + P.facing * 150, iy = GROUND_Y - 14;
  S.shake = Math.max(S.shake, 24); S.flash = Math.max(S.flash, 0.32); S.flashCol = '#fff0a8';
  S.hitstop = Math.max(S.hitstop, 0.05);
  Sound.slam();
  pfRing(ix, iy, 30, 430, 0.5, '#ffe066', 13);
  pfRing(ix, iy, 20, 250, 0.36, '#ffffff', 9);
  for (let i = 0; i < 20; i++) pfDot(ix + rand(-40, 40), iy, rand(-540, 540), -rand(120, 580), rand(0.5, 0.9), rand(6, 13), i % 2 ? '#f0d9a8' : '#ffe58a', 1500, 0.8);
  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = (e.x - P.x) * P.facing;
    if (dx > -40 && dx < 830) {
      damageEnemy(e, e.boss ? 24 : 999, P.x, 'slam');
      if (e.alive && !e.boss) e.vx = P.facing * 420;
    }
  }
  for (const b of eBullets) {
    if (!b.alive) continue;
    const dx = (b.x - P.x) * P.facing;
    if (dx > -80 && dx < 1000) { b.alive = false; pfStar(b.x, b.y, rand(-80, 80), rand(-160, -40), 0.25, 12, '#ffe066'); }
  }
}

// 🍳 달걀후라이 → 1000톤 근육 닭 변신!
function startMuscle() {
  P.muscleT = P.muscleMax;
  P.inv = Math.max(P.inv, P.muscleMax + 0.15);
  P.power = 'normal'; P.powerT = 0;
  P.stepT = 0; P.slamT = 0; P.slamHit = false;
  P.swingT = 0; P.swingHit = false;     // 진행 중인 대파 스윙 취소(변신 중 유령 판정 방지)
  S.hitstop = Math.max(S.hitstop, 0.14);
  S.flash = 0.9; S.flashCol = '#ffe066';
  S.shake = Math.max(S.shake, 18);
  setBanner('1000톤 근육 닭 변신!!', 1.9, '#ffe066', '💪🍳💪');
  Sound.transform();
  Sound.bgmSetRate(Sound.BGM_RATE_MUSCLE);   // 변신 중 BGM 살짝 빠르게(1.12배) — 신나는 에너지 연출
  pfRing(P.x, P.y - 135, 34, 400, 0.5, '#ffe066', 16);
  pfRing(P.x, P.y - 135, 22, 250, 0.38, '#ffffff', 12);
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * TAU;
    pfStar(P.x + Math.cos(a) * 85, P.y - 135 + Math.sin(a) * 85, Math.cos(a) * rand(220, 500), Math.sin(a) * rand(220, 500) - 60, rand(0.4, 0.7), rand(9, 16), i % 2 ? '#ffe066' : '#fff6b0');
  }
  // 주변 적은 밀려나며 격파
  for (const e of enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - P.x, e.y - (P.y - 120));
    if (d < 245) {
      if (!e.boss) { e.vx = sign(e.x - P.x) * 420; e.vy = -380; e.onGround = false; damageEnemy(e, 999, P.x, 'muscle'); }
      else damageEnemy(e, 18, P.x, 'muscle');
    }
  }
}

function endMuscle() {
  P.muscleT = 0;
  P.inv = Math.max(P.inv, 0.7);      // 복귀 직후 잠깐 여운 무적
  P.slamT = 0; P.slamHit = false; P.stepT = 0;
  Sound.revert();
  Sound.bgmSetRate(1);                        // BGM 속도 원래대로 복귀
  pfRing(P.x, P.y - 120, 22, 230, 0.4, '#ffffff', 9);
  pfText('꼬꼬!', P.x, P.y - 320, '#ffffff', 32);
}

// ---------------------------------------------------------------- 총알 업데이트
function updateBullets(dt) {
  const cL = S.camX - 140, cR = S.camX + VW + 180;
  for (const b of pBullets) {
    if (!b.alive) continue;
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.kind !== 'fried') b.rot += dt * 9 * (b.vx >= 0 ? 1 : -1);
    if (b.hitT > 0) b.hitT -= dt;
    if (b.life <= 0 || b.x < cL || b.x > cR || b.y < -90 || b.y > VH + 90) b.alive = false;
  }
  for (const b of eBullets) {
    if (!b.alive) continue;
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; b.rot += dt * 2.4;
    if (b.life <= 0 || b.x < cL - 80 || b.x > cR + 80 || b.y < -70 || b.y > VH + 70) b.alive = false;
  }
}

function spawnEB(x, y, ang, spd, kind) {
  const b = alloc(eBullets);
  if (!b) return null;
  b.kind = kind || 'seed'; b.x = x; b.y = y;
  b.vx = Math.cos(ang) * spd; b.vy = Math.sin(ang) * spd;
  b.r = kind === 'pan' ? 12 : 10; b.life = 4.5; b.rot = ang;
  return b;
}

// ---------------------------------------------------------------- 적 업데이트
function updateEnemies(dt) {
  for (const e of enemies) {
    if (!e.alive) continue;
    e.t += dt;
    if (e.flash > 0) e.flash -= dt;
    if (e.squish > 0) e.squish = Math.max(0, e.squish - dt * 5);
    if (e.throwT > 0) e.throwT -= dt;
    if (e.boss) {
      if (e.type === 'kingSlime') updateKingSlime(e, dt);
      else updatePanBoss(e, dt);
    } else if (e.type === 'jelly' || e.type === 'miniJelly') updateJelly(e, dt);
    else if (e.type === 'bee') updateBee(e, dt);
    else if (e.type === 'pan') updatePan(e, dt);
    if (!e.boss && (e.x < S.camX - 460 || e.x > S.camX + VW + 560)) e.alive = false;
  }
}

function updateJelly(e, dt) {
  if (e.onGround) {
    e.vx = 0;
    e.hopCd -= dt;
    if (e.hopCd <= 0) {
      const dir = sign(P.x - e.x) || -1;
      const mini = e.type === 'miniJelly';
      e.vy = -(mini ? 470 : 560);
      e.vx = dir * (mini ? 110 : 122);
      e.onGround = false; e.facing = dir;
      e.hopCd = rand(0.65, 0.95);
    }
  } else {
    e.vy += GRAVITY * dt;
  }
  e.x += e.vx * dt; e.y += e.vy * dt;
  e.x = clamp(e.x, 30, S.stage.length - 30);
  const gy = GROUND_Y - e.hh;
  if (e.y >= gy) {
    if (!e.onGround) { e.squish = 1; fxDust(e.x, GROUND_Y, 3); }
    e.y = gy; e.vy = 0; e.onGround = true;
  }
}

function updateBee(e, dt) {
  const dir = sign(P.x - e.x) || -1;
  e.facing = dir;
  e.x += dir * 178 * dt;
  e.x = clamp(e.x, 20, S.stage.length - 20);
  e.y = e.baseY + Math.sin(e.t * 3.2 + e.phase) * 28 + Math.sin(e.t * 7.3) * 5;
}

function updatePan(e, dt) {
  const dx = P.x - e.x;
  const dir = sign(dx) || -1;
  e.facing = dir;
  e.vx = Math.abs(dx) > 150 ? dir * 54 : 0;
  e.x += e.vx * dt;
  e.x = clamp(e.x, 30, S.stage.length - 30);
  e.y = GROUND_Y - e.hh;
  e.shootCd -= dt;
  if (e.shootCd <= 0 && Math.abs(dx) < 840) {
    e.shootCd = Math.max(1.2, rand(2.1, 2.9) - S.stageIdx * 0.25);
    const ang = Math.atan2((P.y - 62) - (e.y - 14), P.x - e.x);
    spawnEB(e.x + dir * 34, e.y - 18, ang, 300, 'seed');
    if (S.stageIdx >= 2) {
      spawnEB(e.x + dir * 34, e.y - 18, ang - 0.24, 300, 'seed');
      spawnEB(e.x + dir * 34, e.y - 18, ang + 0.24, 300, 'seed');
    }
    e.throwT = 0.25;
    Sound.tone({ freq: 230, to: 120, dur: 0.12, type: 'square', vol: 0.06 });
  }
}

function updateKingSlime(e, dt) {
  if (e.onGround) {
    e.vx = 0; e.hopCd -= dt;
    if (e.hopCd <= 0) {
      const dir = sign(P.x - e.x) || -1;
      e.vx = dir * 168; e.vy = -720; e.onGround = false; e.facing = dir;
      e.hopCd = rand(1.25, 1.7);
      Sound.tone({ freq: 200, to: 420, dur: 0.16, type: 'triangle', vol: 0.1 });
    }
  } else e.vy += GRAVITY * dt;
  e.x += e.vx * dt; e.y += e.vy * dt;
  e.x = clamp(e.x, 90, S.stage.length - 90);
  const gy = GROUND_Y - e.hh;
  if (e.y >= gy) {
    if (!e.onGround) {
      e.onGround = true; e.hops++; e.squish = 1;
      S.shake = Math.max(S.shake, 12);
      fxDust(e.x - 64, GROUND_Y, 8, -1); fxDust(e.x + 64, GROUND_Y, 8, 1);
      pfRing(e.x, GROUND_Y - 10, 40, 230, 0.35, '#ffe6a8', 8);
      Sound.tone({ freq: 110, to: 52, dur: 0.24, type: 'sine', vol: 0.3 });
      if (e.hops % 3 === 0) {
        let minions = 0;
        for (const o of enemies) if (o.alive && !o.boss) minions++;
        if (minions < 5) {
          spawnEnemy('miniJelly', e.x - 100, GROUND_Y - 20);
          spawnEnemy('miniJelly', e.x + 100, GROUND_Y - 20);
        }
      }
    }
    e.y = gy; e.vy = 0; e.onGround = true;
  }
}

function updatePanBoss(e, dt) {
  const king = e.type === 'panKing';
  const desiredX = clamp(P.x + 420, S.camX + 320, S.camX + VW - 210);
  e.x += (desiredX - e.x) * Math.min(1, dt * (king ? 2.4 : 1.7));
  e.baseY = GROUND_Y - e.hh - 34;
  e.y = e.baseY + Math.sin(e.t * 2.1) * 20;
  e.facing = sign(P.x - e.x) || -1;

  e.shootCd -= dt;
  if (e.shootCd <= 0) {
    e.shootCd = king ? 1.45 : 1.75;
    const n = king ? 7 : 5, spread = king ? 0.95 : 0.72;
    const base = Math.atan2((P.y - 72) - e.y, P.x - e.x);
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * (spread / (n - 1));
      spawnEB(e.x + Math.cos(base) * 78, e.y + Math.sin(base) * 78, a, 305, 'pan');
    }
    e.throwT = 0.3;
    Sound.tone({ freq: 260, to: 140, dur: 0.16, type: 'sawtooth', vol: 0.08 });
  }
  if (king) {
    e.ringCd -= dt;
    if (e.ringCd <= 0) {
      e.ringCd = 4.4;
      for (let i = 0; i < 12; i++) spawnEB(e.x, e.y, i / 12 * TAU + e.t, 235, 'pan');
      pfRing(e.x, e.y, 30, 130, 0.3, '#ffd54a', 7);
      Sound.tone({ freq: 330, to: 180, dur: 0.2, type: 'square', vol: 0.07 });
    }
  }
  e.summonCd -= dt;
  if (e.summonCd <= 0) {
    e.summonCd = king ? 8.5 : 9.5;
    let minions = 0;
    for (const o of enemies) if (o.alive && !o.boss) minions++;
    if (minions < 4) {
      if (king) spawnEnemy('pan', S.camX + VW - 70, GROUND_Y - 44);
      else { spawnEnemy('bee', S.camX + VW - 40, GROUND_Y - 136); spawnEnemy('bee', S.camX + VW - 120, GROUND_Y - 116); }
    }
  }
}

function damageEnemy(e, dmg, srcX, kind) {
  if (!e.alive) return;
  e.hp -= dmg; e.flash = 0.14;
  if (e.hp <= 0) { killEnemy(e, kind); return; }
  if (kind !== 'slam' && kind !== 'onion' && kind !== 'muscle') Sound.hit();
}

function killEnemy(e, kind) {
  if (!e.alive) return;
  e.alive = false;
  S.combo++; S.comboT = 2.6; S.maxCombo = Math.max(S.maxCombo, S.combo);
  const mult = 1 + Math.min(S.combo - 1, 20) * 0.1;
  const gain = Math.round(e.score * mult);
  S.score += gain;
  pfText('+' + gain, e.x, e.y - e.hh - 6, e.boss ? '#ffe066' : '#ffffff', e.boss ? 46 : 26);
  if (!e.boss && S.combo >= 2) pfText(S.combo + ' 콤보!', e.x, e.y - e.hh - 44, '#ffb84d', 22);
  Sound.pop();

  if (e.boss) {
    if (S.boss === e) S.boss = null;
    S.hitstop = Math.max(S.hitstop, 0.22);
    S.shake = Math.max(S.shake, 26); S.flash = Math.max(S.flash, 0.9); S.flashCol = '#ffe066';
    for (let i = 0; i < 5; i++) fxEggSplat(e.x + rand(-90, 90), e.y + rand(-60, 60), 10, true);
    for (let i = 0; i < 4; i++) fxFirework(e.x + rand(-180, 180), e.y + rand(-140, 60));
    setBanner('보스 격파!!', 1.8, '#ffe066', '🎉');
    spawnItem('heart', e.x, e.y - 20, false);
    S.bossDeadT = 0.75;
  } else {
    fxEggSplat(e.x, e.y, 6, false);
    const r = Math.random();
    if (r < 0.05 && P.hp < P.maxHp) spawnItem('heart', e.x, e.y, false);
    else if (r < 0.12) spawnItem('onion', e.x, e.y, false);
    else if (r < 0.17) spawnItem('goldEgg', e.x, e.y, false);
  }
}

// ---------------------------------------------------------------- 스폰 스케줄
function updateSpawning(dt) {
  const st = S.stage;
  while (S.spawnCursor < st.spawns.length && S.camX + VW >= st.spawns[S.spawnCursor].x) {
    const sp = st.spawns[S.spawnCursor++];
    const n = sp.n || 1;
    for (let i = 0; i < n; i++) {
      const x = Math.min(st.length - 40, S.camX + VW + 50 + i * 78 + rand(-8, 8));
      if (sp.type === 'bee') spawnEnemy('bee', x, GROUND_Y - 112 - rand(0, 40));
      else spawnEnemy(sp.type, x, GROUND_Y - ENEMY_DEF[sp.type].vh / 2);
    }
  }
  if (!S.bossSpawned && !S.bossDeadT && P.x >= st.bossTrigger) spawnBoss(st.bossType);

  // 🍳 달걀후라이 등장 (첫 1개는 Stage 1 시작 9초)
  if (!S.eggActive && S.stageT >= S.eggNext) {
    spawnFriedEggItem();
    S.eggActive = true;
  }
  // 황금알 / 프라이알 파워업 (이미 떠 있는 게 있으면 잠시 양보)
  if (S.stageT >= S.powerNext) {
    let powerCount = 0;
    for (const it of items) if (it.alive && (it.kind === 'goldEgg' || it.kind === 'friedBig')) powerCount++;
    if (powerCount < 2) { spawnPowerItem(); S.powerNext = S.stageT + rand(16, 22); }
  }
}

// ---------------------------------------------------------------- 아이템
function updateItems(dt) {
  for (const it of items) {
    if (!it.alive) continue;
    it.t += dt; it.life += dt;
    if (it.life > 15) {
      it.alpha -= dt * 3;
      if (it.alpha <= 0) {
        it.alive = false;
        if (it.kind === 'friedEgg') { S.eggActive = false; S.eggNext = S.stageT + rand(6, 9); }
        continue;
      }
    }
    // 자석(가까우면 살짝 끌려옴)
    const dx = P.x - it.x, dy = (P.y - 56) - it.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < 86 * 86) {
      const pull = Math.min(1, dt * 5);
      it.x += dx * pull; if (it.floating) it.baseY += dy * pull; else it.y += dy * pull;
    }
    if (it.floating) {
      it.y = it.baseY + Math.sin(it.t * 3.0) * 10;
    } else if (!it.landed) {
      it.vy += 1500 * dt; it.y += it.vy * dt;
      const gy = GROUND_Y - 32;
      if (it.y >= gy) {
        it.y = gy; it.vy = -it.vy * 0.35;
        if (Math.abs(it.vy) < 90) { it.vy = 0; it.landed = true; it.baseY = gy; }
      }
    } else {
      it.y = it.baseY + Math.sin(it.t * 3.0) * 4;
    }
  }
}

function pickItem(it) {
  if (!it.alive) return;
  it.alive = false;
  const cx = it.x, cy = it.y;
  const muscle = P.muscleT > 0;
  if (it.kind === 'friedEgg') {
    S.eggActive = false;
    S.eggNext = S.stageT + rand(18, 25);
    startMuscle();
    return;
  }
  if (it.kind === 'goldEgg' || it.kind === 'friedBig') {
    if (muscle) {
      P.gauge = Math.min(P.gaugeMax, P.gauge + 40);
      pfText('대파 충전!', P.x, P.y - 300, '#b8ff9a', 28);
      Sound.pick();
    } else if (it.kind === 'goldEgg') {
      P.power = 'gold'; P.powerT = P.powerMax;
      setBanner('3방향 황금알!', 1.3, '#ffd54a');
      Sound.power(); pfText('황금알 ×3!', P.x, P.y - 170, '#ffe066', 28);
    } else {
      P.power = 'fried'; P.powerT = P.powerMax;
      setBanner('대형 프라이알!', 1.3, '#fff3c4');
      Sound.power(); pfText('프라이알 관통!', P.x, P.y - 170, '#fff3c4', 28);
    }
  } else if (it.kind === 'heart') {
    P.hp = Math.min(P.maxHp, P.hp + 1);
    Sound.pick(); pfText('하트 +1', P.x, P.y - 170, '#ff8fb3', 30);
  } else if (it.kind === 'onion') {
    P.gauge = Math.min(P.gaugeMax, P.gauge + 45);
    Sound.pick(); pfText('대파 충전!', P.x, P.y - 170, '#b8ff9a', 30);
  }
  pfRing(cx, cy, 8, 74, 0.3, '#ffffff', 6);
}

// ---------------------------------------------------------------- 플레이어 피격
function hurtPlayer() {
  if (S.state !== 'playing' || P.muscleT > 0 || P.inv > 0 || P.dead) return;
  P.hp--; P.inv = 1.2; S.combo = 0;
  S.shake = Math.max(S.shake, 14); S.flash = Math.max(S.flash, 0.45); S.flashCol = '#ff6b6b';
  Sound.hurt();
  pfText('-1 ♥', P.x, P.y - 160, '#ff6b6b', 32);
  pfRing(P.x, P.y - 60, 20, 140, 0.3, '#ff6b6b', 8);
  if (P.hp <= 0) { P.hp = 0; gameOver(); }
}

// ---------------------------------------------------------------- 충돌
function collideAll() {
  const muscle = P.muscleT > 0;
  // 1) 플레이어 알 → 적 (관통 총알은 적마다 '딱 한 번'만 타격)
  for (const b of pBullets) {
    if (!b.alive) continue;
    for (const e of enemies) {
      if (!e.alive) continue;
      if (b.hits.indexOf(e) !== -1) continue;
      if (circleRect(b.x, b.y, b.r, e.x, e.y, e.hw, e.hh)) {
        const big = b.kind === 'fried' || b.kind === 'bigGold';
        fxEggSplat(b.x, b.y, big ? 8 : 5, big);
        if (P.gauge < P.gaugeMax) P.gauge = Math.min(P.gaugeMax, P.gauge + 1.2);
        damageEnemy(e, b.dmg, b.x, b.kind);
        if (b.pierce > 0) { b.pierce--; b.hits.push(e); b.hitT = 0.06; }
        else b.alive = false;
        break;
      }
    }
  }
  // 2) 플레이어 몸체
  const pcx = P.x, pcy = P.y - (muscle ? MUSCLE_CY : 46);
  const phw = muscle ? MUSCLE_HW : HERO_HW, phh = muscle ? MUSCLE_HH : HERO_HH;
  // 2a) 적 탄 → 플레이어
  for (const b of eBullets) {
    if (!b.alive) continue;
    if (circleRect(b.x, b.y, b.r, pcx, pcy, phw, phh)) {
      b.alive = false;
      if (muscle) { pfStar(b.x, b.y, rand(-120, 120), rand(-160, -30), 0.25, 14, '#ffe066'); }
      else { hurtPlayer(); }
    }
  }
  // 2b) 적 몸통 → 플레이어
  for (const e of enemies) {
    if (!e.alive) continue;
    const ehw = e.hw * (e.boss ? 0.86 : 0.82), ehh = e.hh * (e.boss ? 0.86 : 0.82);
    if (rectsOverlap(pcx, pcy, phw, phh, e.x, e.y, ehw, ehh)) {
      if (muscle) {
        if (!e.boss) {
          damageEnemy(e, 999, P.x, 'muscle');
        } else if (!(P.muscleHitCd > 0)) {
          damageEnemy(e, 16, P.x, 'muscle');
          P.muscleHitCd = 0.45;
          pfRing(P.x + P.facing * 40, P.y - 100, 20, 160, 0.3, '#ffe066', 8);
          S.shake = Math.max(S.shake, 8);
        }
      } else {
        hurtPlayer();
      }
    }
  }
  // 3) 아이템 픽업
  for (const it of items) {
    if (!it.alive) continue;
    const dx = it.x - P.x, dy = it.y - (P.y - 56);
    if (dx * dx + dy * dy < 60 * 60) pickItem(it);
  }
}

// ---------------------------------------------------------------- 파티클/텍스트/폭죽
function updateParticles(dt) {
  for (const p of particles) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) { p.alive = false; continue; }
    if (p.kind === 'ring') { p.size += p.grow * dt; }
    else {
      p.vy += p.g * dt;
      const f = Math.exp(-p.drag * dt);
      p.vx *= f; p.vy *= f;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if ((p.kind === 'shell' || p.kind === 'yolk') && p.y > GROUND_Y + 14) {
        p.y = GROUND_Y + 14; p.vy = -p.vy * 0.4; p.vx *= 0.7;
      }
    }
  }
}

function updateFloatTexts(dt) {
  for (const t of floatTexts) {
    if (!t.alive) continue;
    t.life -= dt;
    if (t.life <= 0) { t.alive = false; continue; }
    t.y += t.vy * dt; t.vy *= Math.exp(-1.8 * dt);
  }
}

function updateFireworks(dt) {
  S.fwT -= dt;
  if (S.fwT <= 0) {
    S.fwT = rand(0.22, 0.55);
    fxFirework(rand(130, VW - 130), rand(90, 380));
  }
}
// =========================================================================
//  part 5: 렌더링 (배경 · 캐릭터 · 적 · 총알 · 아이템 · HUD · 타이틀 · 오버레이)
// =========================================================================

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let DPR = 1;

function drawEmoji(c, str, x, y, size) {
  c.save();
  c.font = `${size}px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(str, x, y);
  c.restore();
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, VW, VH);
  S.buttons = [];
  if (S.state === 'loading') {
    ctx.fillStyle = '#bfeaff'; ctx.fillRect(0, 0, VW, VH);
    drawText(ctx, '🐔 준영이의 꼬꼬 대파 히어로', VW / 2, VH / 2 - 30, 54, { fill: '#fff', stroke: '#3a2412' });
    drawText(ctx, '로딩 중...', VW / 2, VH / 2 + 44, 30, { fill: '#fff6c4', stroke: '#3a2412' });
    return;
  }
  if (S.state === 'title') { renderTitle(); return; }

  renderWorld();
  renderHUD();

  if (S.state === 'paused') renderPauseOverlay();
  else if (S.state === 'stageclear') renderStageClearOverlay();
  else if (S.state === 'clear') renderClearOverlay();
  else if (S.state === 'gameover') renderGameOverOverlay();
}

// ---------------------------------------------------------------- 월드
function renderWorld() {
  const T = buildTheme(S.stage.theme);
  const cam = S.camX;
  ctx.save();
  if (S.shake > 0.2) ctx.translate(rand(-1, 1) * S.shake * 0.5, rand(-1, 1) * S.shake * 0.5);

  drawTiled(ctx, T.far, cam, 0, 0.18);
  drawTiled(ctx, T.mid, cam, 0, 0.5);
  drawTiled(ctx, T.ground, cam, GROUND_Y, 1.0);

  // 근경 장식 + 반딧불
  ctx.save();
  ctx.translate(-cam, 0);
  drawDeco(T, cam);
  if (T.theme === 'sunset') drawFireflies(cam);

  drawItems();
  drawEnemies();
  drawPlayer();
  drawBullets();
  drawParticles();
  ctx.restore();
  ctx.restore();

  if (S.flash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.85, S.flash);
    ctx.fillStyle = S.flashCol;
    ctx.fillRect(0, 0, VW, VH);
    ctx.restore();
  }
  // 스케치북 종이 질감
  ctx.save();
  ctx.globalAlpha = 0.055;
  ctx.fillStyle = getPaperPattern(ctx);
  ctx.fillRect(0, 0, VW, VH);
  ctx.restore();
}

function drawDeco(T, cam) {
  if (T.theme === 'kitchen') return;
  for (let i = Math.floor((cam - 160) / 150); i <= Math.floor((cam + VW + 160) / 150); i++) {
    const x = i * 150 + ((i * 73) % 50 + 50) % 50;
    if (T.theme === 'farm') {
      const kind = ((i * 7) % 4 + 4) % 4;
      const col = ['#ff8fb3', '#ffd84d', '#ffffff', '#c59bff'][kind];
      // 풀잎
      ctx.strokeStyle = '#4fae3e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 8, GROUND_Y + 4); ctx.lineTo(x - 14, GROUND_Y - 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 8, GROUND_Y + 4); ctx.lineTo(x + 15, GROUND_Y - 12); ctx.stroke();
      // 꽃
      ctx.fillStyle = col;
      for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + i; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * 7, GROUND_Y - 22 + Math.sin(a) * 7, 6, 6, 0, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#ffb300'; ctx.beginPath(); ctx.arc(x, GROUND_Y - 22, 5, 0, TAU); ctx.fill();
    } else if (T.theme === 'sunset') {
      ctx.strokeStyle = '#e0a13c'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, GROUND_Y + 2); ctx.lineTo(x, GROUND_Y - 34); ctx.stroke();
      ctx.fillStyle = '#ffe08a';
      ctx.beginPath(); ctx.ellipse(x, GROUND_Y - 42, 7, 14, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f4c45f';
      ctx.beginPath(); ctx.ellipse(x + 4, GROUND_Y - 30, 4, 10, 0.4, 0, TAU); ctx.fill();
    }
  }
}

function drawFireflies(cam) {
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const bx = ((i * 191 + 40) % (VW + 200));
    const fx = cam + bx + Math.sin(S.time * 0.8 + i * 1.7) * 46;
    const fy = 300 + ((i * 97) % 260) + Math.sin(S.time * 1.3 + i) * 26;
    const a = 0.35 + 0.35 * Math.sin(S.time * 3 + i * 2.1);
    const g = ctx.createRadialGradient(fx, fy, 1, fx, fy, 22);
    g.addColorStop(0, `rgba(255,250,170,${a})`); g.addColorStop(1, 'rgba(255,250,170,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, fy, 22, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(255,255,220,${Math.min(1, a + 0.3)})`; ctx.beginPath(); ctx.arc(fx, fy, 4, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- 플레이어
// 이미지 로딩 실패 시에도 게임이 멈추지 않도록 그리는 안전한 대체 그림
function drawHeroFallback(c) {
  c.fillStyle = '#fffdf5'; c.strokeStyle = '#7a6a55'; c.lineWidth = 4;
  c.beginPath(); c.ellipse(0, -62, 44, 56, 0, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = '#ff6b5a'; c.beginPath(); c.ellipse(0, -122, 8, 16, 0, 0, TAU); c.fill();
  c.fillStyle = '#ffd54a'; c.beginPath(); c.moveTo(18, -66); c.lineTo(44, -58); c.lineTo(18, -50); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#3a2412'; c.beginPath(); c.arc(-12, -84, 4, 0, TAU); c.arc(12, -84, 4, 0, TAU); c.fill();
}
function drawMuscleFallback(c) {
  c.fillStyle = '#fffdf5'; c.strokeStyle = '#7a6a55'; c.lineWidth = 7.5;
  c.beginPath(); c.ellipse(0, -117, 81, 114, 0, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = '#ff6b5a'; c.beginPath(); c.ellipse(0, -252, 15, 27, 0, 0, TAU); c.fill();
  c.fillStyle = '#ffd54a'; c.beginPath(); c.moveTo(33, -156); c.lineTo(78, -144); c.lineTo(33, -132); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#3a2412'; c.beginPath(); c.arc(-21, -183, 7.5, 0, TAU); c.arc(21, -183, 7.5, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(120,100,80,0.6)'; c.lineWidth = 6;
  c.beginPath(); c.moveTo(-45, -135); c.quadraticCurveTo(0, -105, 45, -135); c.stroke();
  c.beginPath(); c.moveTo(0, -135); c.lineTo(0, -15); c.stroke();
}

function drawGunLocal(c) {
  if (!IMG.gun) return;
  const rot = -P.recoil * 0.12;
  const gx = GUN_GRIP_LOCAL.x - P.recoil * 10;
  const gy = GUN_GRIP_LOCAL.y - P.recoil * 2;
  const gd = SKIN_DEFS[S.skin].gun;
  const gH = GUN_GH, gW = gH * imgAspect(IMG.gun, 324 / 300);
  c.save();
  c.translate(gx, gy);
  c.rotate(rot);
  c.drawImage(IMG.gun, -gd.gripX * gW, -gd.gripY * gH, gW, gH);
  c.restore();
}
// 현재 스킨 스프라이트를 원본 비율 그대로(발 중심 앵커) 그린다.
function drawHeroSprite(c) {
  if (!IMG.hero) return false;
  const w = HERO_H * imgAspect(IMG.hero, 456 / 480);
  c.drawImage(IMG.hero, -heroAnchorX() * w, -HERO_H, w, HERO_H);
  return true;
}
function drawMuscleSprite(c) {
  if (!IMG.muscle) return false;
  const w = MUSCLE_H * imgAspect(IMG.muscle, 488 / 760);
  c.drawImage(IMG.muscle, -w / 2, -MUSCLE_H, w, MUSCLE_H);
  return true;
}

function drawOnionStalk(c, len, s) {
  c.save(); c.scale(s, s); c.lineCap = 'round';
  c.strokeStyle = '#fffbe8'; c.lineWidth = 19;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.5, 0); c.stroke();
  c.strokeStyle = '#57c64d'; c.lineWidth = 18;
  c.beginPath(); c.moveTo(len * 0.46, 0); c.lineTo(len, 0); c.stroke();
  c.strokeStyle = '#2f9e3c'; c.lineWidth = 6;
  c.beginPath(); c.moveTo(len * 0.5, -6); c.lineTo(len * 0.98, -6); c.stroke();
  c.strokeStyle = '#57c64d'; c.lineWidth = 10;
  c.beginPath(); c.moveTo(len * 0.78, 0); c.lineTo(len * 1.12, -16); c.stroke();
  c.beginPath(); c.moveTo(len * 0.78, 0); c.lineTo(len * 1.12, 13); c.stroke();
  c.restore();
}

function drawSwing() {
  const t = clamp(1 - P.swingT / P.swingDur, 0, 1);
  ctx.save();
  ctx.translate(P.x, P.y);
  ctx.scale(P.facing, 1);
  // 궤적 호
  ctx.lineCap = 'round';
  const a1 = lerp(-1.9, 0.75, Math.min(1, t * 1.5));
  ctx.strokeStyle = 'rgba(160,255,130,0.5)'; ctx.lineWidth = 28;
  ctx.beginPath(); ctx.arc(10, -72, 168, -1.9, a1); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(10, -72, 168, -1.9, a1); ctx.stroke();
  // 대파 다발
  const ang = lerp(-1.75, 0.62, t);
  ctx.translate(10, -72); ctx.rotate(ang);
  drawOnionStalk(ctx, 202, 1);
  ctx.rotate(-0.24); drawOnionStalk(ctx, 180, 0.86);
  ctx.rotate(0.48); drawOnionStalk(ctx, 190, 0.9);
  ctx.restore();
}

function drawKettleSlam(f, y) {
  // f: facing, 0..0.55 경과 시간
  const t = P.slamDur - P.slamT;
  const KH = 172, KW = KH * imgAspect(IMG.kettle, 253 / 330);   // 1.5배 근육 닭에 맞춰 케틀벨 132 → 172 (약 1.3배)
  let px, py, rot = 0, alpha = 1;
  if (t < 0.25) {
    const k = t / 0.25;            // 들어올리기
    px = P.x + f * lerp(-48, 8, k);
    py = P.y + lerp(-205, -310, k);
    rot = lerp(0.3, -0.2, k);
  } else if (t < 0.30) {
    const k = (t - 0.25) / 0.05;   // 내리찍기
    px = P.x + f * lerp(8, 176, k);
    py = P.y + lerp(-310, -34, k);
    rot = lerp(-0.2, 0.35, k);
  } else {
    px = P.x + f * 176; py = P.y - 34; rot = 0.35;
    if (t > 0.44) alpha = clamp(1 - (t - 0.44) / 0.11, 0, 1);
  }
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(px, py); ctx.rotate(rot);
  if (IMG.kettle) ctx.drawImage(IMG.kettle, -KW / 2, -KH, KW, KH);
  ctx.restore();
  // 1000톤 글자 강조
  if (t >= 0.25 && t < 0.5) {
    const k = clamp((t - 0.25) / 0.25, 0, 1);
    drawText(ctx, '1000톤!', P.x + f * 176, P.y - 205 - k * 40, 50, { fill: '#ffe066', stroke: '#7a3a00', lw: 10, alpha: clamp(1.2 - k, 0, 1) });
  }
}

function drawPlayer() {
  const muscle = P.muscleT > 0;
  const x = P.x, y = P.y;
  let alpha = 1;
  if (!muscle && P.inv > 0) alpha = (Math.floor(S.time * 18) % 2 === 0) ? 1 : 0.35;
  if (muscle && P.muscleT < 2) alpha = (Math.sin(S.time * 26) > -0.35) ? 1 : 0.45;
  if (P.dead) alpha = 0.55;

  if (muscle) {
    // 💪 황금 오라
    const pulse = 0.5 + 0.5 * Math.sin(S.time * 9);
    const cy = y - MUSCLE_H * 0.5;
    ctx.save();
    const g = ctx.createRadialGradient(x, cy, 16, x, cy, MUSCLE_H * 0.82);
    g.addColorStop(0, `rgba(255,236,110,${0.52 + 0.2 * pulse})`);
    g.addColorStop(0.55, `rgba(255,190,40,${0.26 + 0.12 * pulse})`);
    g.addColorStop(1, 'rgba(255,190,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, cy, MUSCLE_H * 0.82, 0, TAU); ctx.fill();
    // 회전 빛살
    ctx.translate(x, cy); ctx.rotate(S.time * 1.5);
    ctx.fillStyle = `rgba(255,244,160,${0.18 + 0.1 * pulse})`;
    for (let i = 0; i < 10; i++) {
      ctx.rotate(TAU / 10);
      ctx.beginPath(); ctx.moveTo(51, -14); ctx.lineTo(MUSCLE_H * 0.86, 0); ctx.lineTo(51, 14); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // 반짝이
    for (let i = 0; i < 5; i++) {
      const a = S.time * 2.4 + i * TAU / 5;
      const sx = x + Math.cos(a) * 126, sy = cy + Math.sin(a * 1.3) * 129;
      starPath(ctx, sx, sy, 15 + 4 * Math.sin(S.time * 8 + i), 6, 4, a); ctx.fillStyle = 'rgba(255,246,170,0.9)'; ctx.fill();
    }
    // 근육 닭 스프라이트
    const bob = P.onGround ? (Math.abs(P.vx) > 60 ? Math.abs(Math.sin(S.time * 9)) * 8 : Math.sin(S.time * 2.6) * 3) : 0;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y + 3 - bob);
    if (P.facing < 0) ctx.scale(-1, 1);
    if (P.onGround && Math.abs(P.vx) > 60) ctx.rotate(Math.sin(S.time * 9) * 0.03);
    ctx.shadowColor = 'rgba(110,60,10,0.5)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 6;
    if (!drawMuscleSprite(ctx)) drawMuscleFallback(ctx);
    ctx.restore();
    if (P.slamT > 0) drawKettleSlam(P.facing, y);
    // 흙먼지 발걸음 보조(이미 파티클) — 변신 종료 2초 전 남은 시간 표시는 HUD
  } else {
    const bob = P.onGround ? (Math.abs(P.vx) > 40 ? Math.abs(Math.sin(S.time * 13)) * 4 : Math.sin(S.time * 3.4) * 2) : 0;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y - bob);
    if (P.facing < 0) ctx.scale(-1, 1);
    if (P.onGround && Math.abs(P.vx) > 60) ctx.rotate(Math.sin(S.time * 13) * 0.035);
    if (!drawHeroSprite(ctx)) drawHeroFallback(ctx);
    drawGunLocal(ctx);
    ctx.restore();
    // 총구 불꽃
    if (P.recoil > 0.55) {
      const m = muzzlePos();
      ctx.save(); ctx.globalAlpha = (P.recoil - 0.55) / 0.45;
      starPath(ctx, m.x, m.y, 26, 10, 6, S.time * 22); ctx.fillStyle = '#fff2a0'; ctx.fill();
      starPath(ctx, m.x, m.y, 13, 6, 6, -S.time * 16); ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.restore();
    }
    if (P.swingT > 0) drawSwing();
  }
}

// ---------------------------------------------------------------- 총알
function drawBullets() {
  // 적 탄
  for (const b of eBullets) {
    if (!b.alive) continue;
    ctx.save();
    ctx.translate(b.x, b.y);
    if (b.kind === 'pan') {
      ctx.fillStyle = 'rgba(255,150,40,0.35)'; ctx.beginPath(); ctx.arc(0, 0, b.r + 6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffb030'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff0b8'; ctx.beginPath(); ctx.arc(-3, -3, b.r * 0.45, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#a85a00'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.stroke();
    } else {
      ctx.rotate(b.rot);
      ctx.fillStyle = 'rgba(150,70,220,0.3)'; ctx.beginPath(); ctx.arc(0, 0, b.r + 5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#8b4bd6'; ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.1, b.r * 0.9, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e3c7ff'; ctx.beginPath(); ctx.ellipse(-2, -2, b.r * 0.4, b.r * 0.3, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  // 플레이어 알
  for (const b of pBullets) {
    if (!b.alive) continue;
    ctx.save();
    ctx.translate(b.x, b.y);
    if (b.kind === 'egg') {
      ctx.rotate(Math.sin(S.time * 30 + b.x * 0.01) * 0.18);
      ctx.fillStyle = 'rgba(120,100,70,0.22)'; ctx.beginPath(); ctx.ellipse(1, 3, b.r * 1.1, b.r * 0.88, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.08, b.r * 0.86, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#a89674'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.08, b.r * 0.86, 0, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.ellipse(-b.r * 0.32, -b.r * 0.3, b.r * 0.3, b.r * 0.2, -0.4, 0, TAU); ctx.fill();
    } else if (b.kind === 'gold') {
      ctx.fillStyle = 'rgba(255,220,80,0.4)'; ctx.beginPath(); ctx.arc(0, 0, b.r * 1.5, 0, TAU); ctx.fill();
      const g = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.3, 2, 0, 0, b.r * 1.2);
      g.addColorStop(0, '#fff8c4'); g.addColorStop(0.5, '#ffd84a'); g.addColorStop(1, '#e39b12');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.08, b.r * 0.86, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#a86a00'; ctx.lineWidth = 3; ctx.stroke();
    } else if (b.kind === 'bigGold') {
      ctx.fillStyle = 'rgba(255,220,80,0.45)'; ctx.beginPath(); ctx.arc(0, 0, b.r * 1.55, 0, TAU); ctx.fill();
      const g = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.3, 3, 0, 0, b.r * 1.25);
      g.addColorStop(0, '#fffbd6'); g.addColorStop(0.5, '#ffd84a'); g.addColorStop(1, '#e08c00');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.1, b.r * 0.88, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#a86a00'; ctx.lineWidth = 4; ctx.stroke();
      starPath(ctx, 0, 0, b.r * 0.6, b.r * 0.26, 4, S.time * 6); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    } else if (b.kind === 'fried') {
      // 대형 프라이알(관통)
      ctx.fillStyle = 'rgba(255,240,190,0.35)'; ctx.beginPath(); ctx.arc(0, 0, b.r * 1.35, 0, TAU); ctx.fill();
      ctx.save(); ctx.rotate(Math.sin(S.time * 14) * 0.12);
      // 흰자
      ctx.fillStyle = '#fffdf4'; ctx.strokeStyle = '#e0d2b4'; ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i <= 14; i++) {
        const a = i / 14 * TAU;
        const rr = b.r * (1.0 + 0.12 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 5));
        const px = Math.cos(a) * rr, py = Math.sin(a) * rr * 0.86;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // 노른자
      const g = ctx.createRadialGradient(-4, -5, 2, 0, 0, b.r * 0.55);
      g.addColorStop(0, '#ffe766'); g.addColorStop(1, '#ffb300');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#e09a00'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.ellipse(-b.r * 0.16, -b.r * 0.18, b.r * 0.14, b.r * 0.1, -0.5, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- 적
function drawEnemies() {
  for (const e of enemies) {
    if (!e.alive) continue;
    ctx.save();
    ctx.translate(e.x, e.y);
    if (e.type === 'jelly' || e.type === 'miniJelly') drawJelly(e);
    else if (e.type === 'bee') drawBee(e);
    else if (e.type === 'pan') drawPan(e);
    else if (e.type === 'kingSlime') drawKingSlime(e);
    else if (e.type === 'goldPan' || e.type === 'panKing') drawPanBoss(e);
    if (e.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.7, e.flash * 4.5);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(0, -2, e.hw * 0.92, e.hh * 0.92, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

const JELLY_COL = [
  ['#ff9ec4', '#ffc4dc'], ['#8fd0ff', '#c2e8ff'], ['#c7a6ff', '#e2d2ff'],
  ['#a8e878', '#d2f6b4'], ['#ffbe6b', '#ffe0b0'], ['#ffe066', '#fff3b0']
];

function drawJelly(e) {
  const mini = e.type === 'miniJelly';
  const [c1, c2] = JELLY_COL[e.hue % 6];
  const sq = e.squish || 0;
  const jumpStretch = !e.onGround ? clamp(-e.vy / 1400, -0.12, 0.22) : 0;
  const rx = e.hw * (1 + sq * 0.18 - jumpStretch * 0.5);
  const ry = e.hh * (1 - sq * 0.2 + jumpStretch);
  // 몸통(밀크 젤리)
  ctx.fillStyle = c1;
  ctx.beginPath();
  ctx.moveTo(-rx, ry);
  ctx.quadraticCurveTo(-rx * 1.05, -ry * 1.1, 0, -ry * 1.05);
  ctx.quadraticCurveTo(rx * 1.05, -ry * 1.1, rx, ry);
  ctx.quadraticCurveTo(rx * 0.6, ry * 1.18, 0, ry * 1.06);
  ctx.quadraticCurveTo(-rx * 0.6, ry * 1.18, -rx, ry);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,40,0.55)'; ctx.lineWidth = 4; ctx.stroke();
  // 하이라이트
  ctx.fillStyle = c2;
  ctx.beginPath(); ctx.ellipse(-rx * 0.32, -ry * 0.45, rx * 0.34, ry * 0.26, -0.5, 0, TAU); ctx.fill();
  // 얼굴
  const ex = rx * 0.32, ey = -ry * 0.05;
  ctx.fillStyle = '#3a2412';
  ctx.beginPath(); ctx.arc(-ex, ey, mini ? 4.5 : 5.5, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(ex, ey, mini ? 4.5 : 5.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(-ex - 1.5, ey - 1.5, 1.8, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(ex - 1.5, ey - 1.5, 1.8, 0, TAU); ctx.fill();
  // 볼터치
  ctx.fillStyle = 'rgba(255,110,140,0.55)';
  ctx.beginPath(); ctx.ellipse(-ex - 10, ey + 10, 6, 4, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(ex + 10, ey + 10, 6, 4, 0, 0, TAU); ctx.fill();
  // 입
  ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, ey + 6, 8, 0.15, Math.PI - 0.15); ctx.stroke();
}

function drawBee(e) {
  const flap = Math.sin(e.t * 42) * 0.7;
  // 날개
  ctx.save();
  ctx.fillStyle = 'rgba(220,240,255,0.85)';
  ctx.strokeStyle = 'rgba(120,150,190,0.7)'; ctx.lineWidth = 2;
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * 8, -e.hh * 0.55); ctx.rotate(s * (0.5 + flap));
    ctx.beginPath(); ctx.ellipse(s * 16, -10, 22, 12, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  // 몸통
  ctx.fillStyle = '#ffd23e';
  ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(0, 0, e.hw * 0.86, e.hh * 0.78, 0, 0, TAU); ctx.fill(); ctx.stroke();
  // 줄무늬
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, 0, e.hw * 0.86, e.hh * 0.78, 0, 0, TAU); ctx.clip();
  ctx.fillStyle = '#3a2412';
  ctx.fillRect(-6, -e.hh, 10, e.hh * 2);
  ctx.fillRect(-e.hw * 0.62, -e.hh, 9, e.hh * 2);
  ctx.fillRect(e.hw * 0.45, -e.hh, 9, e.hh * 2);
  ctx.restore();
  // 침
  ctx.fillStyle = '#4a3326';
  ctx.beginPath(); ctx.moveTo(e.facing * e.hw * 0.82, 6); ctx.lineTo(e.facing * (e.hw + 14), 0); ctx.lineTo(e.facing * e.hw * 0.82, -6); ctx.closePath(); ctx.fill();
  // 눈(화난 눈썹)
  const fx = e.facing;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(fx * 10, -6, 8, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3a2412'; ctx.beginPath(); ctx.arc(fx * 12, -5, 4, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(fx * 2, -17); ctx.lineTo(fx * 19, -11); ctx.stroke();
  // 더듬이
  ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(fx * 6, -e.hh * 0.72); ctx.quadraticCurveTo(fx * 14, -e.hh - 10, fx * 22, -e.hh - 4); ctx.stroke();
}

function drawPan(e) {
  // 모자 쓴 악당 프라이팬
  const r = e.hw * 0.86;
  // 손잡이(팔처럼 옆으로)
  ctx.save();
  ctx.rotate(-0.5 + Math.sin(e.t * 3) * 0.06);
  ctx.fillStyle = '#5a5f68'; rrect(ctx, r * 0.7, -8, r * 0.95, 16, 8); ctx.fill();
  ctx.strokeStyle = '#2f333a'; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
  // 발
  ctx.fillStyle = '#3a3f47';
  ctx.beginPath(); ctx.ellipse(-r * 0.38, e.hh - 4, 14, 8, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(r * 0.38, e.hh - 4, 14, 8, 0, 0, TAU); ctx.fill();
  // 팬 몸통
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, 4, 0, 0, r * 1.05);
  g.addColorStop(0, '#8f97a3'); g.addColorStop(0.6, '#5d6470'); g.addColorStop(1, '#3b404a');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#23262c'; ctx.lineWidth = 5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, r - 8, -2.6, -1.5); ctx.stroke();
  // 얼굴
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.08, r * 0.2, r * 0.22, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(r * 0.3, -r * 0.08, r * 0.2, r * 0.22, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1e1e24';
  ctx.beginPath(); ctx.arc(-r * 0.26 * (e.facing < 0 ? 1 : 1), -r * 0.06, r * 0.1, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(r * 0.26, -r * 0.06, r * 0.1, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#1e1e24'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.34); ctx.lineTo(-r * 0.1, -r * 0.22); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(r * 0.5, -r * 0.34); ctx.lineTo(r * 0.1, -r * 0.22); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, r * 0.32, r * 0.24, Math.PI + 0.2, TAU - 0.2); ctx.stroke();
  // 삐죽 이
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(-r * 0.14, r * 0.34); ctx.lineTo(-r * 0.04, r * 0.5); ctx.lineTo(r * 0.04, r * 0.34); ctx.closePath(); ctx.fill();
  // 모자(보라색 중절모)
  const hatY = -r * 0.82;
  ctx.fillStyle = '#7b4bd6';
  rrect(ctx, -r * 0.52, hatY - r * 0.72, r * 1.04, r * 0.8, 10); ctx.fill();
  ctx.fillStyle = '#8f5fe6';
  rrect(ctx, -r * 0.72, hatY - r * 0.06, r * 1.44, r * 0.22, 10); ctx.fill();
  ctx.strokeStyle = '#3d236e'; ctx.lineWidth = 4;
  rrect(ctx, -r * 0.52, hatY - r * 0.72, r * 1.04, r * 0.8, 10); ctx.stroke();
  ctx.fillStyle = '#ffd54a'; rrect(ctx, -r * 0.52, hatY - r * 0.2, r * 1.04, r * 0.16, 4); ctx.fill();
  // 던지기 모션 손
  if (e.throwT > 0) {
    ctx.fillStyle = '#ffe066'; ctx.globalAlpha = clamp(e.throwT * 3, 0, 1);
    ctx.beginPath(); ctx.arc(e.facing * r * 0.9, -r * 0.1, 16, 0, TAU); ctx.fill();
  }
}

function drawCrown(cx, cy, w, col, col2) {
  // 황금 왕관
  ctx.save(); ctx.translate(cx, cy);
  ctx.fillStyle = col; ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, 0); ctx.lineTo(-w * 0.6, -w * 0.5); ctx.lineTo(-w * 0.28, -w * 0.22);
  ctx.lineTo(0, -w * 0.62); ctx.lineTo(w * 0.28, -w * 0.22); ctx.lineTo(w * 0.6, -w * 0.5); ctx.lineTo(w * 0.5, 0);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col2; rrect(ctx, -w * 0.5, -w * 0.08, w, w * 0.16, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ff5a7a'; ctx.beginPath(); ctx.arc(0, -w * 0.02, w * 0.07, 0, TAU); ctx.fill();
  ctx.fillStyle = '#5ad0ff';
  ctx.beginPath(); ctx.arc(-w * 0.3, -w * 0.02, w * 0.05, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(w * 0.3, -w * 0.02, w * 0.05, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawKingSlime(e) {
  // 거대 킹 슬라임
  const sq = e.squish || 0;
  const stretch = !e.onGround ? clamp(-e.vy / 1600, -0.1, 0.2) : 0;
  const rx = e.hw * (1 + sq * 0.14 - stretch * 0.4);
  const ry = e.hh * (1 - sq * 0.16 + stretch);
  const g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.4, 10, 0, 0, rx * 1.2);
  g.addColorStop(0, '#c9f0ff'); g.addColorStop(0.55, '#7fd0ff'); g.addColorStop(1, '#4a9be0');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-rx, ry);
  ctx.quadraticCurveTo(-rx * 1.05, -ry * 1.15, 0, -ry * 1.08);
  ctx.quadraticCurveTo(rx * 1.05, -ry * 1.15, rx, ry);
  ctx.quadraticCurveTo(rx * 0.6, ry * 1.2, 0, ry * 1.08);
  ctx.quadraticCurveTo(-rx * 0.6, ry * 1.2, -rx, ry);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2d6aa8'; ctx.lineWidth = 6; ctx.stroke();
  // 하이라이트
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.ellipse(-rx * 0.36, -ry * 0.45, rx * 0.25, ry * 0.2, -0.5, 0, TAU); ctx.fill();
  // 눈
  const ex = rx * 0.34, ey = -ry * 0.08;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.ellipse(-ex, ey, rx * 0.17, ry * 0.2, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(ex, ey, rx * 0.17, ry * 0.2, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1e1e24';
  const look = e.facing * rx * 0.04;
  ctx.beginPath(); ctx.arc(-ex + look, ey + 2, rx * 0.08, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(ex + look, ey + 2, rx * 0.08, 0, TAU); ctx.fill();
  // 화난 눈썹
  ctx.strokeStyle = '#1e3a5c'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-ex - rx * 0.16, ey - ry * 0.26); ctx.lineTo(-ex + rx * 0.12, ey - ry * 0.12); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ex + rx * 0.16, ey - ry * 0.26); ctx.lineTo(ex - rx * 0.12, ey - ry * 0.12); ctx.stroke();
  // 왕수염
  ctx.strokeStyle = '#2d6aa8'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.arc(-rx * 0.2, ry * 0.3, rx * 0.2, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
  ctx.beginPath(); ctx.arc(rx * 0.2, ry * 0.3, rx * 0.2, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
  // 입
  ctx.strokeStyle = '#1e3a5c'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(0, ry * 0.36, rx * 0.22, 0.25, Math.PI - 0.25); ctx.stroke();
  // 왕관
  drawCrown(0, -ry * 1.02, rx * 0.72, '#ffd83a', '#ffb400');
}

function drawPanBoss(e) {
  const king = e.type === 'panKing';
  const r = e.hw * 0.9;
  // 불꽃 오라(킹)
  if (king) {
    ctx.save();
    const fl = 0.5 + 0.5 * Math.sin(e.t * 10);
    const g0 = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.5);
    g0.addColorStop(0, `rgba(255,120,40,${0.28 + 0.15 * fl})`); g0.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g0; ctx.beginPath(); ctx.arc(0, 0, r * 1.5, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // 손잡이
  ctx.save();
  ctx.rotate(0.55 + Math.sin(e.t * 2) * 0.05);
  const gg = ctx.createLinearGradient(0, 0, r * 1.9, 0); gg.addColorStop(0, '#ffcf3a'); gg.addColorStop(1, '#c98a00');
  ctx.fillStyle = gg; rrect(ctx, r * 0.75, -16, r * 1.05, 32, 16); ctx.fill();
  ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 5; ctx.stroke();
  ctx.restore();
  // 팬 몸통 (황금)
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.05);
  g.addColorStop(0, '#fff3a8'); g.addColorStop(0.45, '#ffd23e'); g.addColorStop(1, '#c98600');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 8; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.82, -2.5, -1.4); ctx.stroke();
  // 얼굴
  const ex = r * 0.3, ey = -r * 0.08;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.ellipse(-ex, ey, r * 0.18, r * 0.2, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(ex, ey, r * 0.18, r * 0.2, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2a1a08';
  ctx.beginPath(); ctx.arc(-ex + e.facing * 5, ey + 2, r * 0.075, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(ex + e.facing * 5, ey + 2, r * 0.075, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#5a2c00'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-ex - r * 0.18, ey - r * 0.3); ctx.lineTo(-ex + r * 0.14, ey - r * 0.14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ex + r * 0.18, ey - r * 0.3); ctx.lineTo(ex - r * 0.14, ey - r * 0.14); ctx.stroke();
  // 콧수염
  ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 12;
  ctx.beginPath(); ctx.arc(-r * 0.2, r * 0.3, r * 0.2, Math.PI * 0.05, Math.PI * 0.95); ctx.stroke();
  ctx.beginPath(); ctx.arc(r * 0.2, r * 0.3, r * 0.2, Math.PI * 0.05, Math.PI * 0.95); ctx.stroke();
  // 입(으르렁)
  ctx.fillStyle = '#5a2c00';
  ctx.beginPath(); ctx.ellipse(0, r * 0.42, r * 0.2, r * 0.13, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(-r * 0.13, r * 0.42); ctx.lineTo(-r * 0.07, r * 0.53); ctx.lineTo(0, r * 0.42); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(r * 0.02, r * 0.42); ctx.lineTo(r * 0.09, r * 0.53); ctx.lineTo(r * 0.14, r * 0.42); ctx.closePath(); ctx.fill();
  // 왕관
  drawCrown(0, -r * 0.98, r * 0.78, '#ffe45c', '#ffb400');
  if (king) { // 킹: 붉은 망토 자락
    ctx.fillStyle = '#e2445c';
    ctx.beginPath(); ctx.moveTo(-r * 0.72, r * 0.2); ctx.quadraticCurveTo(-r * 1.15, r * 0.75, -r * 0.6, r * 0.9); ctx.lineTo(-r * 0.3, r * 0.5); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(r * 0.72, r * 0.2); ctx.quadraticCurveTo(r * 1.15, r * 0.75, r * 0.6, r * 0.9); ctx.lineTo(r * 0.3, r * 0.5); ctx.closePath(); ctx.fill();
  }
  if (e.throwT > 0) {
    ctx.fillStyle = '#fff3a8'; ctx.globalAlpha = clamp(e.throwT * 3, 0, 1);
    ctx.beginPath(); ctx.arc(e.facing * r * 0.95, r * 0.05, 26, 0, TAU); ctx.fill();
  }
}

// ---------------------------------------------------------------- 아이템
function drawFriedEggShape(c, s) {
  c.fillStyle = '#fffdf5'; c.strokeStyle = '#e2d2b0'; c.lineWidth = 4;
  c.beginPath();
  for (let i = 0; i <= 16; i++) {
    const a = i / 16 * TAU;
    const rr = (34 + 5 * Math.sin(a * 3 + 1) + 4 * Math.sin(a * 5)) * s;
    const px = Math.cos(a) * rr, py = Math.sin(a) * rr * 0.82;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath(); c.fill(); c.stroke();
  const g = c.createRadialGradient(-4 * s, -5 * s, 2, 0, 0, 17 * s);
  g.addColorStop(0, '#ffe766'); g.addColorStop(1, '#ffb300');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 16 * s, 0, TAU); c.fill();
  c.strokeStyle = '#e09a00'; c.lineWidth = 3; c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.ellipse(-5 * s, -6 * s, 5 * s, 3.4 * s, -0.5, 0, TAU); c.fill();
}

function drawItems() {
  for (const it of items) {
    if (!it.alive) continue;
    ctx.save();
    ctx.globalAlpha *= clamp(it.alpha, 0, 1);
    const t = it.t, cx = it.x, cy = it.y;
    if (it.kind === 'friedEgg') {
      // 🍳 달걀후라이(변신) — 황금 오라 + 회전 별 + 라벨
      const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, 88);
      g.addColorStop(0, 'rgba(255,236,120,0.88)'); g.addColorStop(0.55, 'rgba(255,200,60,0.35)'); g.addColorStop(1, 'rgba(255,200,60,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 88, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,240,150,0.9)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, cy, 52 + Math.sin(t * 4) * 5, 0, TAU); ctx.stroke();
      for (let i = 0; i < 5; i++) {
        const a = t * 2 + i * TAU / 5;
        const sx = cx + Math.cos(a) * (58 + 4 * Math.sin(t * 5 + i)), sy = cy + Math.sin(a) * 42;
        starPath(ctx, sx, sy, 11, 4.5, 5, a); ctx.fillStyle = '#fff6a8'; ctx.fill();
      }
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(t * 3) * 0.14); ctx.scale(1.25, 1.25);
      drawFriedEggShape(ctx, 1);
      ctx.restore();
      drawText(ctx, '먹으면 변신!', cx, cy + 66, 21, { fill: '#fff6a8', stroke: '#7a4a12', lw: 5 });
    } else if (it.kind === 'goldEgg') {
      ctx.fillStyle = 'rgba(255,220,80,0.35)'; ctx.beginPath(); ctx.arc(cx, cy, 40, 0, TAU); ctx.fill();
      const g = ctx.createRadialGradient(cx - 8, cy - 8, 2, cx, cy, 30);
      g.addColorStop(0, '#fff8c4'); g.addColorStop(0.5, '#ffd84a'); g.addColorStop(1, '#e39b12');
      ctx.fillStyle = g; ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(t * 3) * 0.15);
      ctx.beginPath(); ctx.ellipse(0, 0, 26, 32, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#a86a00'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
      drawText(ctx, '×3', cx, cy + 48, 24, { fill: '#ffe066', stroke: '#7a4a12', lw: 5 });
    } else if (it.kind === 'friedBig') {
      ctx.fillStyle = 'rgba(255,240,190,0.35)'; ctx.beginPath(); ctx.arc(cx, cy, 44, 0, TAU); ctx.fill();
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(t * 3) * 0.12); drawFriedEggShape(ctx, 0.95); ctx.restore();
      drawText(ctx, '관통!', cx, cy + 52, 22, { fill: '#fff3c4', stroke: '#7a4a12', lw: 5 });
    } else if (it.kind === 'heart') {
      heartPath(ctx, cx, cy, 22); ctx.fillStyle = '#ff5d7a'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = '#7a2030'; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(cx - 7, cy - 7, 5, 3.5, -0.5, 0, TAU); ctx.fill();
    } else if (it.kind === 'onion') {
      ctx.save(); ctx.translate(cx - 22, cy + 4); ctx.rotate(-0.8); drawOnionStalk(ctx, 44, 0.62); ctx.restore();
      drawText(ctx, '+대파', cx, cy + 40, 18, { fill: '#b8ff9a', stroke: '#2a4a12', lw: 4 });
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- 파티클/텍스트
function drawParticles() {
  for (const p of particles) {
    if (!p.alive) continue;
    const k = clamp(p.life / p.max, 0, 1);
    ctx.save();
    ctx.globalAlpha = Math.min(1, k * 1.8);
    if (p.kind === 'ring') {
      ctx.strokeStyle = p.col; ctx.lineWidth = p.textSize;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, p.size), 0, TAU); ctx.stroke();
    } else if (p.kind === 'star') {
      starPath(ctx, p.x, p.y, p.size, p.size * 0.45, 5, p.rot); ctx.fillStyle = p.col; ctx.fill();
    } else if (p.kind === 'shell') {
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.moveTo(-p.size, p.size * 0.4); ctx.lineTo(p.size, 0); ctx.lineTo(-p.size * 0.6, -p.size * 0.6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(160,140,110,0.9)'; ctx.lineWidth = 2; ctx.stroke();
    } else if (p.kind === 'yolk') {
      ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.55 + 0.45 * k), 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * k), 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  for (const t of floatTexts) {
    if (!t.alive) continue;
    const k = clamp(t.life / t.max, 0, 1);
    drawText(ctx, t.text, t.x, t.y, t.size, { fill: t.col, stroke: t.stroke, lw: Math.max(3, t.size * 0.16), alpha: Math.min(1, k * 1.8) });
  }
}

// ---------------------------------------------------------------- HUD
// 우상단 스킨 전환 버튼(✨ 일러스트 ↔ 🎨 손그림) — 타이틀·게임 중 공통 위치
const SKIN_BTN = { x: 1002, y: 20, w: 134, h: 40 };
function drawSkinToggleBtn() {
  const b = SKIN_BTN;
  const ill = (S.skin === 'illust');
  const label = ill ? '✨ 일러스트' : '🎨 손그림';
  ctx.save();
  rrect(ctx, b.x, b.y + 3, b.w, b.h, b.h / 2); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fill();
  rrect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
  ctx.fillStyle = ill ? 'rgba(255,246,214,0.94)' : 'rgba(46,30,64,0.62)';
  ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = ill ? '#8a5320' : 'rgba(255,255,255,0.8)'; ctx.stroke();
  ctx.restore();
  drawText(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 1, 20, ill
    ? { fill: '#5a2c10', stroke: '#fff7dc', lw: 4 }
    : { fill: '#ffffff', stroke: '#3a2412', lw: 4 });
  S.buttons.push({ id: 'skin', x: b.x, y: b.y, w: b.w, h: b.h });
}

function drawRoundIconBtn(id, x, y, r, label, emoji) {
  const active = (id === 'pause' && S.state === 'paused');
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = active ? 'rgba(255,200,80,0.55)' : 'rgba(30,20,40,0.34)';
  ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.stroke();
  if (emoji) drawEmoji(ctx, emoji, x, y + 1, r * 1.15);
  if (label && !emoji) drawText(ctx, label, x, y + 1, r * 1.05, { fill: '#fff', stroke: '#3a2412', lw: 4 });
  ctx.restore();
  S.buttons.push({ id, x, y, r });
}

function renderHUD() {
  const playing = S.state === 'playing' || S.state === 'paused';
  // 하트
  for (let i = 0; i < P.maxHp; i++) {
    const hx = 46 + i * 46, hy = 46;
    heartPath(ctx, hx, hy, 17);
    ctx.fillStyle = i < P.hp ? '#ff5d7a' : 'rgba(255,255,255,0.28)'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#5a2414'; ctx.stroke();
    if (i < P.hp) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(hx - 5, hy - 6, 4, 3, -0.5, 0, TAU); ctx.fill(); }
  }
  // 점수 / 최고점
  drawText(ctx, '점수 ' + S.score.toLocaleString(), 34, 98, 32, { align: 'left', fill: '#ffffff', stroke: '#3a2412', lw: 7 });
  drawText(ctx, '🏆 최고 ' + S.best.toLocaleString(), 34, 134, 22, { align: 'left', fill: '#fff6c4', stroke: '#3a2412', lw: 5 });
  // 콤보
  if (S.combo >= 2) {
    const pulse = 1 + 0.08 * Math.sin(S.time * 16);
    drawText(ctx, '🔥 ' + S.combo + ' 콤보!', 36, 172, Math.round(26 * pulse), { align: 'left', fill: '#ffb84d', stroke: '#5a2c00', lw: 6 });
  }
  // 대파 게이지
  if (playing) {
    const gx = 34, gy = 218, gw = 236, gh = 22;
    rrect(ctx, gx, gy, gw, gh, 11); ctx.fillStyle = 'rgba(20,14,30,0.5)'; ctx.fill();
    const ratio = clamp(P.gauge / P.gaugeMax, 0, 1);
    if (ratio > 0) {
      rrect(ctx, gx + 3, gy + 3, Math.max(10, (gw - 6) * ratio), gh - 6, 8);
      const g = ctx.createLinearGradient(gx, 0, gx + gw, 0); g.addColorStop(0, '#69d84f'); g.addColorStop(1, '#c8ff6a');
      ctx.fillStyle = g; ctx.fill();
    }
    ctx.lineWidth = 3; ctx.strokeStyle = ratio >= 1 ? '#fff6a8' : 'rgba(255,255,255,0.65)'; rrect(ctx, gx, gy, gw, gh, 11); ctx.stroke();
    if (ratio >= 1) {
      const bl = 0.6 + 0.4 * Math.sin(S.time * 12);
      drawText(ctx, '🌿 대파 준비 완료! (X / 대파!)', gx + 2, gy + 40, 21, { align: 'left', fill: '#c8ff6a', stroke: '#1e3a10', lw: 5, alpha: bl });
    } else {
      drawText(ctx, '🌿 대파 게이지', gx + 2, gy - 14, 18, { align: 'left', fill: '#ffffff', stroke: '#3a2412', lw: 4 });
    }
  }
  // 강화 아이템 남은 시간
  if (playing && P.powerT > 0 && P.muscleT <= 0) {
    const nm = P.power === 'gold' ? '🥚 3방향 황금알' : '🍳 대형 프라이알(관통)';
    drawText(ctx, nm + ' ' + P.powerT.toFixed(1) + '초', 34, 272, 22, { align: 'left', fill: '#fff3c4', stroke: '#3a2412', lw: 5 });
  }

  // 스테이지 이름 (상단 중앙)
  if (S.stage) {
    const label = S.stage.title + ' · ' + S.stage.name;
    ctx.save();
    ctx.font = `900 22px ${FONT}`;
    const tw = ctx.measureText(label).width + 40;
    rrect(ctx, VW / 2 - tw / 2, 16, tw, 36, 18); ctx.fillStyle = 'rgba(30,20,40,0.4)'; ctx.fill();
    ctx.restore();
    drawText(ctx, label, VW / 2, 35, 22, { fill: '#ffffff', stroke: '#3a2412', lw: 5 });
  }

  // 보스 HP 바
  if (S.boss && S.boss.alive) {
    const b = S.boss;
    const bw = 560, bh = 24, bx = VW / 2 - bw / 2, by = 84;
    drawText(ctx, '👑 ' + b.name, VW / 2, 68, 24, { fill: '#ffe066', stroke: '#4a1c00', lw: 6 });
    rrect(ctx, bx, by, bw, bh, 12); ctx.fillStyle = 'rgba(20,10,20,0.6)'; ctx.fill();
    const ratio = clamp(b.hp / b.maxHp, 0, 1);
    if (ratio > 0) {
      rrect(ctx, bx + 4, by + 4, Math.max(8, (bw - 8) * ratio), bh - 8, 8);
      const g = ctx.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, '#ff5a5a'); g.addColorStop(1, '#ffb347');
      ctx.fillStyle = g; ctx.fill();
    }
    ctx.lineWidth = 4; ctx.strokeStyle = '#fff2c4'; rrect(ctx, bx, by, bw, bh, 12); ctx.stroke();
  }

  // 💪 근육 닭 남은 시간 게이지 (하단 중앙)
  if (playing && P.muscleT > 0) {
    const bw = 380, bh = 24, bx = VW / 2 - bw / 2, by = 668;
    const ratio = clamp(P.muscleT / P.muscleMax, 0, 1);
    const blink = P.muscleT < 2 ? (0.5 + 0.5 * Math.sin(S.time * 24)) : 1;
    ctx.save(); ctx.globalAlpha = 0.55 + 0.45 * blink;
    rrect(ctx, bx, by, bw, bh, 12); ctx.fillStyle = 'rgba(40,20,0,0.65)'; ctx.fill();
    rrect(ctx, bx + 4, by + 4, Math.max(8, (bw - 8) * ratio), bh - 8, 8);
    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, '#ffe066'); g.addColorStop(1, '#ff9d2e');
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#fff6c4'; rrect(ctx, bx, by, bw, bh, 12); ctx.stroke();
    drawText(ctx, '💪 1000톤 근육 닭  ' + Math.max(0, P.muscleT).toFixed(1) + '초', VW / 2, by - 16, 24, { fill: '#ffe066', stroke: '#5a2c00', lw: 6 });
    ctx.restore();
  }

  // 우상단 버튼(스킨 전환 · 음소거 · 일시정지)
  drawRoundIconBtn('mute', 1238, 40, 24, null, S.muted ? '🔇' : '🔊');
  if (playing) drawRoundIconBtn('pause', 1176, 40, 24, '⏸');
  drawSkinToggleBtn();

  // 중앙 배너 (변신 · 보스 등장 등)
  if (S.banner && playing) {
    const b = S.banner;
    const k = b.t / b.dur;
    const inK = clamp(b.t / 0.16, 0, 1), outK = clamp((1 - k) / 0.16, 0, 1);
    const alpha = Math.min(inK, outK);
    ctx.save();
    ctx.globalAlpha = alpha;
    const sc = 1.2 - 0.2 * inK + 0.03 * Math.sin(S.time * 14);
    ctx.translate(VW / 2, 232);   // 1.5배 근육 닭 머리 위(변신 배너·문구)와 겹치지 않게 상단으로
    ctx.scale(sc, sc);
    drawText(ctx, b.text, 0, 0, 66, { fill: b.col, stroke: '#4a1c00', lw: 13 });
    if (b.sub) drawText(ctx, b.sub, 0, -66, 30, { fill: '#ffffff', stroke: '#4a1c00', lw: 7 });
    ctx.restore();
  }

  // 모바일 터치 버튼
  if (playing && S.showTouch) drawTouchControls();
}

function drawTouchControls() {
  for (const id in TOUCH_BTNS) {
    const b = TOUCH_BTNS[id];
    const pressed = (id === 'left' && touch.left) || (id === 'right' && touch.right) || (id === 'fire' && touch.fire) || (id === 'jump' && touch.jump) || (id === 'onion' && touch.onion);
    ctx.save();
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fillStyle = pressed ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.22)';
    ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = pressed ? '#fff6a8' : 'rgba(255,255,255,0.8)'; ctx.stroke();
    if (id === 'left' || id === 'right') {
      drawText(ctx, b.label, b.x, b.y + 2, b.r * 1.1, { fill: '#ffffff', stroke: '#3a2412', lw: 5 });
    } else if (id === 'fire') {
      // 알 아이콘 + "알!"
      ctx.fillStyle = '#fffdf3'; ctx.strokeStyle = '#c9bda4'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(b.x, b.y - 13, 15, 19, 0, 0, TAU); ctx.fill(); ctx.stroke();
      drawText(ctx, '알!', b.x, b.y + 22, 26, { fill: '#ffffff', stroke: '#3a2412', lw: 5 });
    } else if (id === 'jump') {
      drawText(ctx, '▲', b.x, b.y - 17, 24, { fill: '#fff6a8', stroke: '#3a2412', lw: 5 });
      drawText(ctx, '점프', b.x, b.y + 18, 19, { fill: '#ffffff', stroke: '#3a2412', lw: 5 });
    } else if (id === 'onion') {
      ctx.save(); ctx.translate(b.x - 22, b.y - 4); ctx.rotate(-0.9); drawOnionStalk(ctx, 32, 0.48); ctx.restore();
      drawText(ctx, '대파', b.x + 6, b.y + 22, 18, { fill: '#c8ff6a', stroke: '#1e3a10', lw: 5 });
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- 버튼
function drawBtn(b, label, opt) {
  const o = opt || {};
  const rad = o.r != null ? o.r : 26;
  ctx.save();
  rrect(ctx, b.x, b.y + 7, b.w, b.h, rad); ctx.fillStyle = 'rgba(30,14,0,0.35)'; ctx.fill();
  rrect(ctx, b.x, b.y, b.w, b.h, rad);
  const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  g.addColorStop(0, o.c1 || '#ffd85a'); g.addColorStop(1, o.c2 || '#ff9f2e');
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = o.lw || 6; ctx.strokeStyle = o.border || '#7a4310'; ctx.stroke();
  rrect(ctx, b.x + 12, b.y + 8, b.w - 24, b.h * 0.3, 12); ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.fill();
  drawText(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 2, o.size || Math.round(b.h * 0.42), { fill: o.col || '#ffffff', stroke: o.stroke || '#5a2c10', lw: Math.max(4, b.h * 0.075) });
  ctx.restore();
  S.buttons.push({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h });
}

function panel(x, y, w, h) {
  rrect(ctx, x, y + 8, w, h, 34); ctx.fillStyle = 'rgba(30,14,0,0.35)'; ctx.fill();
  rrect(ctx, x, y, w, h, 34);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#fff7dc'); g.addColorStop(1, '#ffe2a8');
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 8; ctx.strokeStyle = '#8a5320'; ctx.stroke();
  rrect(ctx, x + 14, y + 12, w - 28, 26, 14); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
}

// ---------------------------------------------------------------- 타이틀
function renderTitle() {
  const T = buildTheme('farm');
  const cam = S.titleCam;
  drawTiled(ctx, T.far, cam, 0, 0.18);
  drawTiled(ctx, T.mid, cam, 0, 0.5);
  drawTiled(ctx, T.ground, cam, GROUND_Y, 1.0);
  ctx.save(); ctx.translate(-cam, 0); drawDeco(T, cam); ctx.restore();

  // 왼쪽: 꼬꼬 히어로가 통통 튀며 총을 들고 있음
  {
    const hx = 250, bounce = Math.abs(Math.sin(S.time * 4.2)) * 30;
    const squash = 1 - 0.06 * Math.max(0, Math.sin(S.time * 4.2 + 1.4));
    ctx.save();
    ctx.translate(hx, GROUND_Y - bounce);
    ctx.scale(1.6, 1.6 * squash);
    ctx.rotate(Math.sin(S.time * 4.2) * 0.05);
    drawHeroSprite(ctx);
    drawGunLocal(ctx);
    ctx.restore();
    // 그림자
    ctx.fillStyle = 'rgba(60,90,40,0.25)';
    ctx.beginPath(); ctx.ellipse(hx, GROUND_Y + 10, 90 - bounce * 0.8, 14, 0, 0, TAU); ctx.fill();
  }

  // 오른쪽: 🍳 → 💪 1000톤 근육 닭 티저
  {
    const mx = 1040, my = GROUND_Y;
    const pulse = 0.5 + 0.5 * Math.sin(S.time * 5);
    const g = ctx.createRadialGradient(mx, my - 120, 20, mx, my - 120, 230);
    g.addColorStop(0, `rgba(255,236,110,${0.4 + 0.15 * pulse})`); g.addColorStop(1, 'rgba(255,200,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my - 120, 230, 0, TAU); ctx.fill();
    if (IMG.muscle) {
      const MH = 252, MW = MH * imgAspect(IMG.muscle, 488 / 760);
      const bob = Math.sin(S.time * 2.6) * 4;
      ctx.drawImage(IMG.muscle, mx - MW / 2, my - MH + bob, MW, MH);
    }
    // 떠 있는 달걀후라이
    const ex = 800, ey = 392 + Math.sin(S.time * 3) * 12;
    const g2 = ctx.createRadialGradient(ex, ey, 4, ex, ey, 66);
    g2.addColorStop(0, 'rgba(255,236,120,0.9)'); g2.addColorStop(1, 'rgba(255,200,60,0)');
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(ex, ey, 66, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(Math.sin(S.time * 3) * 0.15); ctx.scale(1.15, 1.15); drawFriedEggShape(ctx, 1); ctx.restore();
    drawText(ctx, '➡', 905, 392, 54, { fill: '#ffe066', stroke: '#7a3a00', lw: 9 });
    drawText(ctx, '🍳 먹으면 1000톤 근육 닭!', 900, 316, 30, { fill: '#ffe066', stroke: '#5a2c00', lw: 7 });
  }

  // 제목
  const wob = Math.sin(S.time * 2.2) * 0.012;
  ctx.save(); ctx.translate(VW / 2, 0); ctx.rotate(wob); ctx.translate(-VW / 2, 0);
  drawText(ctx, '준영이의', VW / 2, 74, 54, { fill: '#ffffff', stroke: '#3a2412', lw: 11 });
  // 그라데이션 제목
  ctx.save();
  const grad = ctx.createLinearGradient(0, 120, 0, 214);
  grad.addColorStop(0, '#fff6a8'); grad.addColorStop(0.55, '#ffd23e'); grad.addColorStop(1, '#ff8a2e');
  drawText(ctx, '꼬꼬 대파 히어로', VW / 2, 166, 104, { fill: grad, stroke: '#5a2a08', lw: 18 });
  ctx.restore();
  ctx.restore();
  drawText(ctx, '둘째 준영이가 직접 그린 닭 캐릭터 그대로 만든 게임!', VW / 2, 238, 27, { fill: '#ffffff', stroke: '#3a2412', lw: 6 });

  // 최고 점수
  drawText(ctx, '🏆 최고 점수 ' + S.best.toLocaleString(), 36, 44, 28, { align: 'left', fill: '#fff6c4', stroke: '#3a2412', lw: 6 });

  // 게임 시작 버튼
  const pulse2 = 1 + 0.035 * Math.sin(S.time * 6);
  const bw = 380 * pulse2, bh = 104 * pulse2;
  const btn = { id: 'start', x: VW / 2 - bw / 2, y: 500 - bh / 2, w: bw, h: bh };
  drawBtn(btn, '게임 시작! ▶', { c1: '#ffe25a', c2: '#ff8f1f', size: 46, r: 32 });

  // 조작 안내
  drawText(ctx, 'PC: ←→ 이동 · ↑ 점프 · Space 알 발사(꾹=연사) · X 대파 · P 일시정지', VW / 2, 652, 23, { fill: '#ffffff', stroke: '#3a2412', lw: 5 });
  drawText(ctx, '폰: 왼쪽 ◀ ▶ · 오른쪽 점프 / 알! / 대파! 버튼', VW / 2, 688, 23, { fill: '#ffffff', stroke: '#3a2412', lw: 5 });

  drawRoundIconBtn('mute', 1238, 40, 24, null, S.muted ? '🔇' : '🔊');
  drawSkinToggleBtn();
}

// ---------------------------------------------------------------- 오버레이들
function dim(a) { ctx.save(); ctx.fillStyle = `rgba(24,12,36,${a == null ? 0.55 : a})`; ctx.fillRect(0, 0, VW, VH); ctx.restore(); }

function renderPauseOverlay() {
  dim(0.55);
  panel(VW / 2 - 300, 170, 600, 400);
  drawText(ctx, '⏸ 일시정지', VW / 2, 240, 58, { fill: '#fff6c4', stroke: '#5a2c10', lw: 12 });
  drawText(ctx, '잠깐 쉬는 중~ 🐔', VW / 2, 300, 28, { fill: '#8a5320', lw: 0 });
  drawBtn({ id: 'resume', x: VW / 2 - 170, y: 340, w: 340, h: 76 }, '계속하기 ▶', { size: 34 });
  drawBtn({ id: 'restart', x: VW / 2 - 170, y: 432, w: 340, h: 64 }, '처음부터 다시', { c1: '#9fe0ff', c2: '#4aa8e8', size: 28 });
  drawBtn({ id: 'title', x: VW / 2 - 170, y: 506, w: 340, h: 52 }, '타이틀로', { c1: '#e8d8ff', c2: '#b294e0', size: 24 });
}

function renderStageClearOverlay() {
  dim(0.35);
  const k = clamp(S.clearT / 0.35, 0, 1);
  ctx.save();
  ctx.translate(VW / 2, 300); ctx.scale(1.3 - 0.3 * k, 1.3 - 0.3 * k); ctx.globalAlpha = k;
  drawText(ctx, 'Stage ' + (S.stageIdx + 1) + ' 클리어!', 0, 0, 86, { fill: '#ffe066', stroke: '#5a2c00', lw: 16 });
  drawText(ctx, S.stage.name + '을(를) 지켜냈어요!', 0, 86, 34, { fill: '#ffffff', stroke: '#3a2412', lw: 8 });
  drawText(ctx, '점수 ' + S.score.toLocaleString(), 0, 146, 32, { fill: '#fff6c4', stroke: '#3a2412', lw: 7 });
  if (S.stageIdx < MAX_STAGE - 1) drawText(ctx, '다음 스테이지로 GO GO~ 🐔', 0, 210, 28, { fill: '#ffffff', stroke: '#3a2412', lw: 6, alpha: 0.6 + 0.4 * Math.sin(S.time * 8) });
  ctx.restore();
}

function renderClearOverlay() {
  dim(0.4);
  const k = clamp(S.clearT / 0.4, 0, 1);
  panel(VW / 2 - 380, 120, 760, 520);
  ctx.save(); ctx.globalAlpha = k;
  drawText(ctx, '🎉 ALL CLEAR! 🎉', VW / 2, 196, 70, { fill: '#ffe066', stroke: '#5a2c00', lw: 14 });
  drawText(ctx, '준영이의 꼬꼬 대파 히어로가 세상을 구했어요!', VW / 2, 264, 28, { fill: '#8a5320', lw: 0 });
  drawText(ctx, '점수  ' + S.score.toLocaleString(), VW / 2, 330, 46, { fill: '#ff8a2e', stroke: '#5a2c00', lw: 9 });
  drawText(ctx, '🏆 최고 점수  ' + S.best.toLocaleString() + '   ·   최대 콤보 ' + S.maxCombo, VW / 2, 388, 26, { fill: '#8a5320', lw: 0 });
  ctx.restore();
  drawBtn({ id: 'restart', x: VW / 2 - 190, y: 440, w: 380, h: 84 }, '다시 하기 🔁', { size: 38 });
  drawBtn({ id: 'title', x: VW / 2 - 190, y: 544, w: 380, h: 58 }, '타이틀로', { c1: '#e8d8ff', c2: '#b294e0', size: 26 });
}

function renderGameOverOverlay() {
  const k = clamp(S.overT / 0.45, 0, 1);
  dim(0.5 * k);
  panel(VW / 2 - 340, 160, 680, 440);
  drawText(ctx, '앗! 쓰러졌어요 😵', VW / 2, 236, 56, { fill: '#ff8a8a', stroke: '#5a1400', lw: 12 });
  drawText(ctx, '점수  ' + S.score.toLocaleString(), VW / 2, 314, 42, { fill: '#ff8a2e', stroke: '#5a2c00', lw: 8 });
  drawText(ctx, '🏆 최고 점수  ' + S.best.toLocaleString(), VW / 2, 366, 26, { fill: '#8a5320', lw: 0 });
  drawBtn({ id: 'restart', x: VW / 2 - 190, y: 420, w: 380, h: 84 }, '다시 하기 🔁', { size: 38 });
  drawBtn({ id: 'title', x: VW / 2 - 190, y: 524, w: 380, h: 58 }, '타이틀로', { c1: '#e8d8ff', c2: '#b294e0', size: 26 });
}
// =========================================================================
//  part 6: 리사이즈 · 포인터/키보드 이벤트 연결 · 메인 루프 · 디버그 API
// =========================================================================

function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(VW * DPR);
  canvas.height = Math.round(VH * DPR);
  const w = window.innerWidth, h = window.innerHeight;
  const s = Math.min(w / VW, h / VH);
  canvas.style.width = Math.round(VW * s) + 'px';
  canvas.style.height = Math.round(VH * s) + 'px';
  S.viewScale = s;
  const banner = document.getElementById('rotateBanner');
  if (banner) banner.style.display = (h > w * 1.02) ? 'flex' : 'none';
}

function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * VW, y: (e.clientY - r.top) / r.height * VH };
}

function onPointerDown(e) {
  Sound.unlock();
  if (e.pointerType === 'touch') S.showTouch = true;
  const p = toLogical(e);
  const b = uiButtonAt(p.x, p.y);
  if (b) { if (e.cancelable) e.preventDefault(); doUiAction(b.id); return; }
  if (S.state === 'playing' && S.showTouch) {
    const c = pointerHitControl(p.x, p.y);
    if (c) {
      if (e.cancelable) e.preventDefault();
      pointerControls.set(e.pointerId, c);
      applyControl(c, true);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
  }
}

function onPointerMove(e) {
  // 누른 채 좌우 버튼 사이를 미끄러지면 이동 방향 전환 (멀티터치 유지)
  if (!S.showTouch) return;
  const cur = pointerControls.get(e.pointerId);
  if (!cur) return;
  if (cur !== 'left' && cur !== 'right') return;
  const p = toLogical(e);
  const c = pointerHitControl(p.x, p.y);
  if (c && c !== cur && (c === 'left' || c === 'right')) { pointerControls.set(e.pointerId, c); syncTouch(); }
}

function onPointerUp(e) {
  if (pointerControls.has(e.pointerId)) { pointerControls.delete(e.pointerId); syncTouch(); }
}

// ---------------------------------------------------------------- 메인 루프
let lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) lastTs = ts;
  let dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (!(dt > 0)) dt = 0;
  if (dt > 0.05) dt = 0.05;           // 프레임 독립 + 긴 프레임 제한
  update(dt);
  render();
}

// ---------------------------------------------------------------- 초기화
function init() {
  const saved = Store.get(SAVE_KEY, {});
  S.best = (saved && typeof saved.best === 'number') ? saved.best : 0;
  S.muted = !!(saved && saved.muted);
  Sound.muted = S.muted;
  Sound.bgmInit();                    // BGM 파일 미리 불러오기(재생은 '게임 시작!' 제스처부터)
  S.showTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) ||
    !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 80));

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  // 일부 모바일 브라우저에서 캡처가 풀리며 pointerup이 오지 않는 경우 대비
  canvas.addEventListener('lostpointercapture', onPointerUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('blur', () => { clearHeldInput(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearHeldInput();
      if (S.state === 'playing') { S.state = 'paused'; }
      Sound.bgmPause();              // 탭 숨김: BGM 정지
    } else {
      bgmSync(false);                // 복귀: 게임이 진행 중이면 BGM 재개(일시정지 화면이면 그대로 정지)
    }
  });

  requestAnimationFrame(frame);

  loadAssets().then((res) => {
    S.loadError = res.some((r) => r.skin === 'hand' && !r.ok);
    applySkin(Store.get(SKIN_KEY, 'illust'), false);   // 저장된 스킨 복원(기본값 ✨ 일러스트)
    buildTheme('farm');
    clearField();
    resetPlayer(true);
    S.state = 'title';
    S.ready = true;
  });
}

// ---------------------------------------------------------------- 디버그/테스트 API
window.__game = {
  version: '1.2.0',
  get ready() { return S.ready; },
  get state() { return S.state; },
  get skin() { return S.skin; },
  get skinPref() { return skinPref; },
  setSkin(p) { applySkin(p, true); return S.skin; },
  toggleSkin,
  get bgm() { return Sound.bgm; },
  Sound,
  S, P, items, enemies, pBullets, eBullets, particles,
  get touch() { return { left: touch.left, right: touch.right, fire: touch.fire, jump: touch.jump, onion: touch.onion }; },
  get keys() { return { left: keys.left, right: keys.right, shoot: keys.shoot }; },
  start() { startGame(); },
  restart() { restartGame(); },
  pause() { togglePause(); },
  toTitle() { toTitle(); },
  setTouch(v) { S.showTouch = !!v; },
  spawnItem(kind, dx, dy, floating) {
    return spawnItem(kind, P.x + (dx == null ? 30 : dx), (dy == null ? -90 : GROUND_Y - dy), floating !== false);
  },
  spawnEnemy(type, dx, dy) {
    return spawnEnemy(type, clamp(P.x + (dx == null ? 320 : dx), 20, S.stage.length - 20), dy == null ? null : dy);
  },
  spawnBoss() { spawnBoss(S.stage.bossType); },
  giveMuscle() { startMuscle(); },
  giveGauge() { P.gauge = P.gaugeMax; },
  setPlayerX(x) { P.x = x; S.camX = clamp(x - 400, 0, S.stage.length - VW); },
  hurt() { hurtPlayer(); },
  setInv(v) { P.inv = v; },
  skipStage() { if (S.state === 'playing') stageCleared(); },
  forceBossDie() { if (S.boss) damageEnemy(S.boss, 99999, P.x, 'debug'); }
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

})();
