// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · renderer.js — WebGLRenderer 설정 · 적응형 해상도
// antialias false 기본 · DPR min(dpr,1.25) · 적응 배율 0.6~1.0
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.basePR = Math.min(window.devicePixelRatio || 1, 1.25);
    this.scale = 1.0;
    this.renderer.setPixelRatio(Math.max(0.6, this.basePR * this.scale));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x060b18, 1);
    this.acc = 0; this.accFrames = 0; this.goodT = 0; this.frameMs = 16.6;
    this.dc = 0;
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    if (this.onResize) this.onResize(w, h);
  }

  info() { return this.renderer.info; }

  render(scene, camera) {
    this.renderer.render(scene, camera);
  }

  // 2초 평균 프레임 > 18ms → 배율 −0.1 · 5초간 여유 → +0.05
  adapt(dt) {
    this.acc += dt; this.accFrames++;
    if (this.acc >= 2.0) {
      const avgMs = (this.acc / this.accFrames) * 1000;
      this.frameMs = avgMs;
      this.acc = 0; this.accFrames = 0;
      if (avgMs > 18 && this.scale > 0.6) {
        this.scale = Math.max(0.6, +(this.scale - 0.1).toFixed(2));
        this._apply();
        this.goodT = 0;
      } else if (avgMs < 15) {
        this.goodT += 2;
        if (this.goodT >= 6 && this.scale < 1.0) {
          this.scale = Math.min(1.0, +(this.scale + 0.05).toFixed(2));
          this._apply();
          this.goodT = 0;
        }
      } else this.goodT = 0;
    }
  }
  _apply() {
    this.renderer.setPixelRatio(Math.max(0.6, this.basePR * this.scale));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
  }
}
