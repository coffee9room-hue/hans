/* 눈동자 속 카드 합성 — 모두 '사진 원본 픽셀 좌표'에서 벡터로 그립니다.
 * (그래서 아무리 확대해도 카드의 무늬·숫자는 선명합니다)
 *
 * 순서: 작은 오프스크린 '눈 레이어'에 홍채 타원 클리핑 → 구면(배럴) 왜곡 카드 → 따뜻한 홍채 색 섞기
 *       → 테두리 페더링(레이어의 카드만 지움) → 가장자리 어두운 구면 음영
 *       → 그 레이어를 메인 캔버스(사진 위)에 합성 → 각막 반사광 덮기
 *
 *  ※ 페더링(destination-out)은 반드시 '레이어'에서만 해야 합니다.
 *    메인 캔버스에서 하면 그 아래 사진 픽셀까지 지워지기 때문입니다. (교차검증 지적 반영, 2027-01-01)
 *  - 구면 왜곡은 카드 그림을 한 번만 픽셀 단위로 휘어(배럴) 캐시해 둡니다.
 */
(function () {
  'use strict';
  var CFG = window.EYE_CARD_CONFIG;
  var rawCache = new Map();
  var warpCache = new Map();

  function getRaw(suit, rank) {
    if (!suit) return null;
    if (rank === undefined) rank = null;
    var key = suit + '|' + (rank === null ? '' : rank);
    var cv = rawCache.get(key);
    if (!cv) { cv = window.CardArt.makeCard(suit, rank); rawCache.set(key, cv); }
    return cv;
  }

  /* 카드 그림을 구면에 감긴 것처럼 휘게 만듭니다(세로 방향 배럴).
     가운데는 그대로, 좌우 끝은 세로로 압축됩니다. */
  function warpCard(src, bend) {
    var W = src.width, H = src.height;
    var sd = src.getContext('2d').getImageData(0, 0, W, H).data;
    var out = document.createElement('canvas'); out.width = W; out.height = H;
    var octx = out.getContext('2d');
    var od = octx.createImageData(W, H);
    var o = od.data;
    for (var x = 0; x < W; x++) {
      var nx = ((x + 0.5) / W) * 2 - 1;                 // -1 .. 1
      var vs = Math.sqrt(Math.max(0.08, 1 - bend * nx * nx));
      for (var y = 0; y < H; y++) {
        var v = (y + 0.5 - H / 2) / vs + H / 2 - 0.5;   // 원본 세로 좌표
        if (v < 0 || v > H - 1.001) continue;
        var y0 = Math.floor(v), fy = v - y0;
        var i0 = (y0 * W + x) * 4, i1 = i0 + W * 4;
        var di = (y * W + x) * 4;
        o[di] = sd[i0] * (1 - fy) + sd[i1] * fy;
        o[di + 1] = sd[i0 + 1] * (1 - fy) + sd[i1 + 1] * fy;
        o[di + 2] = sd[i0 + 2] * (1 - fy) + sd[i1 + 2] * fy;
        o[di + 3] = sd[i0 + 3] * (1 - fy) + sd[i1 + 3] * fy;
      }
    }
    octx.putImageData(od, 0, 0);
    return out;
  }

  function getCard(suit, rank) {
    var raw = getRaw(suit, rank);
    if (!raw) return null;
    if (rank === undefined) rank = null;
    var key = suit + '|' + (rank === null ? '' : rank) + '|' + CFG.card.curve;
    var cv = warpCache.get(key);
    if (!cv) { cv = warpCard(raw, CFG.card.curve); warpCache.set(key, cv); }
    return cv;
  }

  /* 레이어(스크래치 캔버스) — 두 눈이 같은 크기를 써서 매 프레임 재할당을 피합니다 */
  var scratch = null, sctx = null, maxRadius = 1;
  for (var i = 0; i < CFG.eyes.length; i++) maxRadius = Math.max(maxRadius, CFG.eyes[i].radius);
  var halfNat = maxRadius * 1.16;

  function getLayer(S) {
    if (!scratch) { scratch = document.createElement('canvas'); sctx = scratch.getContext('2d'); }
    if (scratch.width !== S || scratch.height !== S) { scratch.width = S; scratch.height = S; }
    return sctx;
  }

  /* 한쪽 눈 위에 카드를 합성합니다. ctx 에는 '사진 원본 픽셀 → 현재 화면 기기 픽셀' 변환이 걸려 있어야 합니다. */
  function drawEyeCard(ctx, eye, suit, rank, alphaMul) {
    var card = getCard(suit, rank);
    if (!card) return;
    var m = ctx.getTransform ? ctx.getTransform() : null;
    var a = m ? Math.sqrt(m.a * m.a + m.b * m.b) : 1;   // 기기 픽셀 / 사진 원본 픽셀
    if (!(a > 0.01) || !isFinite(a)) return;

    var r = eye.radius;
    var rx = r * eye.rxScale, ry = r * eye.ryScale;
    var ch = r * 2 * eye.cardHeightRatio;
    var cw = ch * window.CardArt.WIDTH_RATIO;
    var rot = (eye.tiltDeg || 0) * Math.PI / 180;

    // 1) 눈 레이어: 이 캔버스에는 카드(와 그 위 덧칠)만 있어서 destination-out 이 카드에만 작용
    var S = Math.max(32, Math.min(1800, Math.ceil(2 * halfNat * a / 4) * 4));
    var L = getLayer(S);
    var kLayer = S / (2 * halfNat);
    L.setTransform(1, 0, 0, 1, 0, 0);
    L.globalCompositeOperation = 'source-over';
    L.globalAlpha = 1;
    L.clearRect(0, 0, S, S);
    L.save();
    L.translate(S / 2, S / 2);
    L.scale(kLayer, kLayer);
    L.rotate(rot);
    L.beginPath();
    L.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    L.clip();

    L.imageSmoothingEnabled = true;
    L.imageSmoothingQuality = 'high';
    L.globalAlpha = (eye.opacity === undefined ? 0.92 : eye.opacity) * (alphaMul === undefined ? 1 : alphaMul);
    L.drawImage(card, -cw / 2 + (eye.cardOffsetX || 0), -ch / 2 + (eye.cardOffsetY || 0), cw, ch);
    L.globalAlpha = 1;

    // 홍채 색과 섞는 따뜻한 덧칠
    L.fillStyle = CFG.card.tint;
    L.fillRect(-rx * 1.3, -ry * 1.3, rx * 2.6, ry * 2.6);

    // 2) 테두리 페더링 — 레이어의 카드만 가장자리에서 지움
    if (CFG.card.rimFeather > 0) {
      var out = L.createRadialGradient(0, 0, r * (1 - CFG.card.rimFeather), 0, 0, r * 1.02);
      out.addColorStop(0, 'rgba(0,0,0,0)');
      out.addColorStop(1, 'rgba(0,0,0,0.95)');
      L.globalCompositeOperation = 'destination-out';
      L.fillStyle = out;
      L.fillRect(-rx * 1.3, -ry * 1.3, rx * 2.6, ry * 2.6);
      L.globalCompositeOperation = 'source-over';
    }

    // 3) 둥근 눈 표면 음영 (가운데는 살짝 밝게, 가장자리는 어둡게)
    var g = L.createRadialGradient(-rx * 0.16, -ry * 0.22, r * 0.08, 0, 0, Math.max(rx, ry) * 1.03);
    g.addColorStop(0, 'rgba(255,246,226,0.06)');
    g.addColorStop(0.55, 'rgba(0,0,0,0)');
    g.addColorStop(1, CFG.card.edgeShade);
    L.fillStyle = g;
    L.fillRect(-rx * 1.3, -ry * 1.3, rx * 2.6, ry * 2.6);
    L.restore();

    // 4) 레이어를 메인 캔버스(사진 위)에 device 픽셀 좌표로 한 번에 합성
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var px = m ? (m.a * eye.x + m.c * eye.y + m.e) : eye.x;
    var py = m ? (m.b * eye.x + m.d * eye.y + m.f) : eye.y;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(scratch, Math.round(px - S / 2), Math.round(py - S / 2));
    ctx.restore();

    // 5) 원본 사진에 있던 각막 반사광(하이라이트)을 맨 위에 되살림 (메인 ctx, 자연 픽셀 좌표)
    var hl = eye.highlight;
    if (hl) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.translate(eye.x + hl.dx, eye.y + hl.dy);
      ctx.rotate((hl.rotDeg || 0) * Math.PI / 180);
      ctx.scale(hl.rx, hl.ry);
      var rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      rg.addColorStop(0, 'rgba(255,255,255,' + hl.alpha + ')');
      rg.addColorStop(0.42, 'rgba(255,249,238,' + (hl.alpha * 0.55).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  window.EyeComposite = { drawEyeCard: drawEyeCard, getCard: getCard };
})();
