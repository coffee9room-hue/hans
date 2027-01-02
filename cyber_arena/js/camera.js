// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · camera.js — TPS 스프링 암 ↔ FPS(ADS) 바이저, 스코프 FOV
// TPS: 피벗 1.4m · 오른쪽 0.6m · 뒤 3.2m · FOV 50°
// FPS: 눈 1.35m(앉기 0.9) · FOV 40° · 스나이퍼 스코프 FOV 14°
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { CFG } from './data.js';

const smooth = (t) => t * t * (3 - 2 * t);

export class CamCtl {
  constructor(g) {
    this.g = g;
    this.cam = g.camera;
    this.curFov = CFG.TPS.fov;
    this.tmpTarget = new THREE.Vector3();
    this.eye = { x: 0, y: 2, z: 30 };
  }

  update(dt) {
    const g = this.g, p = g.player, cam = this.cam;
    const k = smooth(p.adsT);
    const dir = { x: 0, y: 0, z: 0 }; p.forward(dir); // 시선 방향
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const groundH = g.world.groundY(p.pos.x, p.pos.z);
    const py = p.pos.y;

    // ── TPS 위치 ──
    const pivotY = py + (p.crouch ? 1.05 : CFG.TPS.pivotY);
    const pvx = p.pos.x, pvz = p.pos.z;
    let bx = pvx - dir.x * CFG.TPS.back + rx * CFG.TPS.right;
    let by = pivotY - dir.y * CFG.TPS.back + 0.25;
    let bz = pvz - dir.z * CFG.TPS.back + rz * CFG.TPS.right;
    // 카메라 충돌: 피벗 → 카메라 라인캐스트(벽에 닿으면 즉시 당김)
    {
      const ox = pvx, oy = pivotY + 0.1, oz = pvz;
      let vx = bx - ox, vy = by - oy, vz = bz - oz;
      const len = Math.hypot(vx, vy, vz) || 1;
      vx /= len; vy /= len; vz /= len;
      const hit = g.world.rayColliders(ox, oy, oz, vx, vy, vz, len);
      if (hit != null) {
        const d = Math.max(0.45, hit - 0.25);
        bx = ox + vx * d; by = oy + vy * d; bz = oz + vz * d;
      }
      if (by < groundH + 0.3) by = groundH + 0.3;
      if (Math.abs(bx) > 97) bx = Math.max(-97, Math.min(97, bx));
      if (Math.abs(bz) > 97) bz = Math.max(-97, Math.min(97, bz));
    }

    // ── FPS 위치 ──
    const eyeH = p.crouch ? CFG.FPS.eyeYcrouch : CFG.FPS.eyeY;
    const fpx = p.pos.x + dir.x * 0.1, fpy = py + eyeH, fpz = p.pos.z + dir.z * 0.1;

    const ex = bx + (fpx - bx) * k;
    const ey = by + (fpy - by) * k;
    const ez = bz + (fpz - bz) * k;
    this.eye.x = ex; this.eye.y = ey; this.eye.z = ez;
    cam.position.set(ex, ey, ez);

    // 시선(미세 반동 흔들림)
    const shake = p.recoil * 0.004;
    this.tmpTarget.set(ex + dir.x * 20, ey + dir.y * 20 + shake * 6, ez + dir.z * 20);
    cam.lookAt(this.tmpTarget);

    // FOV
    const def = p.weaponDef;
    const fpsFov = (def && def.scope && p.view === 'fps') ? CFG.FPS.scopeFov : CFG.FPS.fov;
    const fov = CFG.TPS.fov + (fpsFov - CFG.TPS.fov) * k;
    if (Math.abs(fov - this.curFov) > 0.01) {
      this.curFov = fov; cam.fov = fov; cam.updateProjectionMatrix();
    }
  }
}
