// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · zone.js — 5페이즈 자기장(블루존) + 육각 시안 벽
// 반경 100 → 72 → 48 → 28 → 14 → 6m · 종료 2:00/3:35/4:55/6:00/7:00
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { ZONE_PHASES, ZONE_FINAL_DPS, ZONE_HEIGHT, CFG } from './data.js';

function makeHexTexture() {
  const S = 128;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(120,225,255,0.95)'; g.lineWidth = 2.4;
  const R = 32;           // 육각 반지름
  const w = Math.sqrt(3) * R;  // 가로 간격
  const h = 1.5 * R;      // 세로 간격
  function hex(cx, cy) {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + i * Math.PI / 3;
      const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.stroke();
  }
  for (let row = -1; row <= 3; row++) {
    for (let col = -1; col <= 3; col++) {
      const cx = col * w + (row % 2 ? w / 2 : 0);
      const cy = row * h;
      hex(cx, cy);
    }
  }
  // 안쪽 옅은 채움(스캔 느낌)
  g.fillStyle = 'rgba(40,150,255,0.16)';
  for (let row = -1; row <= 3; row++) {
    for (let col = -1; col <= 3; col++) {
      const cx = col * w + (row % 2 ? w / 2 : 0), cy = row * h;
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + i * Math.PI / 3;
        const x = cx + Math.cos(a) * (R - 3), y = cy + Math.sin(a) * (R - 3);
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath(); g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Zone {
  constructor(scene) {
    this.scene = scene;
    this.events = [];
    const tex = makeHexTexture();
    this.tex = tex;
    const geo = new THREE.CylinderGeometry(1, 1, ZONE_HEIGHT, 6, 1, true);
    geo.translate(0, ZONE_HEIGHT / 2, 0);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, color: 0x35c8ff, transparent: true, opacity: 0.78,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      fog: false,
    });
    this.wall = new THREE.Mesh(geo, mat);
    this.wall.renderOrder = 2;
    this.wall.frustumCulled = false;
    scene.add(this.wall);
    // 최종 안전지대 표시 링(바닥)
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0x4dffd6, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1.0, 48), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.06;
    scene.add(this.ring);
    this.reset();
  }

  reset() {
    this.t = 0;
    this.phase = 0;
    this.state = 'wait';
    this.stateT = 0;
    this.dps = ZONE_PHASES[0].dps;
    this.done = false;
    this.cx = 0; this.cz = 0; this.r = ZONE_PHASES[0].r0;
    this.startCx = 0; this.startCz = 0; this.startR = this.r;
    this._pickNext(ZONE_PHASES[0]);
    this.events.length = 0;
    this._syncMesh();
  }

  _pickNext(ph) {
    const dr = ph.r0 - ph.r1;
    const lim = CFG.MAP_HALF - ph.r1 - 2;
    let best = null;
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = dr * (0.35 + Math.random() * 0.55);
      const nx = this.cx + Math.cos(a) * d, nz = this.cz + Math.sin(a) * d;
      if (Math.abs(nx) <= lim && Math.abs(nz) <= lim) { best = { x: nx, z: nz }; break; }
      if (!best) best = { x: Math.max(-lim, Math.min(lim, nx)), z: Math.max(-lim, Math.min(lim, nz)) };
    }
    this.nextCx = best.x; this.nextCz = best.z; this.nextR = ph.r1;
  }

  update(dt) {
    if (this.done) return;
    this.t += dt;
    this.stateT += dt;
    const ph = ZONE_PHASES[this.phase];
    this.dps = ph.dps;
    if (this.state === 'wait') {
      if (this.stateT >= ph.wait) {
        this.state = 'shrink'; this.stateT = 0;
        this.startCx = this.cx; this.startCz = this.cz; this.startR = this.r;
        this.events.push({ type: 'shrink', phase: this.phase });
      }
    } else {
      const k = Math.min(1, this.stateT / ph.shrink);
      this.cx = this.startCx + (this.nextCx - this.startCx) * k;
      this.cz = this.startCz + (this.nextCz - this.startCz) * k;
      this.r = this.startR + (this.nextR - this.startR) * k;
      if (k >= 1) {
        this.cx = this.nextCx; this.cz = this.nextCz; this.r = this.nextR;
        this.phase++;
        if (this.phase >= ZONE_PHASES.length) {
          this.done = true; this.dps = ZONE_FINAL_DPS; this.state = 'final'; this.stateT = 0;
          this.events.push({ type: 'final' });
        } else {
          this.state = 'wait'; this.stateT = 0; this.dps = ZONE_PHASES[this.phase].dps;
          this._pickNext(ZONE_PHASES[this.phase]);
          this.events.push({ type: 'phase', phase: this.phase });
        }
      }
    }
    this._syncMesh(dt);
  }

  _syncMesh(dt) {
    const k = 1 / Math.cos(Math.PI / 6);
    this.wall.position.set(this.cx, 0, this.cz);
    this.wall.scale.set(this.r * k, 1, this.r * k);
    const repX = Math.max(6, Math.round(this.r * 0.85));
    this.tex.repeat.set(repX, 6);
    if (dt) this.tex.offset.y = (this.tex.offset.y + dt * 0.12) % 1;
    this.ring.position.x = this.nextCx; this.ring.position.z = this.nextCz;
    this.ring.scale.set(this.nextR, this.nextR, 1);
    const pulse = 0.45 + 0.2 * Math.sin(this.t * 3);
    this.wall.material.opacity = this.state === 'shrink' ? 0.85 + 0.1 * Math.sin(this.t * 9) : 0.72;
    this.ringMat.opacity = pulse;
  }

  // 현재 자기장(파란 벽) 정보
  get current() { return { x: this.cx, z: this.cz, r: this.r }; }
  // 다음 안전지대(흰 원)
  get safe() { return { x: this.nextCx, z: this.nextCz, r: this.nextR }; }
  isOutside(x, z) {
    const dx = x - this.cx, dz = z - this.cz;
    return dx * dx + dz * dz > this.r * this.r;
  }
  isOutsideSafe(x, z, pad) {
    const dx = x - this.nextCx, dz = z - this.nextCz;
    const rr = Math.max(1, this.nextR - (pad || 0));
    return dx * dx + dz * dz > rr * rr;
  }
  // 남은 시간: 현재 상태 종료까지
  stateRemaining() {
    if (this.done) return 0;
    const ph = ZONE_PHASES[this.phase];
    return Math.max(0, (this.state === 'wait' ? ph.wait : ph.shrink) - this.stateT);
  }
  // 전체 종료(7:00)까지 남은 시간
  totalRemaining() {
    if (this.done) return 0;
    let rem = this.stateRemaining();
    for (let i = this.phase + 1; i < ZONE_PHASES.length; i++) rem += ZONE_PHASES[i].wait + ZONE_PHASES[i].shrink;
    return rem;
  }
  drainEvents() { const e = this.events.slice(); this.events.length = 0; return e; }
}
