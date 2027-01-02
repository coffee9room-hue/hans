// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · loop.js — 고정 60Hz 시뮬레이션 스텝 + rAF 렌더
// ─────────────────────────────────────────────────────────────
export class Loop {
  constructor(step, render) {
    this.step = step; this.render = render;
    this.STEP = 1 / 60;
    this.acc = 0; this.last = 0; this.running = false; this.raf = 0;
    this.frameCount = 0; this.fps = 0; this._fpsAcc = 0; this._fpsFrames = 0;
    this._tick = this._tick.bind(this);
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this._tick);
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  _tick(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this._tick);
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.25) dt = 0.25;      // 탭 복귀 시 스파이크 방지
    this.acc += dt;
    let steps = 0;
    while (this.acc >= this.STEP && steps < 6) {
      this.step(this.STEP);
      this.acc -= this.STEP;
      steps++;
    }
    if (steps >= 6) this.acc = 0;
    this.render(dt);
    this.frameCount++;
    this._fpsAcc += dt; this._fpsFrames++;
    if (this._fpsAcc >= 1) { this.fps = Math.round(this._fpsFrames / this._fpsAcc); this._fpsAcc = 0; this._fpsFrames = 0; }
  }
}
