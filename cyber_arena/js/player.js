// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · player.js — 플레이어 상태·이동·충돌·체력·모델 (v2.0 카툰 빌보드)
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { CFG, WEAPONS, ARMOR, HEALS } from './data.js';

function lambert(color, opts) { return new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {})); }

// 주인공 카툰 빌보드 — 캔버스 896×720, 월드 높이 2.12m (발바닥 = 스프라이트 하단)
const HERO_SPRITE = { w: 896, h: 720, worldH: 2.12 };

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
    this.hitFlashT = 0; this._tintHex = null; this._state = 'idle';
    for (const k of ['idle', 'walk', 'aim']) { this.heroMats[k].color.setHex(0xffffff); this.heroMats[k].rotation = 0; }
    if (this.sprite) this.sprite.material = this.heroMats.idle;
    this._updateModel(0);
  }

  // ── 모델 (v2.0: 고해상도 카툰 빌보드 스프라이트) ──────────
  _buildModel() {
    const root = new THREE.Group();
    const loader = new THREE.TextureLoader();
    const mats = {};
    for (const k of ['idle', 'walk', 'aim']) {
      mats[k] = new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.04, depthWrite: true });
      mats[k].color.setHex(0xffffff);
    }
    this.heroMats = mats;
    const files = { idle: 'hero_back_idle', walk: 'hero_back_walk', aim: 'hero_back_aim' };
    for (const k of Object.keys(files)) {
      loader.load('./assets/sprites/' + files[k] + '.webp', (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
        mats[k].map = tex;
        mats[k].needsUpdate = true;
      });
    }
    const sprite = new THREE.Sprite(mats.idle);
    this.sprite = sprite;
    sprite.scale.set(HERO_SPRITE.worldH * HERO_SPRITE.w / HERO_SPRITE.h, HERO_SPRITE.worldH, 1);
    sprite.position.set(0, HERO_SPRITE.worldH / 2, 0);
    sprite.visible = false;
    root.add(sprite);

    // 블롭 그림자
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.62, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.025; root.add(shadow);

    this.root = root;
    this.g.scene.add(root);
    this._state = 'idle';
    this._heroGunId = 'ar';
    this.hitFlashT = 0;
  }

  // 총 모델은 스프라이트에 포함 — 상태(무기 id)만 보관
  setGunModel(weaponId) { this._heroGunId = weaponId || null; }

  _updateModel(dt) {
    const r = this.root, g = this.g;
    r.position.set(this.pos.x, this.pos.y, this.pos.z);
    const visible = this.alive && this.view !== 'fps';
    r.visible = visible;
    if (!visible) return;

    const sp = Math.hypot(this._vx || 0, this._vz || 0);
    const moving = sp > 0.6 && this.onGround;
    const aiming = (g.time - this.lastShotT < 0.3) || this.recoil > 0.06;
    const state = aiming ? 'aim' : (moving ? 'walk' : 'idle');
    if (state !== this._state) { this._state = state; this.sprite.material = this.heroMats[state]; }
    let mat = this.sprite.material;
    if (!mat.map) {
      // 텍스처가 아직 안 온 상태 머티리얼이면 로드된 다른 포즈로 대체(순간 사라짐 방지)
      const fb = this.heroMats[this._state] && this.heroMats[this._state].map ? null : (this.heroMats.idle.map ? this.heroMats.idle : (this.heroMats.walk.map ? this.heroMats.walk : (this.heroMats.aim.map ? this.heroMats.aim : null)));
      if (!fb) { this.sprite.visible = false; return; }
      mat = fb; this.sprite.material = mat;
    }
    this.sprite.visible = true;

    // 상태별 바운스·숨쉬기·반동
    const t = g.time || 0;
    let yOff = 0, tilt = 0, sy = 1, sx = 1;
    if (state === 'walk') {
      this.walkPhase += dt * sp * 2.6;
      const b = Math.abs(Math.sin(this.walkPhase));
      yOff = b * 0.085; tilt = Math.sin(this.walkPhase) * 0.05; sy = 1 + b * 0.03;
    } else if (state === 'aim') {
      yOff = -Math.min(1.5, this.recoil) * 0.02; sy = 1 - Math.min(1.5, this.recoil) * 0.012;
    } else {
      const br = Math.sin(t * 2.2);
      yOff = br * 0.012; sy = 1 + br * 0.014;
    }
    if (this.crouch) { sy *= 0.9; sx *= 1.03; }
    // 사격 반동: 뒤로 살짝 밀림
    const back = (state === 'aim' && this.recoil > 0) ? Math.min(1.5, this.recoil) * 0.05 : 0;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    this.sprite.position.set(-fx * back, (HERO_SPRITE.worldH * sy) / 2 + yOff, -fz * back);
    this.sprite.scale.set(HERO_SPRITE.worldH * (HERO_SPRITE.w / HERO_SPRITE.h) * sx, HERO_SPRITE.worldH * sy, 1);
    mat.rotation = tilt;

    // 피격 플래시(시안 틴트)
    if (this.hitFlashT > 0) this.hitFlashT = Math.max(0, this.hitFlashT - dt);
    const flash = this.hitFlashT > 0;
    const hex = flash ? 0x7fe9ff : 0xffffff;
    if (this._tintHex !== hex) {
      this._tintHex = hex;
      this.heroMats.idle.color.setHex(hex); this.heroMats.walk.color.setHex(hex); this.heroMats.aim.color.setHex(hex);
    }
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
      this.hitFlashT = 0.12;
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
