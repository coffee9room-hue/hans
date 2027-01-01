/* 무대(캔버스) 렌더러 + 관객용 핀치 줌/팬 + 눈 좌표 보정 모드
 *
 *  - 사진은 화면에 '맞춤(contain)'으로 꽉 채우고, 그 위에 눈동자 카드를 벡터로 합성합니다.
 *  - 확대 계산:  screen = 중심 + 팬 + (사진픽셀 - 사진중심) * s0 * z
 *  - 카드는 배율과 무관하게 사진 원본 픽셀 좌표에서 다시 그리므로 확대해도 선명합니다.
 *  - 확대 배율 연동 페이드인(config.js zoomReveal): 1x~2.4x 는 카드 불투명도 0(원본 사진 그대로),
 *    2.5x~6.0x 는 smoothstep 으로 0→1, 6.0x 이상에서 카드가 온전히 드러납니다.
 *    마술사 연습 모드처럼 미리보기가 목적이면 opts.zoomReveal = false 로 항상 보이게 합니다.
 */
(function () {
  'use strict';
  var CFG = window.EYE_CARD_CONFIG;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function smoothstep(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  function create(canvas, opts) {
    opts = opts || {};
    var useGestures = opts.gestures !== false;
    var calibrate = !!opts.calibrate;
    var useZoomReveal = opts.zoomReveal !== false;
    var ctx = canvas.getContext('2d', { alpha: false });

    var img = new Image();
    img.decoding = 'async';
    var imgReady = false, W = 0, H = 0;
    var vw = 0, vh = 0, dpr = 1, s0 = 1;
    var z = 1, panX = 0, panY = 0;
    var card = null, reveal = 1, revealStart = 0;
    var dirty = true, rafId = 0, anim = null;
    var readyCbs = [];

    var minZ = CFG.zoom.minZoom, maxZ = CFG.zoom.maxZoom;

    /* 확대 배율 연동 페이드인 배율(0~1). 1x~start 는 0 → 원본 사진과 픽셀까지 같음 */
    function zoomRevealAlpha(zz) {
      if (!useZoomReveal) return 1;
      var zr = CFG.zoomReveal;
      if (!zr || !(zr.full > zr.start)) return 1;
      return smoothstep((zz - zr.start) / (zr.full - zr.start));
    }

    /* ---------- 크기 ---------- */
    function measure() {
      vw = Math.max(1, canvas.clientWidth || window.innerWidth);
      vh = Math.max(1, canvas.clientHeight || window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, CFG.zoom.maxDpr || 3);
      var pw = Math.round(vw * dpr), ph = Math.round(vh * dpr);
      if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
      if (imgReady) s0 = Math.min(vw / W, vh / H);
    }

    function clampPan() {
      var k = s0 * z, dw = W * k, dh = H * k;
      if (dw <= vw + 0.5) panX = 0; else { var mx = (dw - vw) / 2; panX = clamp(panX, -mx, mx); }
      if (dh <= vh + 0.5) panY = 0; else { var my = (dh - vh) / 2; panY = clamp(panY, -my, my); }
    }

    function view() {
      var k = s0 * z;
      return { z: z, panX: panX, panY: panY, s0: s0, vw: vw, vh: vh, k: k,
        ox: vw / 2 + panX - (W / 2) * k, oy: vh / 2 + panY - (H / 2) * k };
    }
    function screenToWorld(sx, sy) {
      var v = view();
      return { x: (sx - v.ox) / v.k, y: (sy - v.oy) / v.k };
    }
    function worldToScreen(wx, wy) {
      var v = view();
      return { x: v.ox + wx * v.k, y: v.oy + wy * v.k };
    }

    /* ---------- 그리기 ---------- */
    function draw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (!imgReady) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var v = view();
      var k = v.k, ox = v.ox, oy = v.oy;
      var ix0 = Math.max(0, (0 - ox) / k), ix1 = Math.min(W, (vw - ox) / k);
      var iy0 = Math.max(0, (0 - oy) / k), iy1 = Math.min(H, (vh - oy) / k);
      if (ix1 > ix0 && iy1 > iy0) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, ix0, iy0, ix1 - ix0, iy1 - iy0,
          ox + ix0 * k, oy + iy0 * k, (ix1 - ix0) * k, (iy1 - iy0) * k);
      }

      if (card && card.suit) {
        var a = reveal * zoomRevealAlpha(z);
        if (a > 0.001) {
          for (var i = 0; i < CFG.eyes.length; i++) {
            var e = CFG.eyes[i];
            var sx = ox + e.x * k, sy = oy + e.y * k;
            var pad = e.radius * k * 2 + 4;
            if (sx < -pad || sy < -pad || sx > vw + pad || sy > vh + pad) continue;
            ctx.save();
            ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
            window.EyeComposite.drawEyeCard(ctx, e, card.suit, card.rank, a);
            ctx.restore();
          }
        }
      }

      if (calibrate) drawCalibration(ctx, v);
    }

    function drawCalibration(ctx, v) {
      var k = v.k, ox = v.ox, oy = v.oy;
      ctx.save();
      ctx.lineWidth = 1.5;
      ctx.font = '600 12px system-ui, sans-serif';
      for (var i = 0; i < CFG.eyes.length; i++) {
        var e = CFG.eyes[i];
        var cx = ox + e.x * k, cy = oy + e.y * k;
        var rx = e.radius * e.rxScale * k, ry = e.radius * e.ryScale * k;
        ctx.strokeStyle = 'rgba(255,0,170,0.95)';
        ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, e.tiltDeg * Math.PI / 180, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx - 8, cy); ctx.lineTo(cx + 8, cy); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy + 8); ctx.stroke();
        if (e.highlight) {
          var hx = ox + (e.x + e.highlight.dx) * k, hy = oy + (e.y + e.highlight.dy) * k;
          ctx.strokeStyle = 'rgba(0,200,255,0.95)';
          ctx.beginPath(); ctx.ellipse(hx, hy, Math.max(1.5, e.highlight.rx * k), Math.max(1.5, e.highlight.ry * k), 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        var label = e.id + '  x:' + e.x.toFixed(1) + ' y:' + e.y.toFixed(1) + ' r:' + e.radius.toFixed(1);
        var tw = ctx.measureText(label).width + 10;
        var lx = clamp(cx - tw / 2, 4, vw - tw - 4), ly = clamp(cy - ry - 26, 4, vh - 22);
        ctx.fillRect(lx, ly, tw, 18);
        ctx.fillStyle = '#fff';
        ctx.fillText(label, lx + 5, ly + 13);
      }
      ctx.restore();
    }

    function tick(now) {
      rafId = 0;
      var again = false;
      if (anim) {
        var t = clamp((now - anim.t0) / anim.ms, 0, 1), p = easeOutCubic(t);
        z = Math.exp(Math.log(anim.z0) + (Math.log(anim.z1) - Math.log(anim.z0)) * p);
        panX = anim.panX0 + (anim.panX1 - anim.panX0) * p;
        panY = anim.panY0 + (anim.panY1 - anim.panY0) * p;
        clampPan();
        dirty = true;
        if (t >= 1) anim = null; else again = true;
      }
      if (reveal < 1) {
        var ms = (CFG.reveal && CFG.reveal.fadeMs) || 400;
        reveal = clamp((now - revealStart) / ms, 0, 1);
        dirty = true;
        if (reveal < 1) again = true;
      }
      if (dirty) { dirty = false; draw(); }
      if (again) rafId = requestAnimationFrame(tick);
    }
    function requestDraw() {
      dirty = true;
      if (!rafId) rafId = requestAnimationFrame(tick);
    }

    /* ---------- 카드 ---------- */
    function setCard(suit, rank) {
      var had = !!(card && card.suit);
      if (!suit) {
        if (card !== null) { card = null; reveal = 1; requestDraw(); }
        return;
      }
      card = { suit: suit, rank: rank === undefined ? null : rank };
      if (!had) { reveal = 0; revealStart = performance.now(); }
      requestDraw();
    }

    /* ---------- 줌 ---------- */
    function zoomAt(fx, fy, newZ) {
      anim = null;
      var w = screenToWorld(fx, fy);
      z = clamp(newZ, minZ, maxZ);
      var k = s0 * z;
      panX = fx - vw / 2 - (w.x - W / 2) * k;
      panY = fy - vh / 2 - (w.y - H / 2) * k;
      clampPan();
      requestDraw();
    }
    function animateTo(fx, fy, targetZ, ms) {
      var w = screenToWorld(fx, fy);
      var tz = clamp(targetZ, minZ, maxZ), k = s0 * tz;
      var tpx = fx - vw / 2 - (w.x - W / 2) * k;
      var tpy = fy - vh / 2 - (w.y - H / 2) * k;
      // 목표 팬 보정
      var dw = W * k, dh = H * k;
      if (dw <= vw + 0.5) tpx = 0; else { var mx = (dw - vw) / 2; tpx = clamp(tpx, -mx, mx); }
      if (dh <= vh + 0.5) tpy = 0; else { var my = (dh - vh) / 2; tpy = clamp(tpy, -my, my); }
      anim = { t0: performance.now(), ms: ms || 300, z0: z, z1: tz, panX0: panX, panY0: panY, panX1: tpx, panY1: tpy };
      if (!rafId) rafId = requestAnimationFrame(tick);
    }
    function resetZoom(animate, ms) {
      if (animate) animateTo(vw / 2, vh / 2, 1, ms || 280);
      else { anim = null; z = 1; panX = 0; panY = 0; clampPan(); requestDraw(); }
    }
    function animateView(tz, tpx, tpy, ms) {
      tz = clamp(tz, minZ, maxZ);
      var k = s0 * tz, dw = W * k, dh = H * k;
      if (dw <= vw + 0.5) tpx = 0; else { var mx = (dw - vw) / 2; tpx = clamp(tpx, -mx, mx); }
      if (dh <= vh + 0.5) tpy = 0; else { var my = (dh - vh) / 2; tpy = clamp(tpy, -my, my); }
      anim = { t0: performance.now(), ms: ms || 300, z0: z, z1: tz, panX0: panX, panY0: panY, panX1: tpx, panY1: tpy };
      if (!rafId) rafId = requestAnimationFrame(tick);
    }
    /* 눈 하나를 화면 한가운데에 두고 확대 */
    function zoomToEye(index, targetZ, animate, ms) {
      var e = CFG.eyes[index || 0];
      if (!e) return;
      var tz = clamp(targetZ || CFG.zoom.doubleTapZoom, minZ, maxZ), k = s0 * tz;
      var tpx = -(e.x - W / 2) * k, tpy = -(e.y - H / 2) * k;
      if (animate) animateView(tz, tpx, tpy, ms || 320);
      else { anim = null; z = tz; panX = tpx; panY = tpy; clampPan(); requestDraw(); }
    }
    /* 탭한 지점(사진 픽셀 좌표)을 화면 한가운데로 데려오며 확대 */
    function focusOnWorld(wx, wy, targetZ, animate, ms) {
      var tz = clamp(targetZ, minZ, maxZ), k = s0 * tz;
      var tpx = -(wx - W / 2) * k, tpy = -(wy - H / 2) * k;
      if (animate) animateView(tz, tpx, tpy, ms || 320);
      else { anim = null; z = tz; panX = tpx; panY = tpy; clampPan(); requestDraw(); }
    }

    /* ---------- 제스처 ---------- */
    var pts = new Map();
    var g = null;              // 현재 제스처
    var lastTap = { t: 0, x: 0, y: 0 };
    var calDrag = null;        // 보정 모드 눈 드래그

    function pairDist() {
      var it = pts.values(), a = it.next().value, b = it.next().value;
      return Math.hypot(a.x - b.x, a.y - b.y);
    }
    function pairMid() {
      var it = pts.values(), a = it.next().value, b = it.next().value;
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }
    function eyeAt(sx, sy) {
      if (!imgReady) return null;
      for (var i = 0; i < CFG.eyes.length; i++) {
        var e = CFG.eyes[i], p = worldToScreen(e.x, e.y);
        if (Math.hypot(sx - p.x, sy - p.y) <= e.radius * s0 * z * 1.7) return e;
      }
      return null;
    }

    function onDown(e) {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      anim = null;
      if (pts.size > 2) { g = { type: 'blocked', multi: true }; return; }   // 3개 이상은 모두 뗄 때까지 무시

      if (calibrate && pts.size === 1) {
        var hit = eyeAt(e.clientX, e.clientY);
        if (hit) {
          var w = screenToWorld(e.clientX, e.clientY);
          calDrag = { eye: hit, dx: hit.x - w.x, dy: hit.y - w.y };
          g = { type: 'calibrate' };
          return;
        }
      }
      if (calibrate && pts.size === 2 && g && g.type === 'calibrate' && calDrag) {
        g = { type: 'calibrate-pinch', d0: pairDist(), r0: calDrag.eye.radius };
        return;
      }

      if (pts.size === 1) {
        g = { type: 'pan', id: e.pointerId, downX: e.clientX, downY: e.clientY, x0: e.clientX, y0: e.clientY,
          panX0: panX, panY0: panY, moved: false, t0: performance.now(), multi: false };
      } else if (pts.size === 2) {
        if (g) g.multi = true;
        var mid = pairMid();
        g = { type: 'pinch', d0: Math.max(1, pairDist()), z0: z, world: screenToWorld(mid.x, mid.y), multi: true };
      }
    }

    function onMove(e) {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (g && g.type === 'calibrate' && calDrag) {
        var w = screenToWorld(e.clientX, e.clientY);
        calDrag.eye.x = Math.round((w.x + calDrag.dx) * 10) / 10;
        calDrag.eye.y = Math.round((w.y + calDrag.dy) * 10) / 10;
        requestDraw();
        return;
      }
      if (g && g.type === 'calibrate-pinch' && calDrag) {
        calDrag.eye.radius = Math.round(calDrag.r0 * pairDist() / g.d0 * 10) / 10;
        requestDraw();
        return;
      }

      if (pts.size >= 2 && g && g.type === 'pinch') {
        var d = pairDist();
        if (d < 8) return;                       // 두 손가락이 겹쳐 시작한 경우 무시
        var mid = pairMid();
        var nz = clamp(g.z0 * d / g.d0, minZ, maxZ);
        var k = s0 * nz;
        z = nz;
        panX = mid.x - vw / 2 - (g.world.x - W / 2) * k;
        panY = mid.y - vh / 2 - (g.world.y - H / 2) * k;
        clampPan();
        requestDraw();
      } else if (pts.size === 1 && g && g.type === 'pan') {
        var dx = e.clientX - g.downX, dy = e.clientY - g.downY;
        if (Math.hypot(dx, dy) > 8) g.moved = true;
        if (z > 1.001) {
          panX = g.panX0 + dx; panY = g.panY0 + dy;
          clampPan(); requestDraw();
        }
      }
    }

    function onUp(e) {
      pts.delete(e.pointerId);
      if (g && g.type === 'calibrate') {
        if (calDrag) console.log('[보정] ' + calDrag.eye.id + ' → x: ' + calDrag.eye.x + ', y: ' + calDrag.eye.y + ', radius: ' + calDrag.eye.radius);
        calDrag = null; g = null;
        return;
      }
      if (g && g.type === 'calibrate-pinch') { if (pts.size === 0) { g = null; calDrag = null; } return; }
      if (g && g.type === 'blocked') { if (pts.size === 0) g = null; return; }

      if (g && g.type === 'pinch') {
        if (pts.size === 1) {
          var it = pts.entries().next().value;
          g = { type: 'pan', id: it[0], downX: it[1].x, downY: it[1].y, x0: it[1].x, y0: it[1].y,
            panX0: panX, panY0: panY, moved: true, t0: performance.now(), multi: true };
        } else if (pts.size === 0) { g = null; }
        return;
      }
      if (g && g.type === 'pan' && e.pointerId === g.id) {
        var dt = performance.now() - g.t0;
        var dist = Math.hypot(e.clientX - g.x0, e.clientY - g.y0);
        if (!g.multi && !g.moved && dt < 320 && dist < 14 && e.pointerType !== 'mouse') {
          handleTap(e.clientX, e.clientY);
        }
        g = null;
      }
      if (pts.size === 0) g = null;
    }
    function onCancel(e) {
      pts.delete(e.pointerId);
      if (pts.size === 0) { g = null; calDrag = null; return; }
      if (g && g.type === 'calibrate') { calDrag = null; g = null; return; }
      if (g && g.type === 'pinch' && pts.size === 1) {
        var it = pts.entries().next().value;
        g = { type: 'pan', id: it[0], downX: it[1].x, downY: it[1].y, x0: it[1].x, y0: it[1].y,
          panX0: panX, panY0: panY, moved: true, t0: performance.now(), multi: true };
      }
    }

    /* 두 번 탭: 이미 확대되어 있으면 원래 크기로, 아니면 그 지점을 화면 가운데로 데려오며 확대 */
    function doubleTapAt(x, y) {
      if (z > 1.35) resetZoom(true, 280);
      else {
        var w = screenToWorld(x, y);
        focusOnWorld(w.x, w.y, CFG.zoom.doubleTapZoom, true, 330);
      }
    }
    function handleTap(x, y) {
      var now = performance.now();
      if (now - lastTap.t < 340 && Math.hypot(x - lastTap.x, y - lastTap.y) < 40) {
        lastTap.t = 0;
        doubleTapAt(x, y);
      } else {
        lastTap = { t: now, x: x, y: y };
      }
    }

    function onWheel(e) {
      e.preventDefault();
      var delta = e.deltaY;
      if (e.deltaMode === 1) delta *= 16; else if (e.deltaMode === 2) delta *= vh;
      delta = clamp(delta, -600, 600);
      var sens = e.ctrlKey ? 0.010 : 0.0016;
      var f = Math.exp(-delta * sens);
      f = clamp(f, 0.5, 2);
      zoomAt(e.clientX, e.clientY, z * f);
    }
    // 마우스 더블클릭: 터치(pointerup 기반)와 달리 더블클릭 이벤트만 발생하므로 여기서 직접 처리
    function onDblClick(e) { if (e.cancelable) e.preventDefault(); lastTap.t = 0; doubleTapAt(e.clientX, e.clientY); }

    function prevent(e) { if (e.cancelable) e.preventDefault(); }
    function onGesture(e) { e.preventDefault(); }

    /* ---------- 초기화 ---------- */
    function bind() {
      measure();
      window.addEventListener('resize', function () { measure(); clampPan(); requestDraw(); });
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', function () { measure(); clampPan(); requestDraw(); });
      }
      if (useGestures) {
        canvas.style.touchAction = 'none';
        canvas.addEventListener('pointerdown', onDown);
        canvas.addEventListener('pointermove', onMove);
        canvas.addEventListener('pointerup', onUp);
        canvas.addEventListener('pointercancel', onCancel);
        canvas.addEventListener('lostpointercapture', onCancel);
        canvas.addEventListener('wheel', onWheel, { passive: false });
        canvas.addEventListener('dblclick', onDblClick);
        canvas.addEventListener('touchmove', prevent, { passive: false });
        canvas.addEventListener('gesturestart', onGesture, { passive: false });
        canvas.addEventListener('gesturechange', onGesture, { passive: false });
        canvas.addEventListener('contextmenu', prevent);
      }
    }

    img.onload = function () {
      W = img.naturalWidth; H = img.naturalHeight;
      imgReady = true;
      measure();
      s0 = Math.min(vw / W, vh / H);
      clampPan();
      requestDraw();
      readyCbs.splice(0).forEach(function (cb) { cb(); });
    };
    img.onerror = function () { console.error('[EyeStage] 사진을 불러오지 못했습니다: ' + cfgSrc()); };
    function cfgSrc() { return CFG.photo.src; }

    bind();
    img.src = CFG.photo.src;

    return {
      setCard: setCard,
      zoomAt: zoomAt, animateTo: animateTo, resetZoom: resetZoom, zoomToEye: zoomToEye, focusOnWorld: focusOnWorld,
      reset: function () { card = null; reveal = 1; z = 1; panX = 0; panY = 0; requestDraw(); },
      view: view, screenToWorld: screenToWorld, worldToScreen: worldToScreen,
      setCalibration: function (v) { calibrate = !!v; requestDraw(); },
      whenReady: function (cb) { if (imgReady) cb(); else readyCbs.push(cb); },
      naturalSize: function () { return { w: W, h: H }; },
      image: function () { return img; },
      isReady: function () { return imgReady; },
      redraw: requestDraw
    };
  }

  window.EyeStage = { create: create };
})();
