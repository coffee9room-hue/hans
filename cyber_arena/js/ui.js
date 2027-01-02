// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · ui.js — HUD · 미니맵(원형 레이더) · 킬 피드 · 컷씬 · 결과
// ─────────────────────────────────────────────────────────────
import { CFG, WEAPONS, ARMOR, HEALS, PLAYER_NAME } from './data.js';

const $ = (id) => document.getElementById(id);
const fmtTime = (s) => {
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

export class UI {
  constructor(g) {
    this.g = g;
    this.app = $('app');
    this.el = {
      aliveN: $('aliveN'), killN: $('killN'), helmetLv: $('helmetLv'), btnMute: $('btnMute'),
      zoneInfo: $('zoneInfo'), zonePhase: $('zonePhase'), zoneTimer: $('zoneTimer'), killfeed: $('killfeed'),
      minimap: $('minimap'), crosshair: $('crosshair'), hitmarker: $('hitmarker'),
      zoneWarn: $('zoneWarn'), dmgVignette: $('dmgVignette'), toasts: $('toasts'),
      healBar: $('healBar'), healFill: $('healFill'), healLabel: $('healLabel'), reloadHint: $('reloadHint'),
      swapPrompt: $('swapPrompt'), swapText: $('swapText'),
      slot0: $('slot0'), slot1: $('slot1'), slot0Name: $('slot0Name'), slot0Ammo: $('slot0Ammo'),
      slot1Name: $('slot1Name'), slot1Ammo: $('slot1Ammo'),
      btnHeal: $('btnHeal'), btnGrenade: $('btnGrenade'), healN: $('healN'), grenN: $('grenN'),
      hpBar: $('hpBar'), hpTxt: $('hpTxt'), shieldBar: $('shieldBar'), shieldTxt: $('shieldTxt'),
      cutscene: $('cutscene'), csCaption: $('csCaption'), csSkip: $('csSkip'),
      title: $('title'), bestRec: $('bestRec'), btnStart: $('btnStart'),
      result: $('result'), resTitle: $('resTitle'), resSub: $('resSub'), resStats: $('resStats'), resBest: $('resBest'), btnRetry: $('btnRetry'),
      visorLabel: $('visorLabel'), scopeInfo: $('scopeInfo'),
    };
    this.mmCtx = this.el.minimap.getContext('2d');
    this._buildMapCanvas();
    this.cache = {};
    this.kf = [];
    this.toastList = [];
    this.hitT = 0; this.hitKill = false;
    this.crossT = 0;
    this.dmgUntil = 0;
    this.slowT = 0;
    this.nearWeapon = null;
    this._bindMute();
  }

  _bindMute() {
    this.el.btnMute.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.g.toggleMute(); });
    this.el.csSkip.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.g.skipCutscene(); });
    this.el.btnStart.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.g.startFromTitle(); });
    this.el.btnRetry.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.g.restart(); });
  }

  _buildMapCanvas() {
    const c = document.createElement('canvas'); c.width = 200; c.height = 200;
    const g = c.getContext('2d');
    g.fillStyle = '#0b1a2e'; g.fillRect(0, 0, 200, 200);
    // 도로
    g.fillStyle = '#22395c';
    for (const r of [-62, 0, 62]) { g.fillRect(r + 100 - 5.5, 0, 11, 200); g.fillRect(0, r + 100 - 5.5, 200, 11); }
    // 건물
    for (const b of this.g.world.buildings) {
      const [x, z, w, d] = b;
      g.fillStyle = b[5] === 'store' ? '#4fd3e8' : '#41598c';
      g.fillRect(x + 100 - w / 2, z + 100 - d / 2, w, d);
    }
    // 컨테이너
    g.fillStyle = '#b9834a';
    for (const cd of this.g.world.containers) {
      const [x, z, w0, d0, rot] = cd;
      const w = rot ? d0 : w0, d = rot ? w0 : d0;
      g.fillRect(x + 100 - w / 2, z + 100 - d / 2, w, d);
    }
    // 헬기장
    g.strokeStyle = '#35d6ff'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(CFG.SPAWN.x + 100, CFG.SPAWN.z + 100, 7, 0, Math.PI * 2); g.stroke();
    this.mapCanvas = c;
  }

  setState(s) {
    this.app.dataset.state = s;
    if (s !== 'play') {
      this.app.classList.remove('fps', 'scope');
      // FPS 카툰 총기 오버레이 숨김 (v2.0)
      const fv = $('fpsView'), ff = $('fpsFlash');
      if (fv) fv.style.display = 'none';
      if (ff) ff.classList.remove('on');
      if (this.g.weapons) { this.g.weapons._fpsGunShown = false; this.g.weapons._fpsFlashOn = false; this.g.weapons._fpsGunTransform = ''; }
      if (s === 'title') this.updateBestDisplay();
    }
  }

  updateBestDisplay() {
    const b = this.g.records || { best: 0, wins: 0, kills: 0, played: 0 };
    this.el.bestRec.textContent = '최고 기록 · 최다 킬 ' + (b.best || 0) + ' · 승리 ' + (b.wins || 0) + '회 · 플레이 ' + (b.played || 0) + '판';
  }

  setMuteIcon(muted) {
    this.el.btnMute.textContent = muted ? '🔇' : '🔊';
    this.el.btnMute.title = muted ? '소리 켜기 (M)' : '음소거 (M)';
  }

  reset() {
    this.el.killfeed.innerHTML = ''; this.kf.length = 0;
    this.el.toasts.innerHTML = ''; this.toastList.length = 0;
    this.el.hitmarker.className = '';
    this.el.zoneWarn.classList.remove('on');
    this.el.healBar.classList.remove('on');
    this.el.reloadHint.classList.remove('on');
    this.el.swapPrompt.classList.remove('on');
    this.cache = {};
    this.nearWeapon = null;
  }

  killFeed(text, color) {
    const div = document.createElement('div');
    div.className = 'kf'; div.textContent = text;
    if (color) div.style.borderLeftColor = color;
    this.el.killfeed.appendChild(div);
    this.kf.push({ el: div, until: this.g.time + 5 });
    while (this.kf.length > 4) { const old = this.kf.shift(); old.el.remove(); }
  }

  toast(text) {
    const div = document.createElement('div');
    div.className = 'toast'; div.textContent = text;
    this.el.toasts.appendChild(div);
    this.toastList.push({ el: div, until: this.g.time + 1.8 });
    while (this.toastList.length > 4) { const old = this.toastList.shift(); old.el.remove(); }
  }

  hitMarker(kill) {
    this.hitT = 0.16; this.hitKill = !!kill;
    this.el.hitmarker.className = 'show' + (kill ? ' kill' : '');
  }
  flashCrosshair() { this.crossT = 0.1; }

  hitFrom(srcPos, player) {
    this.dmgUntil = (this.g.time || 0) + 0.32;
  }

  // ── 컷씬 타임라인(7초) ─────────────────────────────────
  cutsceneTick(t) {
    let stage = 0;
    if (t < 2.0) stage = 0;
    else if (t < 3.6) stage = 1;
    else if (t < 4.6) stage = 2;
    else if (t < 6.0) stage = 3;
    else stage = 4;
    const cls = 'stage-' + stage + (t >= 1.0 ? ' skipOn' : '');
    if (this.el.cutscene.className !== cls) this.el.cutscene.className = cls;
    const caps = [
      '평범한(그리고 윙크하는) 사이버 거리 소년, 준영',
      '전술 헬멧 Lv.1 장착! … 치익-딸깍',
      '투명 시안 바이저 하강… 눈은 그대로 보인다!',
      'Lv.1 전술 바이저 부팅 완료! 전투 진입!',
      'DROP!',
    ];
    const cap = caps[stage];
    if (this.cache.cap !== cap) { this.cache.cap = cap; this.el.csCaption.textContent = cap; }
  }

  // ── 결과 ────────────────────────────────────────────────
  showResult(win, stats, records) {
    this.el.result.classList.toggle('lose', !win);
    this.el.resTitle.textContent = win ? 'VICTORY!' : 'OUT';
    this.el.resSub.textContent = win ? '최후의 1인! VICTORY!' : '긴급 탈출… 다음엔 더 잘할 수 있어!';
    const mm = Math.floor(stats.time / 60), ss = String(Math.floor(stats.time % 60)).padStart(2, '0');
    this.el.resStats.innerHTML =
      '<div class="resStat"><b>' + stats.kills + '</b><span>킬</span></div>' +
      '<div class="resStat"><b>' + (stats.rank <= 3 ? '#' + stats.rank : stats.rank + '위') + '</b><span>순위</span></div>' +
      '<div class="resStat"><b>' + mm + ':' + ss + '</b><span>생존 시간</span></div>' +
      '<div class="resStat"><b>' + stats.dmg + '</b><span>가한 피해</span></div>';
    this.el.resBest.textContent = '최고 기록 · 최다 킬 ' + records.best + ' · 승리 ' + records.wins + '회 · 플레이 ' + records.played + '판';
  }

  // ── 매 프레임 HUD 갱신 ─────────────────────────────────
  update(dt) {
    const g = this.g, p = g.player, zone = g.zone, e = this.el;
    this._drawMinimap();

    // 킬 피드/토스트 만료
    while (this.kf.length && g.time >= this.kf[0].until) { const k = this.kf.shift(); k.el.classList.add('out'); setTimeout(() => k.el.remove(), 500); }
    while (this.toastList.length && g.time >= this.toastList[0].until) { const t = this.toastList.shift(); t.el.classList.add('out'); setTimeout(() => t.el.remove(), 400); }

    // 상단
    const alive = g.bots.aliveCount() + (p.alive ? 1 : 0);
    if (this.cache.alive !== alive) { this.cache.alive = alive; e.aliveN.textContent = alive; }
    if (this.cache.kills !== p.kills) { this.cache.kills = p.kills; e.killN.textContent = p.kills; }
    const hTxt = '헬멧 ' + ARMOR[p.helmetLv].name + ' ' + ARMOR[p.helmetLv].mark;
    if (this.cache.helmet !== hTxt) { this.cache.helmet = hTxt; e.helmetLv.textContent = hTxt; e.helmetLv.style.color = ARMOR[p.helmetLv].css; }
    const phTxt = zone.done ? '최종 자기장' : ('페이즈 ' + (zone.phase + 1) + (zone.state === 'shrink' ? ' · 축소 중!' : ' · 대기'));
    if (this.cache.ph !== phTxt) { this.cache.ph = phTxt; e.zonePhase.textContent = phTxt; }
    const tmTxt = zone.done ? '--:--' : fmtTime(zone.stateRemaining());
    if (this.cache.tm !== tmTxt) { this.cache.tm = tmTxt; e.zoneTimer.textContent = tmTxt; }
    e.zoneInfo.classList.toggle('shrink', zone.state === 'shrink' || zone.done);

    // 하단 슬롯
    for (let i = 0; i < 2; i++) {
      const w = p.weapons[i]; const slot = i === 0 ? e.slot0 : e.slot1;
      const nm = i === 0 ? e.slot0Name : e.slot1Name; const am = i === 0 ? e.slot0Ammo : e.slot1Ammo;
      let nameTxt, amTxt;
      if (w) { const def = WEAPONS[w.id]; nameTxt = def.short + ' ' + def.name.slice(0, 4); amTxt = w.mag + ' / ' + (p.ammo[def.ammo] || 0); }
      else { nameTxt = '—'; amTxt = '비어 있음'; }
      const key = 'slot' + i;
      if (this.cache[key] !== nameTxt + amTxt) { this.cache[key] = nameTxt + amTxt; nm.textContent = nameTxt; am.textContent = amTxt; }
      slot.classList.toggle('active', p.cur === i && !!w);
      slot.classList.toggle('empty', !w);
    }
    const healTotal = p.heals.bandage + p.heals.medkit + p.heals.drink;
    if (this.cache.healN !== healTotal) { this.cache.healN = healTotal; e.healN.textContent = healTotal; }
    if (this.cache.grenN !== p.grenades) { this.cache.grenN = p.grenades; e.grenN.textContent = p.grenades; }

    // HP/실드 바
    const hpPct = Math.max(0, Math.min(100, p.hp));
    if (Math.abs((this.cache.hpPct || -1) - hpPct) > 0.4) { this.cache.hpPct = hpPct; e.hpBar.style.width = hpPct + '%'; }
    const hpInt = Math.ceil(p.hp);
    if (this.cache.hpInt !== hpInt) { this.cache.hpInt = hpInt; e.hpTxt.textContent = 'HP ' + hpInt; }
    e.hpBar.parentElement.classList.toggle('low', p.hp < 35);
    const maxSh = p.maxShield;
    const shPct = maxSh > 0 ? Math.max(0, Math.min(100, p.shield / maxSh * 100)) : 0;
    if (Math.abs((this.cache.shPct || -1) - shPct) > 0.4) { this.cache.shPct = shPct; e.shieldBar.style.width = shPct + '%'; }
    const shInt = Math.ceil(p.shield);
    if (this.cache.shInt !== shInt) { this.cache.shInt = shInt; e.shieldTxt.textContent = shInt > 0 ? '실드 ' + shInt : '실드 없음'; }

    // 회복/재장전 진행
    if (p.healT > 0 && p.healKind) {
      e.healBar.classList.add('on');
      e.healFill.style.width = Math.round((1 - p.healT / p.healTotal) * 100) + '%';
      e.healLabel.textContent = HEALS[p.healKind].name + ' 사용 중… ' + p.healT.toFixed(1) + '초';
    } else e.healBar.classList.remove('on');
    if (p.reloadT > 0) {
      e.reloadHint.classList.add('on');
      e.reloadHint.textContent = '재장전 중… ' + p.reloadT.toFixed(1) + '초';
    } else e.reloadHint.classList.remove('on');

    // 교체 프롬프트(가끔만 갱신)
    this.slowT -= dt;
    if (this.slowT <= 0) {
      this.slowT = 0.12;
      let near = null;
      if (g.state === 'play' && p.alive && p.weapons[0] && p.weapons[1]) near = g.items.nearestWeaponItem(p);
      this.nearWeapon = near;
      if (near) {
        const wd = WEAPONS[near.def.id];
        e.swapText.textContent = wd.short + ' · ' + wd.name + ' (E / 교체 버튼)';
        e.swapPrompt.classList.add('on');
      } else e.swapPrompt.classList.remove('on');
    }

    // 자기장 경고
    const out = p.alive && g.state === 'play' && zone.isOutside(p.pos.x, p.pos.z);
    if (this.cache.out !== out) { this.cache.out = out; e.zoneWarn.classList.toggle('on', out); }

    // 시점 클래스
    const isFps = p.view === 'fps' && p.alive && g.state === 'play';
    if (this.cache.fps !== isFps) { this.cache.fps = isFps; this.app.classList.toggle('fps', isFps); }
    const isScope = isFps && p.weaponDef && p.weaponDef.scope && p.adsT > 0.55;
    if (this.cache.scope !== isScope) { this.cache.scope = isScope; this.app.classList.toggle('scope', isScope); }

    // 히트마커/조준선
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) e.hitmarker.className = ''; }
    if (this.crossT > 0) { this.crossT -= dt; e.crosshair.classList.toggle('fire', this.crossT > 0); }

    // 피격 비네트
    let vig = 0;
    if (g.time < this.dmgUntil) vig = 0.9 * (1 - (this.dmgUntil - g.time) / 0.32);
    if (p.alive && p.hp < 28 && g.state === 'play') vig = Math.max(vig, 0.28 + 0.18 * Math.sin(g.time * 7));
    if (Math.abs((this.cache.vig || 0) - vig) > 0.02) { this.cache.vig = vig; e.dmgVignette.style.opacity = vig.toFixed(2); }
  }

  _drawMinimap() {
    const g = this.g, p = g.player, zone = g.zone;
    const ctx = this.mmCtx, C = 150, R = 144;
    const range = 90; const s = R / range;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 300, 300);
    ctx.save();
    ctx.beginPath(); ctx.arc(C, C, R, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#071322'; ctx.fillRect(0, 0, 300, 300);
    ctx.save();
    ctx.translate(C, C);
    ctx.rotate(p.yaw);
    ctx.scale(s, s);
    ctx.translate(-p.pos.x, -p.pos.z);
    ctx.globalAlpha = 0.95;
    ctx.drawImage(this.mapCanvas, -100, -100, 200, 200);
    ctx.globalAlpha = 1;
    // 다음 안전지대(흰/청록 실선)
    ctx.lineWidth = 2.4 / s; ctx.strokeStyle = 'rgba(140,255,235,0.95)';
    ctx.beginPath(); ctx.arc(zone.safe.x, zone.safe.z, Math.max(0.5, zone.safe.r), 0, Math.PI * 2); ctx.stroke();
    // 현재 자기장(파란 점선)
    ctx.lineWidth = 2 / s; ctx.strokeStyle = 'rgba(53,200,255,0.9)';
    ctx.setLineDash([5 / s * 2, 4 / s * 2]);
    ctx.beginPath(); ctx.arc(zone.cx, zone.cz, Math.max(0.5, zone.r), 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    const px = p.pos.x, pz = p.pos.z;
    const cosY = Math.cos(p.yaw), sinY = Math.sin(p.yaw);
    const proj = (wx, wz) => {
      const dx = wx - px, dz = wz - pz;
      const sx = dx * cosY - dz * sinY, sy = dx * sinY + dz * cosY;
      return { x: C + sx * s, y: C + sy * s, d: Math.hypot(dx, dz) };
    };
    // 보급 상자
    for (const sp of g.items.supplies) {
      const q = proj(sp.x, sp.z);
      if (q.d > range) continue;
      ctx.fillStyle = sp.state === 'landed' ? '#ff4f6e' : '#ffa0b2';
      ctx.beginPath(); ctx.moveTo(q.x, q.y - 6); ctx.lineTo(q.x + 6, q.y); ctx.lineTo(q.x, q.y + 6); ctx.lineTo(q.x - 6, q.y); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    // 감지된 봇(총소리 2.5초 이내 · 헬멧 Lv.3은 30m 안 보이는 적)
    for (const b of g.bots.list) {
      if (!b.alive) continue;
      const since = g.time - b.lastShotT;
      const nearVisible = g.time - b.lastShotT < 2.5;
      const lv3 = p.helmetLv >= 3 && b.distToPlayer < 30 && !g.world.losBlocked(px, pz, b.pos.x, b.pos.z);
      if (!nearVisible && !lv3) continue;
      const q = proj(b.pos.x, b.pos.z);
      if (q.d > range || q.d < 1) continue;
      ctx.fillStyle = nearVisible ? '#ff4f6a' : '#ffd23f';
      ctx.beginPath(); ctx.arc(q.x, q.y, 4.6, 0, Math.PI * 2); ctx.fill();
    }
    // 플레이어 화살표(항상 위)
    ctx.fillStyle = '#7ff0ff'; ctx.strokeStyle = '#04121f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(C, C - 11); ctx.lineTo(C + 7.5, C + 8); ctx.lineTo(C, C + 4); ctx.lineTo(C - 7.5, C + 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    // 나침반 N
    const nx = C + Math.sin(p.yaw) * (R - 14), ny = C - Math.cos(p.yaw) * (R - 14);
    ctx.fillStyle = '#ffe14d'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny);
    // 테두리
    ctx.strokeStyle = 'rgba(53,214,255,0.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(C, C, R - 1, 0, Math.PI * 2); ctx.stroke();
  }
}
