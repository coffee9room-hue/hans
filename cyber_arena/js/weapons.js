// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · weapons.js — 무기 모델·발사·탄도·재장전·수류탄·이펙트
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { CFG, WEAPONS } from './data.js';

const DEG = Math.PI / 180;

// ── 무기 3D 모델(로우폴리) — 총구는 -Z, (0,0.02,-0.72) ─────────
export function makeGunModel(id) {
  const def = WEAPONS[id] || WEAPONS.ar;
  const grp = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0x4a5c7c });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x263048 });
  const glowMat = new THREE.MeshBasicMaterial({ color: def.color });
  const accentMat = new THREE.MeshBasicMaterial({ color: def.accent });
  const add = (geo, mat, x, y, z, rx) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; grp.add(m); return m;
  };
  const isSniper = id === 'sniper', isShotgun = id === 'shotgun', isSmg = id === 'smg';
  // 본체
  add(new THREE.BoxGeometry(isShotgun ? 0.14 : 0.1, 0.15, isSmg ? 0.42 : 0.52), bodyMat, 0, 0, -0.08);
  // 총열
  add(new THREE.BoxGeometry(isShotgun ? 0.13 : 0.055, isShotgun ? 0.08 : 0.06, isSniper ? 0.52 : 0.34), darkMat, 0, 0.02, isSniper ? -0.56 : -0.5);
  // 총구
  add(new THREE.BoxGeometry(isShotgun ? 0.15 : 0.09, isShotgun ? 0.09 : 0.09, 0.07), accentMat, 0, 0.02, isSniper ? -0.8 : -0.69);
  // 네온 스트립
  add(new THREE.BoxGeometry(0.07, 0.025, isSmg ? 0.2 : 0.26), glowMat, 0, 0.085, -0.12);
  add(new THREE.BoxGeometry(0.025, 0.06, 0.05), glowMat, 0.06, -0.01, 0.04);
  // 탄창
  add(new THREE.BoxGeometry(0.065, 0.22, 0.11), darkMat, 0, -0.17, -0.04, 0.18);
  // 손잡이
  add(new THREE.BoxGeometry(0.06, 0.17, 0.08), bodyMat, 0, -0.13, 0.12, -0.2);
  // 개머리판
  add(new THREE.BoxGeometry(0.07, 0.13, 0.24), darkMat, 0, -0.01, 0.27);
  if (isSniper) {
    const sc = add(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 8), darkMat, 0, 0.15, -0.16); sc.rotation.x = Math.PI / 2;
    add(new THREE.BoxGeometry(0.03, 0.03, 0.3), glowMat, 0, 0.21, -0.16);
    add(new THREE.BoxGeometry(0.05, 0.1, 0.05), darkMat, 0, 0.1, -0.05);
  } else if (isShotgun) {
    add(new THREE.BoxGeometry(0.16, 0.04, 0.3), glowMat, 0, -0.09, -0.42);
    add(new THREE.BoxGeometry(0.08, 0.1, 0.3), bodyMat, 0, -0.09, -0.26);
  } else if (isSmg) {
    add(new THREE.BoxGeometry(0.04, 0.06, 0.2), accentMat, 0, 0.12, -0.2);
  } else {
    add(new THREE.BoxGeometry(0.04, 0.05, 0.24), darkMat, 0, 0.11, -0.24);
  }
  return grp;
}

function makeGlowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.3, 'rgba(255,240,180,0.85)');
  grd.addColorStop(1, 'rgba(255,160,40,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const TRACER_N = 36;
const PART_N = 260;

export class Weapons {
  constructor(g) {
    this.g = g;
    this.prevFiring = false;
    this.flashT = 0;
    this.tracers = [];
    for (let i = 0; i < TRACER_N; i++) this.tracers.push({ life: 0, ox: 0, oy: 0, oz: 0, tx: 0, ty: 0, tz: 0, r: 1, g: 1, b: 1 });
    this.tracerPos = new Float32Array(TRACER_N * 6);
    this.tracerCol = new Float32Array(TRACER_N * 6);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(this.tracerPos, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(this.tracerCol, 3));
    this.tracerMesh = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.tracerMesh.frustumCulled = false;
    g.scene.add(this.tracerMesh);
    this.tracerHead = 0;

    // 파티클
    this.part = [];
    for (let i = 0; i < PART_N; i++) this.part.push({ life: 0, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1, size: 1 });
    this.partPos = new Float32Array(PART_N * 3);
    this.partCol = new Float32Array(PART_N * 3);
    for (let i = 0; i < PART_N; i++) this.partPos[i * 3 + 1] = -999;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.partPos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(this.partCol, 3));
    this.partMesh = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.26, vertexColors: true, transparent: true, opacity: 0.95, sizeAttenuation: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.partMesh.frustumCulled = false;
    g.scene.add(this.partMesh);
    this.partHead = 0;

    // 머즐 플래시 (월드 1 + 뷰모델 1)
    const glowTex = makeGlowTex();
    this.flashMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffe2a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.flashWorld = new THREE.Sprite(this.flashMat);
    this.flashWorld.scale.set(1.5, 1.5, 1); this.flashWorld.visible = false;
    g.scene.add(this.flashWorld);
    this.flashVM = new THREE.Sprite(this.flashMat.clone());
    this.flashVM.scale.set(0.55, 0.55, 1); this.flashVM.visible = false;

    // FPS 뷰모델 (카메라 자식)
    g.scene.add(g.camera);
    this.vm = new THREE.Group();
    this.vm.position.set(0.32, -0.3, -0.98);
    this.vm.rotation.set(0.04, 0.03, 0);
    g.camera.add(this.vm);
    g.camera.add(this.flashVM);
    this.flashVM.position.set(0.34, -0.27, -1.36);
    this.vmBody = new THREE.Group();
    this.vmBody.scale.set(0.58, 0.58, 0.58);
    this.vm.add(this.vmBody);
    this.vmModels = {};
    for (const id of Object.keys(WEAPONS)) {
      const m = makeGunModel(id); m.visible = false; this.vmModels[id] = m; this.vmBody.add(m);
    }
    // 팔/장갑
    const skin = new THREE.MeshLambertMaterial({ color: 0x2b3446 });
    const glove = new THREE.MeshLambertMaterial({ color: 0x1a2130 });
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.34), skin); armR.position.set(0.03, -0.09, 0.2); this.vmBody.add(armR);
    const handR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.14), glove); handR.position.set(0.02, -0.06, 0.05); this.vmBody.add(handR);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.42), skin); armL.position.set(-0.13, -0.1, -0.12); armL.rotation.y = 0.35; this.vmBody.add(armL);
    const handL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.14), glove); handL.position.set(-0.06, -0.05, -0.3); this.vmBody.add(handL);
    this.vm.visible = false;

    // 수류탄 풀
    this.grenades = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: 0xff5d5d }));
      m.visible = false; g.scene.add(m);
      this.grenades.push({ mesh: m, active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0 });
    }
    // 폭발 구체
    this.boom = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffb14d, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.boom.visible = false; g.scene.add(this.boom);
    this.boomT = 0;
  }

  refreshModels() {
    const p = this.g.player;
    const w = p.weapon;
    p.setGunModel(w ? w.id : null);
    const id = w ? w.id : null;
    for (const k of Object.keys(this.vmModels)) this.vmModels[k].visible = (k === id);
  }

  // ── 이펙트 ──────────────────────────────────────────────
  spawnTracer(ox, oy, oz, tx, ty, tz, color) {
    const t = this.tracers[this.tracerHead]; this.tracerHead = (this.tracerHead + 1) % TRACER_N;
    t.life = 0.075; t.ox = ox; t.oy = oy; t.oz = oz; t.tx = tx; t.ty = ty; t.tz = tz;
    const c = new THREE.Color(color || 0x9fe9ff);
    t.r = c.r; t.g = c.g; t.b = c.b;
  }
  spawnBurst(x, y, z, color, count, speed, life) {
    const c = new THREE.Color(color || 0x35d6ff);
    for (let i = 0; i < count; i++) {
      const pt = this.part[this.partHead]; this.partHead = (this.partHead + 1) % PART_N;
      const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      pt.x = x; pt.y = y; pt.z = z;
      pt.vx = Math.cos(a) * Math.cos(b) * s; pt.vy = Math.abs(Math.sin(b)) * s + speed * 0.3; pt.vz = Math.sin(a) * Math.cos(b) * s;
      pt.life = life * (0.6 + Math.random() * 0.6); pt.r = c.r; pt.g = c.g; pt.b = c.b;
    }
  }

  // ── 조준 보정: 벽을 넘지 않고 각도 안에 있는 봇 찾기 ────────
  findAimTarget(origin, dir, maxAngleDeg, maxDist) {
    const bots = this.g.bots;
    let best = null, bestAng = maxAngleDeg * DEG;
    const dx = dir.x, dy = dir.y, dz = dir.z;
    for (const b of bots.list) {
      if (!b.alive) continue;
      const tx = b.pos.x - origin.x, ty = (b.pos.y + 1.15) - origin.y, tz = b.pos.z - origin.z;
      const tl = Math.hypot(tx, ty, tz);
      if (tl > maxDist || tl < 0.5) continue;
      const dot = (tx * dx + ty * dy + tz * dz) / tl;
      const ang = Math.acos(Math.max(-1, Math.min(1, dot)));
      if (ang > bestAng) continue;
      const wallT = this.g.world.rayColliders(origin.x, origin.y, origin.z, tx / tl, ty / tl, tz / tl, tl - 0.3);
      if (wallT != null) continue;
      bestAng = ang; best = b;
    }
    return best;
  }

  // 목표 봇 기준 보정 방향
  _correctDir(origin, dir, corrDeg) {
    const t = this.findAimTarget(origin, dir, corrDeg, 110);
    if (!t) return dir;
    const tx = t.pos.x - origin.x, ty = (t.pos.y + 1.15) - origin.y, tz = t.pos.z - origin.z;
    const l = Math.hypot(tx, ty, tz) || 1;
    dir.x = tx / l; dir.y = ty / l; dir.z = tz / l;
    return dir;
  }

  // 원뿔 산탄: dir 주변 spreadDeg 안 랜덤
  _spread(dir, spreadDeg) {
    const r = Math.tan(spreadDeg * DEG) * Math.sqrt(Math.random());
    const a = Math.random() * Math.PI * 2;
    // dir에 직교하는 기저: right = dir × up, up2 = right × dir
    const upx = 0, upy = 1, upz = 0;
    let rx = dir.y * upz - dir.z * upy, ry = dir.z * upx - dir.x * upz, rz = dir.x * upy - dir.y * upx;
    let rl = Math.hypot(rx, ry, rz);
    if (rl < 1e-4) { rx = 1; ry = 0; rz = 0; rl = 1; } // 수직 사격 예외
    rx /= rl; ry /= rl; rz /= rl;
    // right = dir × up, up2 = right × dir
    let u2x = ry * dir.z - rz * dir.y, u2y = rz * dir.x - rx * dir.z, u2z = rx * dir.y - ry * dir.x;
    const ox = Math.cos(a) * r, oy = Math.sin(a) * r;
    dir.x += rx * ox + u2x * oy; dir.y += ry * ox + u2y * oy; dir.z += rz * ox + u2z * oy;
    const l = Math.hypot(dir.x, dir.y, dir.z) || 1;
    dir.x /= l; dir.y /= l; dir.z /= l;
    return dir;
  }

  // ── 발사 ────────────────────────────────────────────────
  tryFire() {
    const g = this.g, p = g.player;
    if (!p.alive) return false;
    const w = p.weapon; if (!w) return false;
    const def = WEAPONS[w.id];
    if (p.reloadT > 0) return false;
    if (p.fireCd > 0) return false;
    if (p.healT > 0) { p.healT = 0; p.healKind = null; }
    if (w.mag <= 0) {
      if (!p.startReload()) g.audio.play('click');
      return false;
    }
    w.mag--;
    p.fireCd = 1 / def.rate;
    p.recoil = Math.min(2.2, def.kick);
    p.lastShotT = g.time;

    const cam = g.camera;
    const origin = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
    const baseDir = { x: 0, y: 0, z: 0 };
    cam.getWorldDirection(tmpV); baseDir.x = tmpV.x; baseDir.y = tmpV.y; baseDir.z = tmpV.z;
    // 탄 보정(봇이 각도 안에 있고 벽이 막지 않을 때만)
    this._correctDir(origin, baseDir, def.corr);

    const spread = (p.view === 'fps' ? def.spreadAds : def.spreadHip) * (p.crouch ? 0.8 : 1.0) + (p.onGround ? 0 : 1.5);
    let anyHit = false, killed = false;
    for (let i = 0; i < def.pellets; i++) {
      const dir = { x: baseDir.x, y: baseDir.y, z: baseDir.z };
      if (def.pellets > 1 || spread > 0) this._spread(dir, spread);
      const res = this._castBullet(origin, dir, def.maxRange);
      const endX = origin.x + dir.x * res.t, endY = origin.y + dir.y * res.t, endZ = origin.z + dir.z * res.t;
      this.spawnTracer(origin.x + dir.x * 0.8, origin.y - 0.12 + dir.y * 0.8, origin.z + dir.z * 0.8, endX, endY, endZ, def.color);
      if (res.type === 'bot') {
        let dmg = def.dmg;
        if (def.falloff && res.t > def.falloff) dmg *= 0.6;
        const killedNow = g.bots.damageBot(res.bot, dmg, true, origin, def);
        anyHit = true; if (killedNow) killed = true;
        this.spawnBurst(endX, endY, endZ, 0x35d6ff, 6, 4, 0.35);
      } else if (res.type === 'wall' || res.type === 'ground') {
        this.spawnBurst(endX, endY, endZ, 0x9fd8ff, 2, 2.2, 0.22);
      }
    }
    if (anyHit) { g.audio.play('hit'); g.ui.hitMarker(killed); }
    g.audio.play(def.sound);

    // 머즐 플래시
    this.flashT = 0.055;
    const fwdX = -Math.sin(p.yaw), fwdZ = -Math.cos(p.yaw);
    if (p.view === 'fps') {
      this.flashVM.visible = true;
    } else {
      this.flashWorld.position.set(p.pos.x + fwdX * 1.0 + 0.25, p.pos.y + 1.3, p.pos.z + fwdZ * 1.0);
      this.flashWorld.visible = true;
    }
    g.ui.flashCrosshair();
    return true;
  }

  _castBullet(origin, dir, maxDist) {
    const g = this.g, world = g.world;
    let bestT = maxDist, type = 'none', bot = null;
    const wt = world.rayColliders(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, maxDist);
    if (wt != null && wt < bestT) { bestT = wt; type = 'wall'; }
    if (dir.y < -1e-4) {
      const t = -origin.y / dir.y;
      if (t > 0 && t < bestT) { bestT = t; type = 'ground'; }
    }
    const R = CFG.BOT_RADIUS * CFG.BOT_HITBOX_MULT;
    for (const b of g.bots.list) {
      if (!b.alive) continue;
      const ox = origin.x - b.pos.x, oz = origin.z - b.pos.z;
      const a = dir.x * dir.x + dir.z * dir.z;
      if (a < 1e-6) continue;
      const bq = 2 * (ox * dir.x + oz * dir.z);
      const cq = ox * ox + oz * oz - R * R;
      const disc = bq * bq - 4 * a * cq;
      if (disc < 0) continue;
      const sq = Math.sqrt(disc);
      let t = (-bq - sq) / (2 * a);
      if (t < 0) t = (-bq + sq) / (2 * a);
      if (t < 0 || t >= bestT) continue;
      const hy = origin.y + dir.y * t;
      if (hy < b.pos.y - 0.05 || hy > b.pos.y + 2.05) continue;
      bestT = t; type = 'bot'; bot = b;
    }
    return { t: bestT, type, bot };
  }

  // ── 수류탄 ──────────────────────────────────────────────
  throwGrenade() {
    const g = this.g, p = g.player;
    if (!p.alive || p.grenades <= 0) return false;
    const gr = this.grenades.find((x) => !x.active);
    if (!gr) return false;
    p.grenades--;
    gr.active = true; gr.t = CFG.GRENADE.fuse;
    gr.x = p.pos.x; gr.y = p.pos.y + 1.4; gr.z = p.pos.z;
    const dir = { x: 0, y: 0, z: 0 }; p.forward(dir);
    gr.vx = dir.x * CFG.GRENADE.throwSpeed; gr.vy = dir.y * CFG.GRENADE.throwSpeed + 4.5; gr.vz = dir.z * CFG.GRENADE.throwSpeed;
    gr.mesh.visible = true;
    g.audio.play('click');
    return true;
  }

  _explode(gr) {
    const g = this.g, p = g.player;
    gr.active = false; gr.mesh.visible = false;
    const R = CFG.GRENADE.radius, D = CFG.GRENADE.dmg;
    g.audio.play('grenade');
    this.spawnBurst(gr.x, gr.y + 0.3, gr.z, 0xffb14d, 40, 10, 0.6);
    this.spawnBurst(gr.x, gr.y + 0.3, gr.z, 0xff5d5d, 24, 7, 0.5);
    this.boom.position.set(gr.x, gr.y + 0.3, gr.z); this.boom.scale.set(0.6, 0.6, 0.6); this.boom.material.opacity = 0.65; this.boom.visible = true; this.boomT = 0.3;
    for (const b of g.bots.list) {
      if (!b.alive) continue;
      const dx = b.pos.x - gr.x, dz = b.pos.z - gr.z, d = Math.hypot(dx, dz);
      if (d > R) continue;
      const k = 1 - (d / R) * 0.5; // 6m 외곽 50%
      g.bots.damageBot(b, D * k, true, { x: gr.x, y: gr.y + 1, z: gr.z }, null);
      // 넉백
      const push = 2.2 * (1 - d / R) + 0.6;
      if (d > 0.05) { b.pos.x += dx / d * push; b.pos.z += dz / d * push; g.world.resolveCircle(b.pos, CFG.BOT_RADIUS, 0); }
    }
    const pdx = p.pos.x - gr.x, pdz = p.pos.z - gr.z, pd = Math.hypot(pdx, pdz);
    if (pd < R && p.alive) {
      p.takeDamage(D * 0.5 * (1 - pd / R * 0.5), { x: gr.x, y: gr.y, z: gr.z }, false);
    }
  }

  update(dt, ctrl) {
    const g = this.g, p = g.player;
    if (g.state === 'play' && p.alive) {
      const def = p.weaponDef;
      if (ctrl.firing) {
        if (def && (def.auto || !this.prevFiring)) this.tryFire();
      }
      this.prevFiring = ctrl.firing;
    } else {
      this.prevFiring = false;
    }
    // 머즐 플래시 끄기
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) { this.flashWorld.visible = false; this.flashVM.visible = false; }
    }
    // 트레이서
    for (let i = 0; i < TRACER_N; i++) {
      const t = this.tracers[i];
      const o = i * 6;
      if (t.life > 0) {
        t.life -= dt;
        this.tracerPos[o] = t.ox; this.tracerPos[o + 1] = t.oy; this.tracerPos[o + 2] = t.oz;
        this.tracerPos[o + 3] = t.tx; this.tracerPos[o + 4] = t.ty; this.tracerPos[o + 5] = t.tz;
        this.tracerCol[o] = t.r; this.tracerCol[o + 1] = t.g; this.tracerCol[o + 2] = t.b;
        this.tracerCol[o + 3] = t.r; this.tracerCol[o + 4] = t.g; this.tracerCol[o + 5] = t.b;
        if (t.life <= 0) {
          this.tracerPos[o + 3] = t.ox; this.tracerPos[o + 4] = t.oy; this.tracerPos[o + 5] = t.oz;
          this.tracerCol[o] = 0; this.tracerCol[o + 1] = 0; this.tracerCol[o + 2] = 0;
          this.tracerCol[o + 3] = 0; this.tracerCol[o + 4] = 0; this.tracerCol[o + 5] = 0;
        }
      }
    }
    this.tracerMesh.geometry.attributes.position.needsUpdate = true;
    this.tracerMesh.geometry.attributes.color.needsUpdate = true;

    // 파티클
    for (let i = 0; i < PART_N; i++) {
      const pt = this.part[i];
      if (pt.life > 0) {
        pt.life -= dt;
        pt.vy -= 9 * dt;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
        const fade = Math.max(0, Math.min(1, pt.life * 3));
        this.partPos[i * 3] = pt.x; this.partPos[i * 3 + 1] = pt.life > 0 ? pt.y : -999; this.partPos[i * 3 + 2] = pt.z;
        this.partCol[i * 3] = pt.r * fade; this.partCol[i * 3 + 1] = pt.g * fade; this.partCol[i * 3 + 2] = pt.b * fade;
      }
    }
    this.partMesh.geometry.attributes.position.needsUpdate = true;
    this.partMesh.geometry.attributes.color.needsUpdate = true;

    // 수류탄
    for (const gr of this.grenades) {
      if (!gr.active) continue;
      gr.t -= dt;
      gr.vy -= CFG.GRAVITY * dt;
      gr.x += gr.vx * dt; gr.y += gr.vy * dt; gr.z += gr.vz * dt;
      const gy = g.world.groundY(gr.x, gr.z) + 0.14;
      if (gr.y < gy) { gr.y = gy; gr.vy = -gr.vy * 0.35; gr.vx *= 0.6; gr.vz *= 0.6; }
      const bx = gr.x, bz = gr.z;
      const p2 = { x: bx, z: bz };
      g.world.resolveCircle(p2, 0.16, 0.2);
      if (p2.x !== bx) { gr.x = p2.x; gr.vx = -gr.vx * 0.4; }
      if (p2.z !== bz) { gr.z = p2.z; gr.vz = -gr.vz * 0.4; }
      const lim = CFG.MAP_HALF - 2.4; gr.x = Math.max(-lim, Math.min(lim, gr.x)); gr.z = Math.max(-lim, Math.min(lim, gr.z));
      gr.mesh.position.set(gr.x, gr.y, gr.z);
      gr.mesh.rotation.x += dt * 9; gr.mesh.rotation.y += dt * 7;
      if (gr.t <= 0) this._explode(gr);
    }
    if (this.boomT > 0) {
      this.boomT -= dt;
      const k = 1 - Math.max(0, this.boomT / 0.3);
      const s = 0.6 + k * CFG.GRENADE.radius * 0.85;
      this.boom.scale.set(s, s * 0.6, s);
      this.boom.material.opacity = 0.6 * (1 - k);
      if (this.boomT <= 0) this.boom.visible = false;
    }

    // FPS 뷰모델 자세
    const isFps = p.view === 'fps';
    this.vm.visible = isFps && p.alive && g.state === 'play' && !(p.weaponDef && p.weaponDef.scope);
    if (isFps) {
      const sp = Math.hypot(p._vx || 0, p._vz || 0);
      const bob = Math.sin(g.time * 9) * 0.008 * Math.min(1, sp / 4);
      const bobY = Math.abs(Math.cos(g.time * 9)) * 0.008 * Math.min(1, sp / 4);
      const rec = p.recoil * 0.035;
      const rl = p.reloading && p.weaponDef ? 1 - p.reloadT / p.weaponDef.reload : 0;
      const rlTilt = p.reloading ? -0.7 * Math.sin(Math.min(1, rl) * Math.PI) : 0;
      this.vm.position.set(0.32 + bob, -0.3 - bobY - rlTilt * 0.06, -0.98 + rec);
      this.vm.rotation.x = rec * 0.9 + rlTilt * 0.6;
      this.vm.rotation.z = rlTilt * 0.35;
    }
  }
}

const tmpV = new THREE.Vector3();
