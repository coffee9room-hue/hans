// ─────────────────────────────────────────────────────────────
// 사이버 아레나 (Cyber Arena) v2.0 — main.js
// 상태 전환: title → cutscene(7초·스킵) → play → result
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { CFG, WEAPONS, ARMOR, HEALS, PLAYER_NAME, GAME_TITLE } from './data.js';
import { buildWorld } from './world.js';
import { buildNav } from './nav.js';
import { Zone } from './zone.js';
import { Player } from './player.js';
import { CamCtl } from './camera.js';
import { Input } from './input.js';
import { Weapons } from './weapons.js';
import { Items } from './items.js';
import { Bots } from './bots.js';
import { UI } from './ui.js';
import { AudioFX } from './audio.js';
import { Renderer } from './renderer.js';
import { Loop } from './loop.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
const app = document.getElementById('app');

// ── 터치 UI 감지 ──
const touchMode = params.get('touch') === '1' || (params.get('touch') !== '0' && (('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0 || window.innerWidth < 900));
document.body.classList.toggle('touch', touchMode);

// ── 기록 ──
function loadRecords() {
  try {
    const r = JSON.parse(localStorage.getItem(CFG.STORAGE_KEY) || '{}');
    return { best: r.best || 0, wins: r.wins || 0, kills: r.kills || 0, played: r.played || 0, muted: !!r.muted };
  } catch (e) { return { best: 0, wins: 0, kills: 0, played: 0, muted: false }; }
}
function saveRecords(rec) {
  try { localStorage.setItem(CFG.STORAGE_KEY, JSON.stringify(rec)); } catch (e) {}
}

// ── 게임 객체 ──
const g = {
  state: 'title', time: 0, cutT: 0, dmgDealt: 0, records: loadRecords(),
  audio: AudioFX,
};
window.__ca = { g };

g.renderer = new Renderer(canvas);
g.scene = new THREE.Scene();
g.camera = new THREE.PerspectiveCamera(CFG.TPS.fov, window.innerWidth / window.innerHeight, 0.05, 220);
g.camera.position.set(0, 3, 34); g.camera.lookAt(0, 1.4, 24);
g.world = buildWorld(g.scene);
g.nav = buildNav(g.world);
g.zone = new Zone(g.scene);
g.player = new Player(g);
g.cam = new CamCtl(g);
g.items = new Items(g);
g.bots = new Bots(g);
g.weapons = new Weapons(g);
g.ui = new UI(g);
g.input = new Input(canvas);
g.renderer.onResize = (w, h) => { g.camera.aspect = w / h; g.camera.updateProjectionMatrix(); };

AudioFX.setMuted(!!g.records.muted);
g.ui.setMuteIcon(AudioFX.isMuted());

// ── 상태 전환 ──
function resetMatch() {
  g.time = 0; g.dmgDealt = 0; g.matchOver = false; g.zoneWarnT = 0; g.zoneDpsAcc = 0;
  g.player.reset();
  g.bots.reset();
  g.items.reset();
  g.zone.reset();
  g.weapons.prevFiring = false;
  g.weapons.refreshModels();
  g.ui.reset();
  g.input.reset();
  g.cam.update(0.016);
}

function startFromTitle() {
  if (g.state !== 'title') return;
  AudioFX.resume();
  AudioFX.init();
  resetMatch();
  g.state = 'cutscene'; g.cutT = 0;
  g.ui.setState('cutscene');
  g.ui.cutsceneTick(0);
  g.audio.play('click');
}

function skipCutscene() {
  if (g.state === 'cutscene' && g.cutT >= 1.0) enterPlay();
}

function enterPlay() {
  if (g.state === 'play') return;
  g.state = 'play';
  g.ui.setState('play');
  g.input.setEnabled(true);
  AudioFX.duckBgm(1);
  AudioFX.startBgm();
  g.audio.play('click');
  g.ui.killFeed('전투 시작! 생존자 13명 · 최후의 1인을 노려라!', '#ffe14d');
}

function finishMatch(win) {
  if (g.state !== 'play') return;
  g.state = 'result';
  g.matchOver = true;
  g.input.setEnabled(false);
  const p = g.player;
  const aliveBots = g.bots.aliveCount();
  const stats = {
    win, kills: p.kills, rank: win ? 1 : aliveBots + 1, time: g.time, dmg: Math.round(g.dmgDealt),
  };
  const rec = g.records;
  rec.played = (rec.played || 0) + 1;
  rec.kills = (rec.kills || 0) + p.kills;
  if (win) rec.wins = (rec.wins || 0) + 1;
  if (p.kills > (rec.best || 0)) rec.best = p.kills;
  saveRecords(rec);
  g.ui.setState('result');
  g.ui.showResult(win, stats, rec);
  AudioFX.duckBgm(0.45);
  if (win) g.audio.play('win'); else g.audio.play('lose');
  g.lastResult = stats;
}

g.startFromTitle = startFromTitle;
g.skipCutscene = skipCutscene;
g.enterPlay = enterPlay;
g.onPlayerOut = () => finishMatch(false);
g.onVictory = () => finishMatch(true);
g.restart = () => {
  AudioFX.resume();
  resetMatch();
  enterPlay();
};
g.toggleView = () => {
  const p = g.player;
  if (!p.alive || g.state !== 'play') return;
  p.view = p.view === 'fps' ? 'tps' : 'fps';
  g.audio.play('click');
};
g.toggleMute = () => {
  AudioFX.resume();
  const m = AudioFX.toggleMute();
  g.records.muted = m; saveRecords(g.records);
  g.ui.setMuteIcon(m);
};

function handleAction(a) {
  const p = g.player;
  if (!p.alive) return;
  switch (a) {
    case 'jump': p.tryJump(); break;
    case 'crouch': p.crouch = !p.crouch; break;
    case 'reload': p.startReload(); break;
    case 'slot0': p.switchSlot(0); break;
    case 'slot1': p.switchSlot(1); break;
    case 'view': case 'ads': g.toggleView(); break;
    case 'grenade': g.weapons.throwGrenade(); break;
    case 'heal': {
      const k = p.bestHeal();
      if (k) { p.startHeal(k); g.audio.play('pickup'); }
      else if (p.healT > 0) { /* 사용 중 */ }
      else if (p.hp >= 100) g.ui.toast('체력이 이미 가득해!');
      else g.ui.toast('회복 아이템이 없어!');
      break;
    }
    case 'swap': g.items.swapNearest(p); break;
    case 'mute': g.toggleMute(); break;
    default: break;
  }
}

// ── 시뮬레이션 스텝(고정 1/60초) ───────────────────────────
function step(dt) {
  if (g.paused) return;
  if (g.state === 'cutscene') {
    g.cutT += dt;
    g.ui.cutsceneTick(g.cutT);
    g.cam.update(dt);
    g.world.update(dt);
    if (g.cutT >= 7.0) enterPlay();
    return;
  }
  if (g.state === 'title') return;
  if (g.state === 'result') {
    // 결과 화면에서도 자기장·연출은 은은하게 계속
    g.zone.update(dt);
    g.world.update(dt);
    return;
  }
  // ── play ──
  g.time += dt;
  const p = g.player;
  const ev = g.zone.drainEvents();
  g.zone.update(dt);
  for (const e of ev) {
    if (e.type === 'shrink') { g.audio.play('zone'); g.ui.killFeed('🔵 자기장이 줄어듭니다! (' + g.zone.phase + '페이즈)', '#7fe3ff'); }
    else if (e.type === 'phase') { g.ui.killFeed('🛡️ 새 안전지대 공개!', '#8affea'); }
    else if (e.type === 'final') { g.ui.killFeed('⚡ 최종 자기장!', '#ff8a9c'); }
  }
  const ctrl = g.input.poll(dt);
  const acts = g.input.consumeActions();
  if (acts) for (const a of acts) handleAction(a);
  p.update(dt, ctrl);
  g.bots.update(dt);
  g.items.update(dt);
  if (p.alive) g.items.autoLoot(p);
  g.weapons.update(dt, ctrl);
  // 약한 자석(사격 중 이동·룩 입력 시)
  const movingOrLooking = Math.hypot(ctrl.mx, ctrl.my) > 0.1 || Math.abs(ctrl.dx) > 0.5 || Math.abs(ctrl.dy) > 0.5;
  g.bots.applyMagnet(dt, ctrl.firing, movingOrLooking);
  // 자기장 피해(실드 무시)
  if (p.alive && g.zone.isOutside(p.pos.x, p.pos.z)) {
    p.takeDamage(g.zone.dps * dt, null, true);
  }
  g.cam.update(dt);
  g.world.update(dt);
  g.ui.update(dt);
  if (p.alive && g.bots.aliveCount() === 0) g.onVictory();
}

// ── 타이틀 카메라(네온 도심 한 바퀴) ───────────────────────
let titleT = 0;
function titleTick(dt) {
  titleT += dt;
  const cam = g.camera;
  cam.fov = 55; cam.updateProjectionMatrix();
  cam.position.set(Math.sin(titleT * 0.12) * 26, 15 + Math.sin(titleT * 0.2) * 2, 46 + Math.cos(titleT * 0.12) * 8);
  cam.lookAt(0, 2.5, -6);
}
function frame(dt) {
  if (g.state === 'title') titleTick(dt);
  g.renderer.render(g.scene, g.camera);
  g.renderer.adapt(dt);
}

g.step = step;
const loop = new Loop(step, frame);
g.loop = loop;

// ── 초기 상태 ──
resetMatch();
g.ui.setState('title');
g.ui.updateBestDisplay();
g.input.setEnabled(false);
app.classList.add('ready');
loop.start();

// 타이틀에서 Enter/Space 로도 시작
window.addEventListener('keydown', (e) => {
  if (g.state === 'title' && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); startFromTitle(); }
  if (g.state === 'cutscene' && (e.code === 'Escape' || e.code === 'Enter')) skipCutscene();
});
// ?autostart=1 → 타이틀 건너뛰고 바로 컷씬(테스트용)
if (params.get('autostart') === '1') { startFromTitle(); }

// ── 디버그/테스트 API ──────────────────────────────────────
window.__ca = Object.assign(window.__ca || {}, {
  g, step,
  start: () => startFromTitle(),
  skip: () => skipCutscene(),
  enterPlay: () => enterPlay(),
  tick: (seconds) => { const was = g.paused; g.paused = false; let n = Math.max(1, Math.round(seconds * 60)); for (let i = 0; i < n; i++) step(1 / 60); if (g.state === 'play') g.ui.update(1 / 60); g.paused = was; },
  pause: (v) => { g.paused = v !== false; },
  zoneTick: (sec) => { const n = Math.max(1, Math.round(sec / 0.05)); for (let i = 0; i < n; i++) g.zone.update(0.05); },
  cut: (t) => { g.cutT = t; g.ui.cutsceneTick(t); },
  toggleView: () => g.toggleView(),
  setView: (v) => { g.player.view = v === 'fps' ? 'fps' : 'tps'; },
  teleport: (x, z) => { g.player.pos.x = x; g.player.pos.z = z; g.player.pos.y = g.world.groundY(x, z); g.cam.update(0.016); },
  look: (yawDeg, pitchDeg) => { g.player.yaw = yawDeg * Math.PI / 180; g.player.pitch = (pitchDeg || 0) * Math.PI / 180; g.cam.update(0.016); },
  fire: () => g.weapons.tryFire(),
  dropSupply: (x, z) => g.items.dropSupply(x, z),
  damageBot: (i, dmg) => g.bots.damageBot(g.bots.list[i], dmg == null ? 50 : dmg, true, g.player.pos, null),
  killBot: (i) => g.bots.damageBot(g.bots.list[i], 99999, true, g.player.pos, null),
  killAllBots: () => { for (const b of g.bots.list) if (b.alive) g.bots.damageBot(b, 99999, true, g.player.pos, null); },
  win: () => g.onVictory(),
  lose: () => g.player.takeDamage(99999, null, true),
  putBot: (i, x, z) => { const b = g.bots.list[i]; if (b) { b.pos.x = x; b.pos.z = z; } },
  setBotHp: (i, hp) => { const b = g.bots.list[i]; if (b) b.hp = hp; },
  setTime: (t) => { g.time = t; },
  giveWeapon: (slot, id) => { g.player.weapons[slot] = { id, mag: WEAPONS[id].mag }; g.weapons.refreshModels(); },
  giveAmmo: (cell, sniper) => { g.player.ammo.cell = cell; if (sniper != null) g.player.ammo.sniper = sniper; },
  addItem: (def, x, z) => g.items.addItem(def, x, z, 0.55, 0),
  setRecords: (r) => { g.records = Object.assign(g.records, r); saveRecords(g.records); g.ui.updateBestDisplay(); },
  getState: () => {
    const p = g.player;
    return {
      state: g.state, time: g.time, cutT: g.cutT, hp: p.hp, shield: p.shield, kills: p.kills,
      alive: g.bots.aliveCount() + (p.alive ? 1 : 0), botsAlive: g.bots.aliveCount(), pos: { x: p.pos.x, y: p.pos.y, z: p.pos.z },
      yaw: p.yaw, pitch: p.pitch, view: p.view, adsT: p.adsT, crouch: p.crouch, onGround: p.onGround,
      weapon: p.weapon ? p.weapon.id : null, mag: p.weapon ? p.weapon.mag : 0, cur: p.cur,
      weapons: p.weapons.map((w) => w ? w.id : null), ammo: { cell: p.ammo.cell, sniper: p.ammo.sniper },
      heals: Object.assign({}, p.heals), grenades: p.grenades, helmetLv: p.helmetLv, vestLv: p.vestLv, backpackLv: p.backpackLv,
      reloadT: p.reloadT, healT: p.healT, boostT: p.boostT,
      zone: { phase: g.zone.phase, state: g.zone.state, r: g.zone.r, cx: g.zone.cx, cz: g.zone.cz, nextR: g.zone.nextR, nextCx: g.zone.nextCx, nextCz: g.zone.nextCz, done: g.zone.done },
      itemsAlive: g.items.items.filter((i) => i.alive).length, supplies: g.items.supplies.length,
      dmgDealt: g.dmgDealt, colliders: g.world.colliders.length, rush: g.bots.rush,
      records: Object.assign({}, g.records), lastResult: g.lastResult || null, renderScale: g.renderer.scale, fps: loop.fps,
      drawCalls: g.renderer.info().render.calls, triangles: g.renderer.info().render.triangles,
      bots: g.bots.list.map((b) => ({ alive: b.alive, hp: Math.round(b.hp), x: Math.round(b.pos.x), z: Math.round(b.pos.z), mode: b.mode, target: b.target })),
    };
  },
});
