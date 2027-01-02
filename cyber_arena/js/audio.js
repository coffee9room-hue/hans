// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · audio.js — Web Audio 절차 합성 효과음 + Suno BGM
// ─────────────────────────────────────────────────────────────
import { CFG } from './data.js';

let ctx = null;
let master = null;
let noiseBuf = null;
let muted = false;
let bgm = null;
let bgmReady = false;
let bgmPlaying = false;
let bgmDuck = 1.0;

function loadMuted() {
  try {
    const raw = JSON.parse(localStorage.getItem(CFG.STORAGE_KEY) || '{}');
    return !!raw.muted;
  } catch (e) { return false; }
}
muted = loadMuted();

function makeNoise() {
  const len = Math.floor(ctx.sampleRate * 1.0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function init() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  try {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;
    master.connect(ctx.destination);
    noiseBuf = makeNoise();
  } catch (e) { ctx = null; return false; }
  if (!bgm && typeof Audio !== 'undefined') {
    bgm = new Audio('assets/bgm.mp3');
    bgm.loop = true;
    bgm.preload = 'auto';
    bgm.volume = 0.34;
    bgm.addEventListener('canplaythrough', () => { bgmReady = true; });
    bgm.addEventListener('error', () => { bgmReady = false; });
  }
  return true;
}

function resume() {
  if (!init()) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function tone(freq, dur, type, vol, slideTo, delay) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + (delay || 0);
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.03);
}

function noise(dur, filterType, freq, q, vol, delay, slideTo) {
  if (!ctx || muted || !noiseBuf) return;
  const t0 = ctx.currentTime + (delay || 0);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = filterType || 'bandpass';
  f.frequency.setValueAtTime(freq || 1000, t0);
  if (slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  f.Q.value = q || 1;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol || 0.4, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.03);
}

function play(name, opt) {
  if (!ctx) return;
  const o = opt || {};
  switch (name) {
    case 'ar':
      noise(0.085, 'bandpass', 1500, 0.8, 0.42, 0, 500);
      tone(240 + Math.random() * 20, 0.07, 'square', 0.12, 80);
      break;
    case 'smg':
      noise(0.055, 'highpass', 1300, 0.7, 0.32, 0, 600);
      tone(360 + Math.random() * 30, 0.045, 'square', 0.09, 140);
      break;
    case 'shotgun':
      noise(0.24, 'lowpass', 2200, 0.6, 0.62, 0, 180);
      tone(120, 0.2, 'sawtooth', 0.18, 40);
      break;
    case 'sniper':
      noise(0.3, 'highpass', 1800, 0.8, 0.5, 0, 300);
      noise(0.22, 'lowpass', 500, 0.7, 0.5, 0, 90);
      tone(180, 0.25, 'sawtooth', 0.16, 45);
      break;
    case 'hit':
      tone(1250, 0.06, 'triangle', 0.2, 820);
      noise(0.04, 'highpass', 2500, 1, 0.14);
      break;
    case 'shield':
      tone(1700, 0.09, 'triangle', 0.2, 900);
      break;
    case 'kill':
      tone(660, 0.09, 'square', 0.14);
      tone(990, 0.12, 'square', 0.14, null, 0.07);
      break;
    case 'loot':
      tone(880, 0.07, 'sine', 0.15);
      tone(1320, 0.1, 'sine', 0.15, null, 0.055);
      break;
    case 'pickup':
      tone(620, 0.08, 'sine', 0.13, 900);
      break;
    case 'hurt':
      noise(0.12, 'bandpass', 420, 1.2, 0.34);
      tone(170, 0.12, 'sawtooth', 0.14, 70);
      break;
    case 'grenade':
      noise(0.7, 'lowpass', 1200, 0.6, 0.7, 0, 60);
      tone(90, 0.6, 'sine', 0.32, 30);
      break;
    case 'zone':
      tone(740, 0.16, 'square', 0.12);
      tone(560, 0.2, 'square', 0.12, null, 0.18);
      break;
    case 'reload':
      noise(0.05, 'highpass', 2000, 1, 0.2);
      tone(340, 0.05, 'square', 0.08, 220);
      break;
    case 'reloadDone':
      noise(0.05, 'highpass', 2500, 1, 0.2);
      tone(300, 0.08, 'square', 0.1, 520);
      break;
    case 'jump':
      tone(300, 0.12, 'sine', 0.1, 520);
      break;
    case 'click':
      tone(880, 0.04, 'square', 0.07);
      break;
    case 'win': {
      const notes = [523, 659, 784, 1047, 1319];
      notes.forEach((f, i) => {
        tone(f, 0.26, 'square', 0.13, null, i * 0.13);
        tone(f / 2, 0.26, 'triangle', 0.12, null, i * 0.13);
      });
      tone(1047, 0.7, 'square', 0.12, null, 0.72);
      tone(1319, 0.7, 'square', 0.1, null, 0.72);
      break;
    }
    case 'lose': {
      [440, 370, 294, 220].forEach((f, i) => tone(f, 0.3, 'triangle', 0.14, null, i * 0.16));
      break;
    }
    default: break;
  }
}

// ── BGM (Suno: Neon Zone Drop) ──────────────────────────────
function startBgm() {
  init();
  if (!bgm) return;
  bgmPlaying = true;
  applyBgmState();
  const p = bgm.play();
  if (p && p.catch) p.catch(() => {});
}

function pauseBgm() {
  bgmPlaying = false;
  if (bgm && !bgm.paused) { try { bgm.pause(); } catch (e) {} }
}

function setMuted(m) {
  muted = !!m;
  if (master) master.gain.value = muted ? 0 : 0.85;
  if (bgm) bgm.muted = muted;
  try {
    const raw = JSON.parse(localStorage.getItem(CFG.STORAGE_KEY) || '{}');
    raw.muted = muted;
    localStorage.setItem(CFG.STORAGE_KEY, JSON.stringify(raw));
  } catch (e) {}
}

function toggleMute() { setMuted(!muted); return muted; }

function duckBgm(v) { bgmDuck = v; applyBgmState(); }

function applyBgmState() {
  if (!bgm) return;
  bgm.muted = muted;
  bgm.volume = Math.max(0, Math.min(1, 0.34 * bgmDuck));
  if (bgmPlaying && bgm.paused && !document.hidden) {
    const p = bgm.play(); if (p && p.catch) p.catch(() => {});
  }
}

function onVisibility() {
  if (document.hidden) { if (bgm && !bgm.paused) bgm.pause(); }
  else if (bgmPlaying) applyBgmState();
}
document.addEventListener('visibilitychange', onVisibility);

export const AudioFX = {
  init, resume, play, startBgm, pauseBgm, setMuted, toggleMute, duckBgm,
  isMuted: () => muted,
  isBgmPlaying: () => !!(bgm && !bgm.paused && !bgm.ended),
  getBgm: () => bgm,
};
