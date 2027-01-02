// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · player.js — 플레이어 상태·이동·충돌·체력·모델
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { CFG, WEAPONS, ARMOR, HEALS } from './data.js';
import { makeGunModel } from './weapons.js';

function lambert(color, opts) { return new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {})); }

export class Player {
  constructor(g) {
    this.g = g;
    this._buildModel();
    this.reset();
  }

  reset() {
    this.pos = { x: CFG.SPAWN.x, y: 0.35, z: CFG.SPAWN.z };
    this.yaw = 0;          // 0 = -Z(맵 중앙) 바라봄
    this.pitch = -0.04;
    this.vy = 0; this.onGround = true;
    this.hp = 100; this.maxHp = 100;
    this.helmetLv = 1; this.vestLv = 0; this.backpackLv = 0; // 인트로 Lv.1 헬멧
    this.shield = 0;
    this.weapons = [{ id: 'ar', mag: WEAPONS.ar.mag }, null];
    this.cur = 0;
    this.ammo = { cell: 60, sniper: 0 };
    this.heals = { bandage: 1, medkit: 0, drink: 0 };
    this.grenades = 1;
    this.reloadT = 0; this.reloading = false;
    this.healT = 0; this.healKind = null; this.healTotal = 1;
    this.boostT = 0;
    this.crouch = false;
    this.alive = true;
    this.kills = 0;
    this.fireCd = 0;
    this.view = 'tps';     // 'tps' | 'fps'
    this.adsT = 0;
    this.walkPhase = 0;
    this.recoil = 0;
    this.lastHitT = 0;
    this.lastShotT = -99;
    this._updateModel(0);
  }

  // ── 모델 ───────────────────────────────────────────────
  _buildModel() {
    const root = new THREE.Group();
    const matPants = lambert(0x232c44);
    const matBoot = lambert(0x3d4658);
    const matHoodie = lambert(0x2c3650);
    const matVest = lambert(0x4a5340);
    const matSkin = lambert(0xe6b48f);
    const matHelmet = lambert(0x2b3446);
    const matDark = lambert(0x1a2030);
    const matCyan = new THREE.MeshBasicMaterial({ color: 0x35d6ff });
    const matOrange = new THREE.MeshBasicMaterial({ color: 0xff8a2a });
    const matVisor = new THREE.MeshLambertMaterial({ color: 0x35d6ff, transparent: true, opacity: 0.45, depthWrite: false });
    const matFrame = new THREE.MeshBasicMaterial({ color: 0x111620 });

    // 다리 (피벗 = 엉덩이)
    this.legL = new THREE.Group(); this.legL.position.set(-0.17, 0.78, 0);
    this.legR = new THREE.Group(); this.legR.position.set(0.17, 0.78, 0);
    for (const leg of [this.legL, this.legR]) {
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.62, 0.27), matPants); thigh.position.y = -0.31; leg.add(thigh);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.17, 0.38), matBoot); boot.position.set(0, -0.7, -0.05); leg.add(boot);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.05, 0.4), matCyan); sole.position.set(0, -0.775, -0.05); leg.add(sole);
      const knee = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.06), matDark); knee.position.set(0, -0.36, -0.15); leg.add(knee);
      root.add(leg);
    }
    // 몸통
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.68, 0.38), matHoodie); torso.position.y = 1.12; root.add(torso);
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.5, 0.43), matVest); vest.position.y = 1.12; root.add(vest);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.41), matDark); belt.position.y = 0.83; root.add(belt);
    // 백팩
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.58, 0.28), matVest); pack.position.set(0, 1.14, 0.33); root.add(pack);
    const packTop = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.3), matDark); packTop.position.set(0, 1.47, 0.3); root.add(packTop);
    const packGlow = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.03), matCyan); packGlow.position.set(0, 1.24, 0.48); root.add(packGlow);
    const packCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 8), matCyan); packCyl.position.set(0.27, 1.34, 0.34); root.add(packCyl);
    // 어깨·팔 (피벗 = 어깨)
    this.armL = new THREE.Group(); this.armL.position.set(-0.44, 1.36, 0);
    this.armR = new THREE.Group(); this.armR.position.set(0.44, 1.36, 0);
    for (const arm of [this.armL, this.armR]) {
      const up = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.46, 0.19), matHoodie); up.position.y = -0.2; arm.add(up);
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.18), matSkin); hand.position.y = -0.48; arm.add(hand);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.24), matVest); pad.position.y = 0.02; arm.add(pad);
      root.add(arm);
    }
    // 양손 사격 자세(앞으로 뻗음)
    this.armR.rotation.set(1.15, 0, -0.25);
    this.armL.rotation.set(1.32, 0, 0.5);

    // 머리
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), matSkin); head.position.y = 1.72; root.add(head);
    // 안경 (헬멧 바이저 너머로 보이는 카툰 안경)
    for (const sx of [-0.1, 0.1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 6, 14), matFrame);
      ring.position.set(sx, 1.71, -0.26); root.add(ring);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.06, 10), new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.35 }));
      lens.position.set(sx, 1.71, -0.262); lens.rotation.y = Math.PI; root.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.02), matFrame); bridge.position.set(0, 1.71, -0.262); root.add(bridge);
    // 앞머리
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.12), matDark); hair.position.set(0, 1.9, -0.22); root.add(hair);

    // 헬멧 (Lv.1: 시안 라인 1줄)
    const helm = new THREE.Group(); helm.position.y = 1.8;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.335, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), matHelmet); helm.add(dome);
    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.3), matDark); earL.position.set(-0.31, -0.06, 0.02); helm.add(earL);
    const earR = earL.clone(); earR.position.x = 0.31; helm.add(earR);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.16), matHelmet); neck.position.set(0, -0.14, 0.24); helm.add(neck);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.12), matHelmet); brow.position.set(0, 0.02, -0.28); helm.add(brow);
    this.helmStripTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.5), matCyan); this.helmStripTop.position.set(0, 0.3, 0.02); helm.add(this.helmStripTop);
    this.helmStripL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.04), matCyan); this.helmStripL.position.set(-0.29, 0.08, 0.04); helm.add(this.helmStripL);
    this.helmStripR = this.helmStripL.clone(); this.helmStripR.position.x = 0.29; helm.add(this.helmStripR);
    this.helmOrange = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.28), matOrange); this.helmOrange.position.set(-0.2, 0.24, 0.05); helm.add(this.helmOrange);
    this.helmOrange2 = this.helmOrange.clone(); this.helmOrange2.position.x = 0.2; helm.add(this.helmOrange2);
    const antenna = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.34, 0.025), matDark); antenna.position.set(0.3, 0.24, 0.14); helm.add(antenna);
    // 투명 시안 바이저
    this.visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.05), matVisor); this.visor.position.set(0, -0.07, -0.3); helm.add(this.visor);
    const visorRimTop = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.06), matCyan); visorRimTop.position.set(0, 0.04, -0.31); helm.add(visorRimTop);
    const visorRimBot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.06), matCyan); visorRimBot.position.set(0, -0.18, -0.3); helm.add(visorRimBot);
    root.add(helm);

    // 총 홀더 (TPS 캐릭터 손 위치)
    this.gunHolder = new THREE.Group();
    this.gunHolder.position.set(0.28, 1.25, -0.36);
    root.add(this.gunHolder);
    this.gunModel = null;

    // 블롭 그림자
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.62, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.025; root.add(shadow);

    this.root = root;
    this.g.scene.add(root);
  }

  setGunModel(weaponId) {
    if (this.gunModel) { this.gunHolder.remove(this.gunModel); this.gunModel = null; }
    if (!weaponId) return;
    this.gunModel = makeGunModel(weaponId);
    this.gunModel.scale.set(0.9, 0.9, 0.9);
    this.gunHolder.add(this.gunModel);
  }

  _updateModel(dt) {
    const r = this.root;
    r.position.set(this.pos.x, this.pos.y, this.pos.z);
    r.rotation.y = this.yaw;
    r.visible = this.alive && this.view !== 'fps';
    // 걷기 바운스
    const speed = Math.hypot(this._vx || 0, this._vz || 0);
    if (speed > 0.3 && this.onGround) this.walkPhase += dt * speed * 2.2;
    const sw = Math.sin(this.walkPhase) * 0.5 * Math.min(1, speed / 4);
    this.legL.rotation.x = sw; this.legR.rotation.x = -sw;
    this.gunHolder.position.z = -0.36 + (this.recoil > 0 ? this.recoil * 0.03 : 0);
    if (this.crouch) { r.scale.set(1, 0.86, 1); } else { r.scale.set(1, 1, 1); }
    // 헬멧 Lv 표시: Lv.1 시안 1줄 / Lv.2 2줄 / Lv.3 금색 포인트
    const lv = this.helmetLv;
    const c = lv === 3 ? 0xffd23f : (lv === 2 ? 0x4aa8ff : 0x35d6ff);
    this.helmStripTop.material.color.setHex(c);
    this.helmStripL.material.color.setHex(c);
    this.helmStripR.material.color.setHex(c);
  }

  forward(out) {
    const cp = Math.cos(this.pitch);
    out.x = -Math.sin(this.yaw) * cp; out.y = Math.sin(this.pitch); out.z = -Math.cos(this.yaw) * cp;
    return out;
  }
  get eyeHeight() { return this.view === 'fps' ? (this.crouch ? CFG.FPS.eyeYcrouch : CFG.FPS.eyeY) : CFG.TPS.pivotY; }
  get weapon() { return this.weapons[this.cur]; }
  get weaponDef() { const w = this.weapon; return w ? WEAPONS[w.id] : null; }
  get maxShield() { return this.vestLv ? ARMOR[this.vestLv].shield : 0; }
  healCap(kind) { return Math.max(1, Math.round(HEALS[kind].base * (this.backpackLv ? ARMOR[this.backpackLv].backpack : 1))); }

  equipVest(lv) {
    this.vestLv = lv;
    this.shield = ARMOR[lv].shield;
  }
  equipHelmet(lv) { if (lv > this.helmetLv) this.helmetLv = lv; }
  equipBackpack(lv) { if (lv > this.backpackLv) this.backpackLv = lv; }

  addAmmo(kind, count) {
    const cap = CFG.AMMO_CAPS[kind] || 0;
    const before = this.ammo[kind] || 0;
    const after = Math.min(cap, before + count);
    this.ammo[kind] = after;
    return after - before;
  }
  addHeal(kind, count) {
    const cap = this.healCap(kind);
    const before = this.heals[kind] || 0;
    const after = Math.min(cap, before + count);
    this.heals[kind] = after;
    return after - before;
  }
  addGrenade(count) {
    const before = this.grenades;
    this.grenades = Math.min(CFG.GRENADE_MAX, before + count);
    return this.grenades - before;
  }

  bestHeal() {
    if (this.healT > 0) return null;
    if (this.hp <= 45 && this.heals.medkit > 0) return 'medkit';
    if (this.hp < 75 && this.heals.bandage > 0) return 'bandage';
    if (this.hp < 100 && this.heals.drink > 0) return 'drink';
    if (this.hp < 75 && this.heals.medkit > 0) return 'medkit';
    return null;
  }
  startHeal(kind) {
    if (!kind || this.heals[kind] <= 0 || this.healT > 0 || !this.alive) return false;
    this.healKind = kind; this.healTotal = HEALS[kind].time; this.healT = HEALS[kind].time;
    this.reloadT = 0; this.reloading = false;
    return true;
  }
  _finishHeal() {
    const kind = this.healKind; this.healKind = null;
    if (!kind || this.heals[kind] <= 0) return;
    const H = HEALS[kind];
    this.heals[kind]--;
    if (kind === 'bandage') this.hp = Math.min(Math.max(this.hp, 75), this.hp + H.hp, 75);
    else if (kind === 'medkit') this.hp = 100;
    else if (kind === 'drink') this.boostT = H.regenTime;
    this.g.audio.play('pickup');
  }

  startReload() {
    const w = this.weapon; if (!w || this.reloadT > 0 || !this.alive) return false;
    const def = WEAPONS[w.id];
    if (w.mag >= def.mag || (this.ammo[def.ammo] || 0) <= 0) return false;
    this.reloadT = def.reload; this.reloading = true;
    this.healT = 0; this.healKind = null;
    this.g.audio.play('reload');
    return true;
  }
  _finishReload() {
    this.reloading = false;
    const w = this.weapon; if (!w) return;
    const def = WEAPONS[w.id];
    const need = def.mag - w.mag;
    const take = Math.min(need, this.ammo[def.ammo] || 0);
    w.mag += take; this.ammo[def.ammo] -= take;
    this.g.audio.play('reloadDone');
  }

  switchSlot(i) {
    if (i === this.cur || !this.weapons[i]) return false;
    this.cur = i; this.reloadT = 0; this.reloading = false; this.healT = 0; this.healKind = null;
    this.setGunModel(this.weapons[i].id);
    return true;
  }

  tryJump() {
    if (!this.alive || !this.onGround) return false;
    this.vy = CFG.JUMP_V; this.onGround = false;
    this.g.audio.play('jump');
    return true;
  }

  takeDamage(amount, srcPos, raw) {
    if (!this.alive || amount <= 0) return 0;
    let dmg = amount;
    if (!raw) {
      if (this.helmetLv) dmg *= (1 - ARMOR[this.helmetLv].helmet);
      if (this.shield > 0) {
        const ab = Math.min(this.shield, dmg);
        this.shield -= ab; dmg -= ab;
        if (ab > 0) this.g.audio.play('shield');
        if (this.shield < 0.01) this.shield = 0;
      }
    }
    if (dmg > 0) {
      this.hp -= dmg;
      if (!raw) { this.g.audio.play('hurt'); this.recoil = Math.max(this.recoil, 1.2); }
    }
    this.lastHitT = this.g.time || 0;
    if (srcPos && this.g.ui && this.g.ui.hitFrom) this.g.ui.hitFrom(srcPos, this);
    if (this.hp <= 0) {
      this.hp = 0; this.alive = false;
      this.g.onPlayerOut();
    }
    return dmg;
  }

  update(dt, ctrl) {
    const g = this.g;
    if (!this.alive) { this._updateModel(dt); return; }
    // ── 시점 회전 ──
    let sens = CFG.SENS_DEG_PER_PX * Math.PI / 180;
    const def = this.weaponDef;
    if (this.view === 'fps') sens *= (def && def.scope ? CFG.SENS_SCOPE : CFG.SENS_ADS);
    // 조준 보정: 적 주변 감속(카메라 스냅 없음)
    if (ctrl.dx || ctrl.dy) {
      let fric = 1;
      if (g.bots && g.bots.aimFriction) fric = g.bots.aimFriction(this, ctrl.dx, ctrl.dy);
      this.yaw -= ctrl.dx * sens * fric;
      this.pitch -= ctrl.dy * sens * fric;
      const lim = CFG.PITCH_LIMIT * Math.PI / 180;
      if (this.pitch > lim) this.pitch = lim;
      if (this.pitch < -lim) this.pitch = -lim;
      if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
      if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;
    }

    // ── 이동 ──
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let vx = fx * ctrl.my + rx * ctrl.mx;
    let vz = fz * ctrl.my + rz * ctrl.mx;
    let speed = this.crouch ? CFG.CROUCH_SPEED : CFG.WALK_SPEED;
    if (this.view === 'fps') speed = Math.min(speed, CFG.ADS_SPEED);
    if (this.boostT > 0) speed *= HEALS.drink.speed;
    if (this.healT > 0) speed *= 0.6;
    if (this.reloadT > 0) speed *= 0.85;
    vx *= speed; vz *= speed;
    this._vx = vx; this._vz = vz;
    this.pos.x += vx * dt; this.pos.z += vz * dt;

    // 수직(점프·중력)
    const gy = g.world.groundY(this.pos.x, this.pos.z);
    if (!this.onGround) {
      this.vy -= CFG.GRAVITY * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= gy) { this.pos.y = gy; this.vy = 0; this.onGround = true; }
    } else {
      this.pos.y = gy;
    }

    g.world.resolveCircle(this.pos, CFG.PLAYER_RADIUS, this.pos.y);

    // ── 타이머 ──
    if (this.fireCd > 0) this.fireCd -= dt;
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 8);
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) { this.reloadT = 0; this._finishReload(); }
    }
    if (this.healT > 0) {
      this.healT -= dt;
      if (this.healT <= 0) { this.healT = 0; this._finishHeal(); }
    }
    if (this.boostT > 0) {
      this.boostT -= dt;
      if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + 2 * dt);
      if (this.boostT < 0) this.boostT = 0;
    }

    // 시점 전환 보간
    const target = this.view === 'fps' ? 1 : 0;
    const rate = dt / CFG.VIEW_SWITCH_T;
    if (this.adsT < target) this.adsT = Math.min(target, this.adsT + rate);
    else if (this.adsT > target) this.adsT = Math.max(target, this.adsT - rate);

    this._updateModel(dt);
  }
}
