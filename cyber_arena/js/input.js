// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · input.js — Pointer Events(멀티터치) + 키보드/마우스
// pointerId 마다 역할 고정: joystick / look / firebtn
// ─────────────────────────────────────────────────────────────
import { CFG } from './data.js';

const JOY_R = 60;

export class Input {
  constructor(appEl) {
    this.el = appEl;
    this.enabled = false;          // 컷씬·결과 화면에선 입력 잠금
    this.keys = new Set();
    this.actions = [];             // 소비 대기 액션(엣지)
    this.move = { x: 0, y: 0 };    // x: 오른쪽+, y: 앞+
    this.firing = false;
    this.lookDX = 0; this.lookDY = 0;
    this.joy = { id: null, bx: 0, by: 0, cx: 0, cy: 0 };
    this.lookId = null; this.lookX = 0; this.lookY = 0;
    this.fireId = null; this.fireX = 0; this.fireY = 0;
    this.mouseLocked = false;
    this.joyEl = document.getElementById('joy');
    this.knobEl = document.getElementById('joyKnob');
    this._bind();
  }

  _bind() {
    const el = this.el;
    window.addEventListener('keydown', (e) => {
      if (e.repeat) {
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
        return;
      }
      const c = e.code;
      if (c === 'Space' || c.startsWith('Arrow')) e.preventDefault();
      this.keys.add(c);
      if (!this.enabled) return;
      switch (c) {
        case 'Space': this.push('jump'); break;
        case 'KeyC': this.push('crouch'); break;
        case 'KeyR': this.push('reload'); break;
        case 'Digit1': this.push('slot0'); break;
        case 'Digit2': this.push('slot1'); break;
        case 'KeyV': this.push('view'); break;
        case 'KeyG': this.push('grenade'); break;
        case 'KeyH': this.push('heal'); break;
        case 'KeyE': case 'KeyF': this.push('swap'); break;
        case 'KeyM': this.push('mute'); break;
        default: break;
      }
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    window.addEventListener('blur', () => this.reset());

    // 마우스(PC) — 캔버스 왼쪽 클릭: 사격, 포인터 락 시 마우스 이동으로 시점
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') {
        if (e.button === 0) {
          if (this.enabled) this.firing = true;
          this.fireId = e.pointerId;
          if (!this.mouseLocked && el.requestPointerLock) { try { el.requestPointerLock(); } catch (err) {} }
        }
        return;
      }
      if (!this.enabled) return;
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < r.width * 0.40 && this.joy.id === null) {
        this.joy.id = e.pointerId; this.joy.bx = x; this.joy.by = y; this.joy.cx = 0; this.joy.cy = 0;
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
        this._showJoy(true);
        this._updateJoy(x, y);
      } else if (this.lookId === null) {
        this.lookId = e.pointerId; this.lookX = x; this.lookY = y;
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') return;
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (e.pointerId === this.joy.id) this._updateJoy(x, y);
      else if (e.pointerId === this.lookId) {
        this.lookDX += x - this.lookX; this.lookDY += y - this.lookY;
        this.lookX = x; this.lookY = y;
      } else if (e.pointerId === this.fireId) {
        this.lookDX += x - this.fireX; this.lookDY += y - this.fireY;
        this.fireX = x; this.fireY = y;
      }
    });
    const end = (e) => {
      if (e.pointerType === 'mouse') {
        if (e.pointerId === this.fireId || this.fireId === null) { this.firing = false; this.fireId = null; }
        return;
      }
      if (e.pointerId === this.joy.id) { this.joy.id = null; this.move.x = 0; this.move.y = 0; this._showJoy(false); }
      if (e.pointerId === this.lookId) this.lookId = null;
      if (e.pointerId === this.fireId) { this.fireId = null; this.firing = false; }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', (e) => {
      if (e.pointerType === 'mouse') return;
      if (e.pointerId === this.joy.id) { this.joy.id = null; this.move.x = 0; this.move.y = 0; this._showJoy(false); }
      if (e.pointerId === this.lookId) this.lookId = null;
      if (e.pointerId === this.fireId) { this.fireId = null; this.firing = false; }
      document.querySelectorAll('.tbtn.down').forEach((b) => b.classList.remove('down'));
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('pointerlockchange', () => { this.mouseLocked = (document.pointerLockElement === el); if (!this.mouseLocked) this.firing = false; });
    document.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.mouseLocked) { this.lookDX += e.movementX || 0; this.lookDY += e.movementY || 0; }
    });
    document.addEventListener('mousedown', (e) => { if (e.button === 0 && (this.mouseLocked || e.target === el)) this.firing = true; });
    document.addEventListener('mouseup', (e) => { if (e.button === 0 && !this.fireId) this.firing = false; });
    window.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      if (Math.abs(e.deltaY) > 0) this.push(e.deltaY > 0 ? 'slot1' : 'slot0');
    }, { passive: true });

    // 터치 버튼(.tbtn) — 누르는 동안/엣지
    document.querySelectorAll('.tbtn').forEach((btn) => {
      const act = btn.dataset.act;
      const down = (e) => {
        e.preventDefault(); e.stopPropagation();
        if (!this.enabled) return;
        btn.classList.add('down');
        if (act === 'fire') {
          this.firing = true; this.fireId = e.pointerId;
          const r = el.getBoundingClientRect();
          this.fireX = e.clientX - r.left; this.fireY = e.clientY - r.top;
          try { btn.setPointerCapture(e.pointerId); } catch (err) {}
        } else if (act === 'crouch') {
          this.push('crouch');
        } else {
          this.push(act);
        }
      };
      const up = (e) => {
        btn.classList.remove('down');
        if (act === 'fire' && (e.pointerId === this.fireId || this.fireId === null)) { this.firing = false; this.fireId = null; }
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', (e) => { if (act === 'fire' && e.buttons) return; });
      btn.addEventListener('pointermove', (e) => {
        if (act === 'fire' && e.pointerId === this.fireId) {
          const r = el.getBoundingClientRect();
          const x = e.clientX - r.left, y = e.clientY - r.top;
          this.lookDX += x - this.fireX; this.lookDY += y - this.fireY;
          this.fireX = x; this.fireY = y;
        }
      });
    });
  }

  _showJoy(on) {
    if (!this.joyEl) return;
    this.joyEl.style.display = on ? 'block' : 'none';
    if (on) {
      this.joyEl.style.left = (this.joy.bx - JOY_R) + 'px';
      this.joyEl.style.top = (this.joy.by - JOY_R) + 'px';
    }
  }
  _updateJoy(x, y) {
    let dx = x - this.joy.bx, dy = y - this.joy.by;
    const d = Math.hypot(dx, dy);
    if (d > JOY_R) { dx = dx / d * JOY_R; dy = dy / d * JOY_R; }
    this.joy.cx = dx; this.joy.cy = dy;
    this.move.x = dx / JOY_R; this.move.y = -dy / JOY_R;
    if (this.knobEl) this.knobEl.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  }

  push(act) { this.actions.push(act); }

  // 프레임마다 호출: 키보드 이동/시점을 합쳐 반환
  poll(dt) {
    const k = this.keys;
    let mx = this.move.x, my = this.move.y;
    if (k.has('KeyW')) my += 1;
    if (k.has('KeyS')) my -= 1;
    if (k.has('KeyD')) mx += 1;
    if (k.has('KeyA')) mx -= 1;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    // 키보드 화살표 시점 회전
    const kr = 150 * Math.PI / 180 * dt;
    if (k.has('ArrowLeft')) this.lookDX -= kr / (CFG.SENS_DEG_PER_PX * Math.PI / 180);
    if (k.has('ArrowRight')) this.lookDX += kr / (CFG.SENS_DEG_PER_PX * Math.PI / 180);
    if (k.has('ArrowUp')) this.lookDY -= kr / (CFG.SENS_DEG_PER_PX * Math.PI / 180);
    if (k.has('ArrowDown')) this.lookDY += kr / (CFG.SENS_DEG_PER_PX * Math.PI / 180);
    const out = { mx, my, dx: this.lookDX, dy: this.lookDY, firing: this.firing };
    this.lookDX = 0; this.lookDY = 0;
    return out;
  }

  consumeActions() { if (this.actions.length === 0) return null; const a = this.actions.slice(); this.actions.length = 0; return a; }

  reset() {
    this.keys.clear();
    this.actions.length = 0;
    this.move.x = 0; this.move.y = 0;
    this.joy.id = null; this.lookId = null; this.fireId = null;
    this.firing = false; this.lookDX = 0; this.lookDY = 0;
    this._showJoy(false);
    document.querySelectorAll('.tbtn.down').forEach((b) => b.classList.remove('down'));
  }
  setEnabled(v) { this.enabled = !!v; if (!v) this.reset(); }
}
