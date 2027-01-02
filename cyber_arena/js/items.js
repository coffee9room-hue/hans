// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · items.js — 아이템·자동 루팅(1.5m)·교체·빨간 연기 보급 상자
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { CFG, WEAPONS, ARMOR, HEALS, ITEM_COLORS } from './data.js';

const POOL = 190;
const DEG = Math.PI / 180;

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function itemLabel(def) {
  switch (def.kind) {
    case 'weapon': { const w = WEAPONS[def.id]; return w.short + ' · ' + w.name; }
    case 'ammo': return (def.ammo === 'sniper' ? '저격 셀' : '에너지 셀') + ' ×' + def.n;
    case 'heal': return HEALS[def.id].name;
    case 'armor': return (def.slot === 'helmet' ? '헬멧' : def.slot === 'vest' ? '전술 조끼' : '백팩') + ' ' + ARMOR[def.lv].name + ' ' + ARMOR[def.lv].mark;
    case 'grenade': return '충격 수류탄';
    default: return '아이템';
  }
}

function itemColor(def) {
  switch (def.kind) {
    case 'weapon': return ITEM_COLORS.weapon;
    case 'ammo': return ITEM_COLORS.ammo;
    case 'heal': return HEALS[def.id].color;
    case 'armor': return ARMOR[def.lv].color;
    case 'grenade': return ITEM_COLORS.grenade;
    default: return 0xffffff;
  }
}

function makeSoftTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)');
  grd.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Items {
  constructor(g) {
    this.g = g;
    this.items = [];
    this.nextId = 1;
    this.ignore = new Map();     // id → 다시 줍기 금지 시각
    this.autoT = 0;
    this.supplies = [];
    this.dummy = new THREE.Object3D();
    this.tmpC = new THREE.Color();

    const geo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.inst = new THREE.InstancedMesh(geo, mat, POOL);
    this.inst.frustumCulled = false;
    this.inst.count = POOL;
    g.scene.add(this.inst);
    for (let i = 0; i < POOL; i++) {
      this.dummy.position.set(0, -999, 0); this.dummy.scale.set(0.001, 0.001, 0.001); this.dummy.updateMatrix();
      this.inst.setMatrixAt(i, this.dummy.matrix);
    }

    // 보급 연기 Points (2개 보급 × 22개)
    this.smokeN = 44;
    this.smokePos = new Float32Array(this.smokeN * 3);
    for (let i = 0; i < this.smokeN; i++) this.smokePos[i * 3 + 1] = -999;
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.smokePos, 3));
    this.smokeMat = new THREE.PointsMaterial({ map: makeSoftTex(), color: 0xff6f8a, size: 2.4, transparent: true, opacity: 0.5, depthWrite: false, sizeAttenuation: true });
    this.smoke = new THREE.Points(sg, this.smokeMat);
    this.smoke.frustumCulled = false;
    g.scene.add(this.smoke);
    this.smokeSeeds = [];
    for (let i = 0; i < this.smokeN; i++) this.smokeSeeds.push({ p: Math.random(), a: Math.random() * Math.PI * 2, r: Math.random() * 0.5, sp: 0.6 + Math.random() * 0.7 });
  }

  reset() {
    // 이전 판 보급 상자 3D 객체 제거(재시작 반복 시 누수 방지)
    for (const s of this.supplies) {
      if (s.grp) {
        this.g.scene.remove(s.grp);
        s.grp.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) { if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose()); else o.material.dispose(); }
        });
      }
    }
    this.items.length = 0;
    this.ignore.clear();
    this.supplies.length = 0;
    this.nextId = 1;
    this.autoT = 0;
    this.dropTimes = [CFG.SUPPLY.first, CFG.SUPPLY.times[0], CFG.SUPPLY.times[1]];
    this.dropIdx = 0;
    this._spawnInitial();
  }

  addItem(def, x, z, y, ignoreT) {
    if (this.items.length >= POOL - 4) return null;
    const it = {
      id: this.nextId++, def, x, z, y: (y == null ? 0.55 : y), alive: true, phase: Math.random() * 6.28,
      color: itemColor(def), scale: def.kind === 'weapon' ? 1.05 : 0.82,
    };
    this.items.push(it);
    if (ignoreT && ignoreT > 0) this.ignore.set(it.id, this.g.time + ignoreT);
    return it;
  }

  _spawnInitial() {
    const rng = mulberry32(8512);
    const g = this.g;
    const safePos = () => {
      for (let i = 0; i < 60; i++) {
        const a = rng() * Math.PI * 2, r = 6 + rng() * 44;
        const x = Math.cos(a) * r, z = Math.sin(a) * r - 6;
        if (Math.abs(x) > 62 || Math.abs(z) > 58) continue;
        if (g.world.circleBlocked(x, z, 1.1)) continue;
        // 컨테이너 근처(엄폐물 옆)에 더 자주
        return { x, z };
      }
      return { x: 0, z: 0 };
    };
    const defs = [];
    ['ar', 'ar', 'ar', 'smg', 'smg', 'smg', 'shotgun', 'shotgun', 'shotgun', 'shotgun'].forEach((id) => defs.push({ kind: 'weapon', id }));
    for (let i = 0; i < 12; i++) defs.push({ kind: 'ammo', ammo: 'cell', n: i < 8 ? 30 : 45 });
    for (let i = 0; i < 8; i++) defs.push({ kind: 'heal', id: 'bandage', n: 1 });
    for (let i = 0; i < 3; i++) defs.push({ kind: 'heal', id: 'medkit', n: 1 });
    for (let i = 0; i < 3; i++) defs.push({ kind: 'heal', id: 'drink', n: 1 });
    for (let i = 0; i < 3; i++) defs.push({ kind: 'armor', slot: 'helmet', lv: 1 });
    defs.push({ kind: 'armor', slot: 'helmet', lv: 2 }); defs.push({ kind: 'armor', slot: 'helmet', lv: 2 });
    for (let i = 0; i < 4; i++) defs.push({ kind: 'armor', slot: 'vest', lv: 1 });
    defs.push({ kind: 'armor', slot: 'vest', lv: 2 }); defs.push({ kind: 'armor', slot: 'vest', lv: 2 });
    for (let i = 0; i < 3; i++) defs.push({ kind: 'armor', slot: 'backpack', lv: 1 });
    defs.push({ kind: 'armor', slot: 'backpack', lv: 2 });
    for (let i = 0; i < 4; i++) defs.push({ kind: 'grenade', n: 1 });
    // 셔플
    for (let i = defs.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = defs[i]; defs[i] = defs[j]; defs[j] = t; }
    for (const d of defs) { const pos = safePos(); this.addItem(d, pos.x, pos.z, 0.55, 0); }
  }

  // ── 보급 상자 ───────────────────────────────────────────
  dropSupply(x, z) {
    const g = this.g;
    if (x == null || z == null) {
      const safe = g.zone.safe;
      const p = g.nav.randomFreeNear(safe.x, safe.z, Math.min(4, safe.r * 0.3), Math.max(6, safe.r * 0.75), Math.random);
      x = p.x; z = p.z;
    }
    const grp = new THREE.Group();
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 1.4), new THREE.MeshLambertMaterial({ color: 0xc9283f }));
    grp.add(crate);
    for (const yy of [-0.3, 0.3]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.1, 1.46), new THREE.MeshBasicMaterial({ color: 0x35d6ff }));
      band.position.y = yy; grp.add(band);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.9), new THREE.MeshBasicMaterial({ color: 0xff5d5d }));
    top.position.y = 0.53; grp.add(top);
    const chute = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), new THREE.MeshLambertMaterial({ color: 0xff8a5c, side: THREE.DoubleSide }));
    chute.scale.set(1, 0.55, 1); chute.position.y = 2.5; grp.add(chute);
    grp.position.set(x, CFG.SUPPLY.startY, z);
    g.scene.add(grp);
    const s = { x, z, y: CFG.SUPPLY.startY, chute, grp, state: 'falling', t: 0, smokeT: 0, landed: false };
    this.supplies.push(s);
    g.ui.killFeed('📦 보급 상자 투하!', '#ff8a9c');
    g.audio.play('zone');
    return s;
  }

  _landSupply(s) {
    const g = this.g;
    s.state = 'landed'; s.y = 0.5; s.chute.visible = false; s.t = 0;
    s.grp.position.set(s.x, 0.5, s.z);
    // 스나이퍼 + Lv.3 풀세트 + 구급상자 + 저격 탄 + 에너지 셀 + 수류탄
    const drops = [
      { kind: 'weapon', id: 'sniper' }, { kind: 'ammo', ammo: 'sniper', n: 20 }, { kind: 'ammo', ammo: 'cell', n: 60 },
      { kind: 'armor', slot: 'helmet', lv: 3 }, { kind: 'armor', slot: 'vest', lv: 3 }, { kind: 'heal', id: 'medkit', n: 1 },
      { kind: 'heal', id: 'drink', n: 1 }, { kind: 'grenade', n: 1 }, { kind: 'armor', slot: 'backpack', lv: 2 },
    ];
    const ring = drops.length;
    drops.forEach((d, i) => {
      const a = (i / ring) * Math.PI * 2;
      let px = s.x + Math.cos(a) * 1.15, pz = s.z + Math.sin(a) * 1.15;
      if (g.world.circleBlocked(px, pz, 0.5)) { px = s.x + Math.cos(a) * 0.8; pz = s.z + Math.sin(a) * 0.8; }
      this.addItem(d, px, pz, 0.55, 0);
    });
    g.audio.play('loot');
  }

  // ── 자동 루팅 ───────────────────────────────────────────
  _tryPickup(p, it) {
    const def = it.def, g = this.g;
    switch (def.kind) {
      case 'ammo': {
        const got = p.addAmmo(def.ammo, def.n);
        if (got <= 0) return false;
        def.n -= got;
        if (def.n <= 0) { it.alive = false; g.ui.toast('+' + itemLabel({ kind: 'ammo', ammo: def.ammo, n: got })); }
        else g.ui.toast('+' + itemLabel({ kind: 'ammo', ammo: def.ammo, n: got }));
        return true;
      }
      case 'heal': {
        const got = p.addHeal(def.id, def.n);
        if (got <= 0) return false;
        it.alive = false;
        g.ui.toast('+' + HEALS[def.id].name + ' ×' + got);
        return true;
      }
      case 'grenade': {
        const got = p.addGrenade(def.n);
        if (got <= 0) return false;
        it.alive = false; g.ui.toast('+충격 수류탄');
        return true;
      }
      case 'armor': {
        if (def.slot === 'helmet') {
          if (def.lv > p.helmetLv) { p.equipHelmet(def.lv); it.alive = false; g.ui.toast('헬멧 ' + ARMOR[def.lv].name + ' 장착!'); return true; }
          return false;
        }
        if (def.slot === 'backpack') {
          if (def.lv > p.backpackLv) { p.equipBackpack(def.lv); it.alive = false; g.ui.toast('백팩 ' + ARMOR[def.lv].name + ' 장착!'); return true; }
          return false;
        }
        if (def.slot === 'vest') {
          if (def.lv > p.vestLv) { p.equipVest(def.lv); it.alive = false; g.ui.toast('조끼 ' + ARMOR[def.lv].name + ' 장착! 실드 ' + p.shield); return true; }
          if (def.lv === p.vestLv && p.shield < ARMOR[p.vestLv].shield - 1) { p.shield = ARMOR[p.vestLv].shield; it.alive = false; g.ui.toast('조끼 보충! 실드 ' + p.shield); return true; }
          return false;
        }
        return false;
      }
      case 'weapon': {
        if (p.weapons[0] == null) { p.weapons[0] = { id: def.id, mag: WEAPONS[def.id].mag }; it.alive = false; if (!p.weapons[p.cur]) p.cur = 0; g.weapons.refreshModels(); g.ui.toast(WEAPONS[def.id].name + ' 획득!'); return true; }
        if (p.weapons[1] == null) { p.weapons[1] = { id: def.id, mag: WEAPONS[def.id].mag }; it.alive = false; g.weapons.refreshModels(); g.ui.toast(WEAPONS[def.id].name + ' 획득!'); return true; }
        return false;
      }
      default: return false;
    }
  }

  autoLoot(p) {
    const g = this.g;
    const r2 = CFG.AUTO_LOOT_R * CFG.AUTO_LOOT_R;
    let picked = false;
    for (const it of this.items) {
      if (!it.alive) continue;
      const dx = it.x - p.pos.x, dz = it.z - p.pos.z;
      if (dx * dx + dz * dz > r2) continue;
      const ig = this.ignore.get(it.id);
      if (ig && g.time < ig) continue;
      if (it.def.kind === 'weapon') continue; // 무기는 자동으로 빈 칸만(위 _tryPickup에서 처리) — 교체 프롬프트와 구분
      if (this._tryPickup(p, it)) { picked = true; g.audio.play('pickup'); }
    }
    // 빈 무기 칸 자동 획득
    if (p.weapons[0] == null || p.weapons[1] == null) {
      let best = null, bd = r2;
      for (const it of this.items) {
        if (!it.alive || it.def.kind !== 'weapon') continue;
        const ig = this.ignore.get(it.id); if (ig && g.time < ig) continue;
        const dx = it.x - p.pos.x, dz = it.z - p.pos.z; const d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = it; }
      }
      if (best && this._tryPickup(p, best)) { picked = true; g.audio.play('loot'); }
    }
    return picked;
  }

  // 가장 가까운 "교체 가능한" 무기 아이템
  nearestWeaponItem(p) {
    let best = null, bd = CFG.SWAP_RANGE * CFG.SWAP_RANGE;
    for (const it of this.items) {
      if (!it.alive || it.def.kind !== 'weapon') continue;
      const ig = this.ignore.get(it.id);
      if (ig && this.g.time < ig) continue; // 버린 무기 3초 재획득 금지
      const dx = it.x - p.pos.x, dz = it.z - p.pos.z; const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  swapNearest(p) {
    const g = this.g;
    const it = this.nearestWeaponItem(p);
    if (!it) return false;
    if (p.weapons[0] == null || p.weapons[1] == null) return this._tryPickup(p, it);
    const cur = p.weapons[p.cur];
    // 현재 무기를 바닥에 떨어뜨림(3초 재획득 금지)
    const dx = -Math.sin(p.yaw) * 0.6, dz = -Math.cos(p.yaw) * 0.6;
    this.addItem({ kind: 'weapon', id: cur.id }, p.pos.x + dx, p.pos.z + dz, 0.55, CFG.IGNORE_PICKUP_T);
    p.weapons[p.cur] = { id: it.def.id, mag: WEAPONS[it.def.id].mag };
    it.alive = false;
    g.weapons.refreshModels();
    g.audio.play('loot');
    g.ui.toast(WEAPONS[it.def.id].name + ' (으)로 교체!');
    return true;
  }

  update(dt) {
    const g = this.g;
    // 보급 투하 일정
    while (this.dropIdx < this.dropTimes.length && g.time >= this.dropTimes[this.dropIdx]) {
      this.dropSupply();
      this.dropIdx++;
    }
    // 인스턴스 갱신(살아있는 아이템만)
    let n = 0;
    const d = this.dummy;
    for (const it of this.items) {
      if (!it.alive) continue;
      const bob = Math.sin(g.time * 2.4 + it.phase) * 0.09;
      d.position.set(it.x, it.y + bob, it.z);
      d.rotation.set(0.35, g.time * 1.4 + it.phase, 0.25);
      d.scale.set(it.scale, it.scale, it.scale);
      d.updateMatrix();
      this.inst.setMatrixAt(n, d.matrix);
      this.tmpC.setHex(it.color);
      this.inst.setColorAt(n, this.tmpC);
      n++;
    }
    for (let i = n; i < POOL; i++) {
      if (i < this._prevN || this._prevN == null) {
        d.position.set(0, -999, 0); d.scale.set(0.001, 0.001, 0.001); d.updateMatrix();
        this.inst.setMatrixAt(i, d.matrix);
      }
    }
    this._prevN = n;
    this.inst.instanceMatrix.needsUpdate = true;
    if (this.inst.instanceColor) this.inst.instanceColor.needsUpdate = true;
    // 죽은 아이템 정리(가끔)
    if (this.items.length > 120) {
      this.items = this.items.filter((x) => x.alive);
    }
    // 보급 상자 낙하·연기
    let si = 0;
    for (const s of this.supplies) {
      if (s.state === 'falling') {
        s.t += dt;
        s.y -= (CFG.SUPPLY.startY - 0.5) / CFG.SUPPLY.fallTime * dt;
        s.grp.position.y = Math.max(0.5, s.y);
        s.chute.rotation.y += dt * 0.5;
        s.grp.rotation.y = Math.sin(s.t * 1.3) * 0.2;
        if (s.y <= 0.5) this._landSupply(s);
      } else {
        s.t += dt;
        s.smokeT += dt;
      }
    }
    // 연기 포인트(착륙한 보급에서 빨간 연기 상승)
    let pIdx = 0;
    const totalSlots = this.smokeN;
    const landed = this.supplies.filter((s) => s.state === 'landed');
    for (let i = 0; i < totalSlots; i++) {
      if (landed.length === 0) { this.smokePos[i * 3 + 1] = -999; continue; }
      const s = landed[i % landed.length];
      if (s.t > CFG.SUPPLY.smokeTime && s.t > 20) { this.smokePos[i * 3 + 1] = -999; continue; }
      const sd = this.smokeSeeds[i];
      const life = ((g.time * sd.sp * 0.35 + sd.p) % 1);
      const yy = 0.9 + life * 11;
      const rr = sd.r + life * 1.6;
      this.smokePos[i * 3] = s.x + Math.cos(sd.a + life * 2.2) * rr;
      this.smokePos[i * 3 + 1] = yy;
      this.smokePos[i * 3 + 2] = s.z + Math.sin(sd.a + life * 2.2) * rr;
    }
    this.smoke.geometry.attributes.position.needsUpdate = true;
  }
}
