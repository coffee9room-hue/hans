// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · bots.js — 로봇 생존자 12명 (v2.0 카툰 빌보드 Sprite, FSM)
// 상태 우선순위: 자기장 탈출 > 교전 > 수색 이동 · 화면 밖 봇 추상 결투(연출 감독)
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { CFG, WEAPONS, ARMOR, BOT_NAMES, BOT_COLORS, PLAYER_NAME } from './data.js';

const DEG = Math.PI / 180;
// 봇 카툰 빌보드 — 캔버스 480×640, 월드 높이 2.0m (발바닥 = 스프라이트 하단)
const BOT_SPRITE = { w: 480, h: 640, worldH: 2.0 };
const BOT_WHITE = new THREE.Color(0xffffff);

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class Bots {
  constructor(g) {
    this.g = g;
    this.list = [];
    this.rush = false;
    this.directorT = 0;
    this._buildInstances();
  }

  _buildInstances() {
    const g = this.g;
    const loader = new THREE.TextureLoader();
    this._tex = { fi: null, ff: null, bi: null };
    const files = { fi: 'bot_front_idle', ff: 'bot_front_fire', bi: 'bot_back_idle' };
    for (const k of Object.keys(files)) {
      loader.load('./assets/sprites/' + files[k] + '.webp', (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
        this._tex[k] = tex;
        for (const rec of this.sprites) {
          if (rec && rec.mats[k].map !== tex) { rec.mats[k].map = tex; rec.mats[k].needsUpdate = true; }
        }
      });
    }
    // 바닥 블롭 그림자 — InstancedMesh 1개(드로우콜 1)
    const shadow = new THREE.PlaneGeometry(1.25, 1.25); shadow.rotateX(-Math.PI / 2); shadow.translate(0, 0.025, 0);
    this.mShadow = new THREE.InstancedMesh(shadow, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }), CFG.BOT_COUNT);
    this.mShadow.frustumCulled = false;
    g.scene.add(this.mShadow);
    this.dummy = new THREE.Object3D();

    // 봇 12명 — Sprite 12개(텍스처 3종 공유, 드로우콜 12) · 피격/발사 포즈 전환용 머티리얼 3종은 봇별 1세트
    this.sprites = [];
    for (let i = 0; i < CFG.BOT_COUNT; i++) {
      const mkMat = (k) => {
        const m = new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.04, depthWrite: true });
        m.color.copy(BOT_WHITE);
        if (this._tex[k]) { m.map = this._tex[k]; m.needsUpdate = true; }
        return m;
      };
      const mats = { fi: mkMat('fi'), ff: mkMat('ff'), bi: mkMat('bi') };
      const sp = new THREE.Sprite(mats.fi);
      sp.visible = false;
      sp.scale.set(BOT_SPRITE.worldH * BOT_SPRITE.w / BOT_SPRITE.h, BOT_SPRITE.worldH, 1);
      g.scene.add(sp);
      this.sprites.push({ sprite: sp, mats });
    }
  }

  reset() {
    const g = this.g;
    this.rush = false;
    this.directorT = 0;
    this.list.length = 0;
    const rng = (() => { let a = 9137; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
    const p0 = CFG.SPAWN;
    const weaponsPool = ['ar', 'ar', 'ar', 'ar', 'smg', 'smg', 'smg', 'smg', 'shotgun', 'shotgun', 'shotgun', 'ar'];
    for (let i = 0; i < CFG.BOT_COUNT; i++) {
      let sx = 0, sz = 0, ok = false;
      for (let t = 0; t < 200 && !ok; t++) {
        const a = rng() * Math.PI * 2, r = 26 + rng() * 24;
        sx = Math.cos(a) * r; sz = Math.sin(a) * r - 4;
        if (Math.hypot(sx - p0.x, sz - p0.z) < CFG.BOT_MIN_SPAWN_DIST) continue;
        if (Math.abs(sx) > 92 || Math.abs(sz) > 92) continue;
        if (g.world.circleBlocked(sx, sz, 1.2)) continue;
        ok = true;
      }
      const wid = weaponsPool[i % weaponsPool.length];
      const vLv = i % 5 === 0 ? 2 : (i % 2 === 0 ? 1 : 0);
      const hLv = i % 3 === 0 ? 2 : 1;
      const b = {
        id: i, name: BOT_NAMES[i % BOT_NAMES.length], colorHex: BOT_COLORS[i % BOT_COLORS.length],
        pos: { x: sx, y: 0, z: sz }, yaw: Math.atan2(-(p0.x - sx), -(p0.z - sz)),
        hp: 100, vestLv: vLv, helmetLv: hLv, shield: vLv ? ARMOR[vLv].shield : 0,
        weapon: wid, mag: WEAPONS[wid].mag, reloadT: 0, fireCd: 0,
        alive: true, mode: 'roam', target: null, seen: null, seenT: 0, reactionT: 0,
        burstLeft: CFG.BOT_BURST, burstPause: 0, firstShotMiss: true,
        path: null, pathIdx: 0, repathT: 0, goal: null,
        waypoint: null, thinkT: rng() * 0.25, senseT: rng() * 0.12,
        speed: 3.2 + rng() * 0.9, strafeDir: rng() < 0.5 ? -1 : 1, strafeT: 0,
        stuckCheckT: 1.0, lastX: sx, lastZ: sz, stuckCount: 0, failCount: 0,
        investigate: null, alertT: 0, outT: 0, lastShotT: -99, zoneAcc: 0,
        distToPlayer: 99, _spd: 0, _tint: null, _rec: null,
      };
      // 봇별 색 틴트(아주 옅게) + 전용 카툰 스프라이트 연결
      b._tint = new THREE.Color(b.colorHex).lerp(BOT_WHITE, 0.86);
      const rec = this.sprites[i];
      if (rec) {
        b._rec = rec;
        for (const k of ['fi', 'ff', 'bi']) {
          rec.mats[k].color.copy(b._tint);
          if (this._tex[k] && !rec.mats[k].map) { rec.mats[k].map = this._tex[k]; rec.mats[k].needsUpdate = true; }
        }
        rec.sprite.visible = false;
      }
      this.list.push(b);
    }
    this.list.forEach((b) => this._planRoam(b));
    this._syncSprites(0, true);
  }

  aliveList() { return this.list.filter((b) => b.alive); }
  aliveCount() { let n = 0; for (const b of this.list) if (b.alive) n++; return n; }

  _planRoam(b) {
    const g = this.g, safe = g.zone.safe;
    const p = g.nav.randomFreeNear(safe.x, safe.z, 0, Math.max(4, safe.r * 0.8), Math.random);
    b.waypoint = p;
    b.goal = p;
    b.path = g.nav.findPath(b.pos.x, b.pos.z, p.x, p.z);
    b.pathIdx = 0; b.repathT = 2.5 + Math.random() * 2.5;
  }

  _setPathTo(b, x, z) {
    const p = this.g.nav.findPath(b.pos.x, b.pos.z, x, z);
    if (p && p.length) { b.path = p; b.pathIdx = 0; }
    b.goal = { x, z };
  }

  // 시야 판정(8Hz) — 가시 AABB 목록으로 LOS 검사
  _sense(b) {
    const g = this.g, p = g.player;
    let best = null, bestD = CFG.BOT_VISION_M;
    const consider = (cand, isPlayer) => {
      if (isPlayer) {
        if (!p.alive) return;
        if (!this.rush && g.time < CFG.FIRST_SAFE_TIME) return;
      } else if (!cand.alive) return;
      const dx = cand.pos.x - b.pos.x, dz = cand.pos.z - b.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > CFG.BOT_VISION_M) return;
      // 시야각(전방 110°, 근접 6m는 360°)
      const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
      const cos = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
      if (d > 6 && cos < Math.cos((CFG.BOT_VISION_DEG / 2) * DEG)) return;
      if (g.world.losBlocked(b.pos.x, b.pos.z, cand.pos.x, cand.pos.z)) return;
      if (d < bestD) { bestD = d; best = cand; }
    };
    consider(p, true);
    for (const o of this.list) { if (o !== b && o.alive) consider(o, false); }
    b.seen = best;
    if (best) {
      const key = best === p ? 'player' : best.id;
      if (b.target !== key) {
        b.target = key; b.reactionT = CFG.BOT_REACT * (0.7 + Math.random() * 0.7);
        b.burstLeft = CFG.BOT_BURST; b.burstPause = 0; b.firstShotMiss = true;
      }
      b.alertT = 3.0;
    } else if (b.alertT > 0) {
      b.alertT -= 0.125;
      if (b.alertT <= 0) b.target = null;
    } else b.target = null;
  }

  _targetObj(b) {
    if (!b.target) return null;
    if (b.target === 'player') return this.g.player.alive ? this.g.player : null;
    const o = this.list[b.target];
    return (o && o.alive) ? o : null;
  }

  // 판단(4Hz)
  _think(b) {
    const g = this.g, zone = g.zone, p = g.player;
    const target = this._targetObj(b);
    const outNow = zone.isOutside(b.pos.x, b.pos.z);
    const willBeOut = zone.state === 'shrink' && zone.isOutsideSafe(b.pos.x, b.pos.z, 2.0);
    if (outNow || willBeOut || zone.done) { b.mode = 'zone'; return; }
    if (target) {
      // 플레이어를 동시에 쏘는 봇 최대 2명
      if (target === p) {
        let attackers = 0;
        for (const o of this.list) { if (o.alive && o !== b && o.target === 'player' && o.seen === p) attackers++; }
        if (attackers >= CFG.BOT_MAX_ATTACKERS && !this.rush) {
          b.mode = 'roam';
          if (!b.waypoint) this._planRoam(b);
          return;
        }
      }
      b.mode = 'combat';
      return;
    }
    // 조사: 총소리 방향
    if (b.investigate && b.investigate.t > 0) {
      b.mode = 'roam'; b.goal = b.investigate;
      if (b.repathT <= 0) { this._setPathTo(b, b.investigate.x, b.investigate.z); b.repathT = 2.0; }
      return;
    }
    b.mode = 'roam';
    if (!b.waypoint || Math.hypot(b.waypoint.x - b.pos.x, b.waypoint.z - b.pos.z) < 1.8) { this._planRoam(b); return; }
    const cur = b.path && b.path[b.pathIdx];
    if (!cur) { this._setPathTo(b, b.waypoint.x, b.waypoint.z); b.repathT = 3 + Math.random() * 2; }
  }

  _combat(b, dt) {
    const g = this.g, p = g.player;
    const target = this._targetObj(b);
    if (!target) return;
    const tp = target === p ? { x: p.pos.x, y: p.pos.y, z: p.pos.z } : { x: target.pos.x, y: 0, z: target.pos.z };
    const dx = tp.x - b.pos.x, dz = tp.z - b.pos.z;
    const dist = Math.hypot(dx, dz);
    // 타깃 방향으로 회전
    const wantYaw = Math.atan2(-dx, -dz);
    const dy = wrapAngle(wantYaw - b.yaw);
    b.yaw += Math.max(-7 * dt, Math.min(7 * dt, dy));
    if (Math.abs(dy) > 0.25) return;
    if (b.reactionT > 0) { b.reactionT -= dt; return; }
    if (b.reloadT > 0) { b.reloadT -= dt; return; }
    if (b.fireCd > 0) { b.fireCd -= dt; return; }
    if (b.burstPause > 0) { b.burstPause -= dt; return; }
    const def = WEAPONS[b.weapon];
    if (b.mag <= 0) { b.reloadT = def.reload; b.mag = def.mag; return; }
    b.mag--; b.fireCd = 1 / def.rate; b.burstLeft--; b.lastShotT = g.time;
    if (b.burstLeft <= 0) { b.burstLeft = CFG.BOT_BURST; b.burstPause = b.weapon === 'smg' ? 0.6 : 0.8; }
    const muzzle = { x: b.pos.x - Math.sin(b.yaw) * 0.55, y: 1.35, z: b.pos.z - Math.cos(b.yaw) * 0.55 };
    const accBase = dist <= 20 ? CFG.BOT_ACC_20 : Math.max(0.08, CFG.BOT_ACC_20 - ((dist - 20) / 30) * (CFG.BOT_ACC_20 - CFG.BOT_ACC_50));
    const vsBot = target !== p;
    let hit = Math.random() < (vsBot ? accBase * 0.45 : accBase);
    if (target === p) {
      if (b.firstShotMiss) { hit = false; b.firstShotMiss = false; }
      // 플레이어가 먼 거리에서 빠르게 움직이면 잠깐 빗나갈 확률
      if (dist > 30 && Math.random() < 0.25) hit = false;
    } else {
      if (b.firstShotMiss) { hit = false; b.firstShotMiss = false; }
    }
    if (hit) {
      let dmg = def.dmg * (b.weapon === 'shotgun' ? 3 : 1);
      if (target === p) {
        dmg *= CFG.BOT_DMG_TO_PLAYER;
        p.takeDamage(dmg, { x: b.pos.x, y: 1.4, z: b.pos.z }, false);
      } else {
        dmg *= 0.3;
        this.damageBot(target, dmg, false, { x: b.pos.x, y: 1.4, z: b.pos.z }, def, b.name);
      }
    }
    // 트레이서(빗나가면 옆으로 흐르게)
    const ty = target === p ? 1.4 : 1.3;
    let ex = tp.x, ey = ty, ez = tp.z;
    if (!hit) { ex += (Math.random() - 0.5) * 2.2; ey += (Math.random() - 0.5) * 1.1; ez += (Math.random() - 0.5) * 2.2; }
    g.weapons.spawnTracer(muzzle.x, muzzle.y, muzzle.z, ex, ey, ez, b.colorHex);
    if (Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z) < 34 && Math.random() < 0.55) g.audio.play(def.sound);
  }

  _move(b, dt) {
    const g = this.g, p = g.player, zone = g.zone, nav = g.nav;
    let dirX = 0, dirZ = 0, speed = b.speed;
    const target = this._targetObj(b);
    if (b.mode === 'zone') {
      nav.ensureFlow(zone.safe.x, zone.safe.z);
      const f = nav.flowDir(b.pos.x, b.pos.z);
      if (f) { dirX = f.x; dirZ = f.z; }
      else { const dx = zone.safe.x - b.pos.x, dz = zone.safe.z - b.pos.z, l = Math.hypot(dx, dz) || 1; dirX = dx / l; dirZ = dz / l; }
      speed = 4.4;
    } else if (b.mode === 'combat' && target) {
      const tp = target === p ? p.pos : target.pos;
      const dx = tp.x - b.pos.x, dz = tp.z - b.pos.z, dist = Math.hypot(dx, dz) || 1;
      const def = WEAPONS[b.weapon];
      const pref = b.weapon === 'shotgun' ? 6 : b.weapon === 'smg' ? 11 : 17;
      b.strafeT -= dt;
      if (b.strafeT <= 0) { b.strafeT = 1.2 + Math.random() * 1.6; b.strafeDir = Math.random() < 0.5 ? -1 : 1; }
      if (dist > pref + 2) { dirX = dx / dist; dirZ = dz / dist; speed = 3.4; }
      else if (dist < pref - 4) { dirX = -dx / dist; dirZ = -dz / dist; speed = 2.6; }
      else {
        // 좌우 스트레이프
        dirX = (-dz / dist) * b.strafeDir; dirZ = (dx / dist) * b.strafeDir; speed = 2.4;
      }
      // 이동 방향이 벽이면 경로 추종
      if (g.world.circleBlocked(b.pos.x + dirX * 0.9, b.pos.z + dirZ * 0.9, CFG.BOT_RADIUS + 0.15)) {
        if (b.repathT <= 0 || !b.path) { this._setPathTo(b, tp.x, tp.z); b.repathT = 1.2 + Math.random(); }
      } else if (dist > pref + 2 && (b.repathT <= 0 || !b.path)) { this._setPathTo(b, tp.x, tp.z); b.repathT = 1.6 + Math.random(); }
    } else {
      // roam: 경로 추종
      if (b.path && b.pathIdx < b.path.length) {
        const wp = b.path[b.pathIdx];
        const dx = wp.x - b.pos.x, dz = wp.z - b.pos.z, d = Math.hypot(dx, dz);
        if (d < 1.2) b.pathIdx++;
        else { dirX = dx / d; dirZ = dz / d; }
      }
    }
    // 분리(봇끼리 겹치지 않게)
    let sepx = 0, sepz = 0;
    for (const o of this.list) {
      if (o === b || !o.alive) continue;
      const dx = b.pos.x - o.pos.x, dz = b.pos.z - o.pos.z; const d2 = dx * dx + dz * dz;
      if (d2 < 1.44 && d2 > 1e-4) { const d = Math.sqrt(d2); sepx += dx / d; sepz += dz / d; }
    }
    dirX += sepx * 0.5; dirZ += sepz * 0.5;
    const dl = Math.hypot(dirX, dirZ);
    if (dl > 1) { dirX /= dl; dirZ /= dl; }

    if (dl > 0.01) {
      const beforeX = b.pos.x, beforeZ = b.pos.z;
      b.pos.x += dirX * speed * dt; b.pos.z += dirZ * speed * dt;
      g.world.resolveCircle(b.pos, CFG.BOT_RADIUS, 0);
      // 막혔으면 재경로
      const moved = Math.hypot(b.pos.x - beforeX, b.pos.z - beforeZ);
      if (moved < speed * dt * 0.35 && b.mode !== 'zone') {
        if (b.repathT <= 0.2) b.repathT = 0;
        if (b.mode === 'roam') { b.waypoint = null; b.path = null; }
        else if (b.mode === 'combat' && target) { const tp = target === p ? p.pos : target.pos; this._setPathTo(b, tp.x, tp.z); b.repathT = 1.5; }
      }
      // 이동 방향으로 몸 회전(교전 중엔 타깃을 바라봄)
      if (b.mode !== 'combat') {
        const want = Math.atan2(-dirX, -dirZ);
        const dyaw = wrapAngle(want - b.yaw);
        b.yaw += Math.max(-6 * dt, Math.min(6 * dt, dyaw));
      }
    }

    // 끼임 감지(1초마다)
    b.stuckCheckT -= dt;
    if (b.stuckCheckT <= 0) {
      b.stuckCheckT = 1.0;
      const moved = Math.hypot(b.pos.x - b.lastX, b.pos.z - b.lastZ);
      if (moved < 0.35 && b.mode !== 'combat') {
        b.stuckCount++;
        if (b.stuckCount >= 3) {
          b.stuckCount = 0; b.failCount++;
          b.path = null; b.waypoint = null; b.repathT = 0;
          if (b.failCount >= 2) {
            b.failCount = 0;
            const dP = Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z);
            if (dP > 32) {
              // 화면 밖: 가까운 안전 지점으로 조용히 이동
              const np = nav.randomFreeNear(zone.safe.x, zone.safe.z, 0, Math.max(3, zone.safe.r * 0.7), Math.random);
              b.pos.x = np.x; b.pos.z = np.z; b.lastX = np.x; b.lastZ = np.z;
            }
          }
        }
      } else b.stuckCount = 0;
      b.lastX = b.pos.x; b.lastZ = b.pos.z;
    }
  }

  // ── 피해/아웃 ──────────────────────────────────────────
  damageBot(bot, dmg, byPlayer, srcPos, def, killerName) {
    if (!bot || !bot.alive || dmg <= 0) return false;
    let d = dmg;
    if (byPlayer) this.g.dmgDealt = (this.g.dmgDealt || 0) + dmg;
    if (bot.helmetLv) d *= (1 - ARMOR[bot.helmetLv].helmet);
    if (bot.shield > 0) {
      const ab = Math.min(bot.shield, d); bot.shield -= ab; d -= ab;
      if (bot.shield < 0.01) bot.shield = 0;
    }
    bot.hp -= d;
    bot.hitT = this.g.time;
    if (byPlayer) bot.firstShotMiss = false;
    if (srcPos) { bot.investigate = { x: srcPos.x, z: srcPos.z, t: byPlayer ? 4 : (bot.investigate ? bot.investigate.t : 0) }; }
    if (bot.hp <= 0) { this._kill(bot, byPlayer, killerName); return true; }
    return false;
  }

  _kill(bot, byPlayer, killerName) {
    const g = this.g;
    bot.alive = false; bot.hp = 0;
    const p = g.player;
    g.weapons.spawnBurst(bot.pos.x, 1.1, bot.pos.z, bot.colorHex, 26, 5, 0.6);
    g.weapons.spawnBurst(bot.pos.x, 1.6, bot.pos.z, 0x9fe9ff, 14, 3.5, 0.5);
    // 루팅 큐브 드롭
    const drops = [];
    if (Math.random() < 0.55) drops.push({ kind: 'ammo', ammo: 'cell', n: 30 });
    if (Math.random() < 0.3) drops.push({ kind: 'heal', id: 'bandage', n: 1 });
    if (Math.random() < 0.22) drops.push({ kind: 'heal', id: 'medkit', n: 1 });
    if (Math.random() < 0.16) drops.push({ kind: 'grenade', n: 1 });
    if (Math.random() < 0.2) drops.push({ kind: 'weapon', id: bot.weapon });
    drops.forEach((d, i) => {
      const a = Math.random() * 6.28, r = 0.4 + i * 0.35;
      let px = bot.pos.x + Math.cos(a) * r, pz = bot.pos.z + Math.sin(a) * r;
      if (g.world.circleBlocked(px, pz, 0.4)) { px = bot.pos.x; pz = bot.pos.z; }
      g.items.addItem(d, px, pz, 0.55, 0);
    });
    if (byPlayer) {
      p.kills++;
      g.ui.killFeed(PLAYER_NAME + ' ⚡ ' + bot.name + ' 제거', '#ffe14d');
      g.audio.play('kill');
    } else if (killerName) {
      g.ui.killFeed(killerName + ' ⚡ ' + bot.name + ' 제거', '#9fb8d8');
    } else {
      g.ui.killFeed(bot.name + ' ⚡ 자기장 이탈', '#8fd6ff');
    }
  }

  // 화면에 보이는지(플레이어 시점 기준)
  _visibleToPlayer(b, p) {
    const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 58) return false;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    if (d > 3 && (dx * fx + dz * fz) / d < 0.35) return false;
    return !this.g.world.losBlocked(p.pos.x, p.pos.z, b.pos.x, b.pos.z);
  }

  _curveTarget(t) {
    const C = CFG.CURVE;
    if (t <= C[0][0]) return C[0][1];
    for (let i = 1; i < C.length; i++) {
      if (t <= C[i][0]) {
        const [t0, v0] = C[i - 1], [t1, v1] = C[i];
        return v0 + (v1 - v0) * (t - t0) / (t1 - t0);
      }
    }
    return 2; // 6:00 이후 플레이어 + 1명
  }

  // 연출 감독: 화면 밖 봇끼리 추상 결투로 생존자 곡선을 따라감
  _director(dt) {
    const g = this.g, p = g.player;
    this.directorT -= dt;
    if (this.directorT > 0) return;
    this.directorT = 1.1;
    const bots = this.aliveList();
    if (bots.length <= 1) return;
    const aliveTotal = bots.length + (p.alive ? 1 : 0);
    const want = Math.ceil(this._curveTarget(g.time));
    if (aliveTotal <= want) return;
    // 화면 밖(또는 등 뒤·시야 밖) 봇 2명 고르기
    const hidden = bots.filter((b) => !this._visibleToPlayer(b, p) && Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) > 18);
    if (hidden.length < 2) return;
    // 무작위 두 명 — 한 명 아웃
    hidden.sort(() => Math.random() - 0.5);
    const loser = hidden[0], winner = hidden[1];
    // 체력 높은 쪽이 이길 확률 높게
    const loseP = winner.hp >= loser.hp ? 0.35 : 0.65;
    if (Math.random() > loseP) { loser.hp = Math.max(20, loser.hp * 0.6); return; }
    this._kill(loser, false, winner.name);
  }

  update(dt) {
    const g = this.g, p = g.player, zone = g.zone;
    if (g.time >= CFG.HARD_CAP && !this.rush) {
      this.rush = true;
      for (const b of this.list) if (b.alive) b.shield = 0;
      g.ui.killFeed('⏰ 최종 결전! 남은 로봇이 돌진합니다', '#ff8a9c');
      g.audio.play('zone');
    }
    const botsAlive = this.aliveCount();
    for (const b of this.list) {
      if (!b.alive) continue;
      const dp = Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z);
      b.distToPlayer = dp;
      // 자기장 피해(마지막 생존자는 자기장으로 아웃되지 않게)
      if (zone.isOutside(b.pos.x, b.pos.z) && !zone.done) {
        if (!(botsAlive === 1)) {
          b.hp -= zone.dps * dt;
          if (b.hp <= 0) { this._kill(b, false, null); continue; }
        }
      } else if (zone.done && zone.isOutside(b.pos.x, b.pos.z)) {
        if (!(botsAlive === 1)) {
          b.hp -= zone.dps * dt;
          if (b.hp <= 0) { this._kill(b, false, null); continue; }
        }
      }
      // 하드 캡 돌진: 플레이어로 직행
      if (this.rush) { b.target = 'player'; b.alertT = 5; }
      // 타이머
      if (b.repathT > 0) b.repathT -= dt;
      if (b.investigate && b.investigate.t > 0) b.investigate.t -= dt;
      // 원거리 봇은 판단 빈도 낮춤
      const farLod = dp > 60;
      b.senseT -= dt;
      if (b.senseT <= 0) { b.senseT = farLod ? 0.5 : (0.125 + Math.random() * 0.03); this._sense(b); }
      b.thinkT -= dt;
      if (b.thinkT <= 0) { b.thinkT = farLod ? 0.5 : (0.25 + Math.random() * 0.05); this._think(b); }
      const px0 = b.pos.x, pz0 = b.pos.z;
      this._move(b, dt);
      b._spd = dt > 0 ? Math.hypot(b.pos.x - px0, b.pos.z - pz0) / dt : 0;
      if (b.mode === 'combat') this._combat(b, dt);
    }
    this._director(dt);
    this._syncSprites(dt);
  }

  _syncSprites(dt, force) {
    const d = this.dummy, cam = this.g.camera, t = this.g.time;
    for (let i = 0; i < CFG.BOT_COUNT; i++) {
      const b = this.list[i];
      const rec = this.sprites[i];
      if (!rec) continue;
      const sp = rec.sprite;
      if (!b || !b.alive) {
        sp.visible = false;
        d.position.set(0, -999, 0); d.rotation.set(0, 0, 0); d.scale.set(0.001, 0.001, 0.001); d.updateMatrix();
        this.mShadow.setMatrixAt(i, d.matrix);
        continue;
      }
      // 카메라-봇 벡터와 봇 facing 내적 → 정면 vs 뒷모습
      const cx = cam.position.x - b.pos.x, cz = cam.position.z - b.pos.z;
      const cd = Math.hypot(cx, cz) || 1;
      const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
      const dot = (cx * fx + cz * fz) / cd;
      const front = dot > -0.05;
      const firing = front && (t - b.lastShotT) < 0.22;
      const hit = b.hitT != null && (t - b.hitT) < 0.1;
      const key = front ? (firing ? 'ff' : 'fi') : 'bi';
      const mat = rec.mats[key];
      if (!mat.map) { sp.visible = false; }
      else {
        sp.visible = true;
        if (sp.material !== mat) sp.material = mat;
        // 이동 중 살짝 기울임 + 바운스 / 대기 중 미세 호흡
        const moving = b._spd > 0.4;
        const ph = t * 10 + i * 1.9;
        const bnc = moving ? Math.abs(Math.sin(ph)) * 0.07 : Math.sin(t * 2 + i) * 0.012;
        const sc = hit ? 1.07 : 1;
        sp.scale.set(BOT_SPRITE.worldH * (BOT_SPRITE.w / BOT_SPRITE.h) * sc, BOT_SPRITE.worldH * sc, 1);
        sp.position.set(b.pos.x, (BOT_SPRITE.worldH * sc) / 2 + bnc, b.pos.z);
        mat.rotation = moving ? Math.sin(ph) * 0.045 : 0;
        // 피격 플래시(시안) vs 기본 틴트
        if (hit) mat.color.copy(b._tint).lerp(new THREE.Color(0x9ff4ff), 0.85);
        else mat.color.copy(b._tint);
      }
      d.position.set(b.pos.x, 0, b.pos.z); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); d.updateMatrix();
      this.mShadow.setMatrixAt(i, d.matrix);
    }
    this.mShadow.instanceMatrix.needsUpdate = true;
  }

  // ── 조준 보조 ──────────────────────────────────────────
  // 감속: 적이 조준선 4° 안(50m·시야 확보)일 때 감도 ×0.55
  aimFriction(player, dx, dy) {
    const g = this.g;
    const cam = g.camera;
    const dir = { x: 0, y: 0, z: 0 }; cam.getWorldDirection(tmpV); dir.x = tmpV.x; dir.y = tmpV.y; dir.z = tmpV.z;
    const t = g.weapons.findAimTarget({ x: cam.position.x, y: cam.position.y, z: cam.position.z }, dir, CFG.AIM_FRICTION_DEG, CFG.AIM_FRICTION_M);
    return t ? CFG.AIM_FRICTION_MULT : 1;
  }

  // 약한 자석: 사격 중 이동·룩 입력이 있을 때만, 6° 안에서 초당 최대 25°
  applyMagnet(dt, firing, movingOrLooking) {
    if (!firing || !movingOrLooking) return;
    const g = this.g, p = g.player;
    const cam = g.camera;
    const origin = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
    const dir = { x: 0, y: 0, z: 0 }; cam.getWorldDirection(tmpV); dir.x = tmpV.x; dir.y = tmpV.y; dir.z = tmpV.z;
    const t = g.weapons.findAimTarget(origin, dir, CFG.AIM_MAGNET_DEG, 50);
    if (!t) return;
    const tx = t.pos.x - origin.x, ty = (t.pos.y + 1.15) - origin.y, tz = t.pos.z - origin.z;
    const ang = Math.acos(Math.max(-1, Math.min(1, (tx * dir.x + ty * dir.y + tz * dir.z) / (Math.hypot(tx, ty, tz) || 1))));
    const factor = 1 - ang / (CFG.AIM_MAGNET_DEG * DEG);
    const maxStep = CFG.AIM_MAGNET_DEG_PER_S * DEG * dt * Math.max(0, factor);
    const wantYaw = Math.atan2(-tx, -tz);
    const wantPitch = Math.atan2(ty, Math.hypot(tx, tz));
    const dyaw = wrapAngle(wantYaw - p.yaw), dpitch = wantPitch - p.pitch;
    p.yaw += Math.max(-maxStep, Math.min(maxStep, dyaw));
    p.pitch += Math.max(-maxStep, Math.min(maxStep, dpitch));
    const lim = CFG.PITCH_LIMIT * DEG;
    p.pitch = Math.max(-lim, Math.min(lim, p.pitch));
  }
}

const tmpV = new THREE.Vector3();
