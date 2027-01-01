/* 카드 그림(벡터) — 작은 눈동자 안에서도 무늬·숫자가 읽히도록 단순·굵게 그립니다.
 * 결과물은 고해상도 오프스크린 캔버스(높이 512px)라 확대해도 깨지지 않습니다. */
(function () {
  'use strict';
  var CFG = window.EYE_CARD_CONFIG;
  var CARD_H = 512;
  var WIDTH_RATIO = 1 / CFG.card.aspect; // 가로 / 세로

  function heartBody(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(0, 0.92 * s);
    ctx.bezierCurveTo(-0.20 * s, 0.70 * s, -0.95 * s, 0.32 * s, -0.95 * s, -0.28 * s);
    ctx.bezierCurveTo(-0.95 * s, -0.80 * s, -0.36 * s, -1.02 * s, 0, -0.50 * s);
    ctx.bezierCurveTo(0.36 * s, -1.02 * s, 0.95 * s, -0.80 * s, 0.95 * s, -0.28 * s);
    ctx.bezierCurveTo(0.95 * s, 0.32 * s, 0.20 * s, 0.70 * s, 0, 0.92 * s);
    ctx.closePath();
    ctx.fill();
  }

  function drawHeart(ctx, s) {
    heartBody(ctx, s);
  }

  function drawSpade(ctx, s) {
    // 몸통 = 뒤집은 하트
    ctx.save();
    ctx.scale(1, -1);
    heartBody(ctx, 0.78 * s);
    ctx.restore();
    // 줄기
    ctx.beginPath();
    ctx.moveTo(0, 0.08 * s);
    ctx.bezierCurveTo(0.08 * s, 0.50 * s, 0.16 * s, 0.82 * s, 0.36 * s, 1.02 * s);
    ctx.lineTo(-0.36 * s, 1.02 * s);
    ctx.bezierCurveTo(-0.16 * s, 0.82 * s, -0.08 * s, 0.50 * s, 0, 0.08 * s);
    ctx.closePath();
    ctx.fill();
  }

  function drawDiamond(ctx, s) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.10 * s;
    ctx.beginPath();
    ctx.moveTo(0, -1.0 * s);
    ctx.quadraticCurveTo(0.16 * s, -0.52 * s, 0.78 * s, 0);
    ctx.quadraticCurveTo(0.16 * s, 0.52 * s, 0, 1.0 * s);
    ctx.quadraticCurveTo(-0.16 * s, 0.52 * s, -0.78 * s, 0);
    ctx.quadraticCurveTo(-0.16 * s, -0.52 * s, 0, -1.0 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  function drawClub(ctx, s) {
    var r = 0.40 * s;
    ctx.beginPath(); ctx.arc(0, -0.52 * s, r, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-0.46 * s, 0.02 * s, r, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0.46 * s, 0.02 * s, r, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -0.02 * s, r * 0.86, 0, Math.PI * 2); ctx.fill();
    // 줄기
    ctx.beginPath();
    ctx.moveTo(0, 0.10 * s);
    ctx.bezierCurveTo(0.07 * s, 0.52 * s, 0.15 * s, 0.82 * s, 0.34 * s, 1.02 * s);
    ctx.lineTo(-0.34 * s, 1.02 * s);
    ctx.bezierCurveTo(-0.15 * s, 0.82 * s, -0.07 * s, 0.52 * s, 0, 0.10 * s);
    ctx.closePath();
    ctx.fill();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function suitColor(suit) {
    return (suit === 'h' || suit === 'd') ? CFG.card.red : CFG.card.ink;
  }

  /* 카드 한 장을 그린 오프스크린 캔버스를 돌려줍니다. rank 가 null 이면 무늬만 그립니다. */
  function makeCard(suit, rank) {
    var W = Math.round(CARD_H * WIDTH_RATIO);
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = CARD_H;
    var ctx = cv.getContext('2d');
    var color = suitColor(suit);

    // 종이 바탕
    var g = ctx.createLinearGradient(0, 0, W * 0.35, CARD_H);
    g.addColorStop(0, '#fffdf7');
    g.addColorStop(0.55, CFG.card.paper);
    g.addColorStop(1, '#ece4d2');
    roundRectPath(ctx, 3, 3, W - 6, CARD_H - 6, W * CFG.card.cornerRatio);
    ctx.fillStyle = g; ctx.fill();
    // 테두리
    ctx.lineWidth = Math.max(5, W * 0.022);
    ctx.strokeStyle = 'rgba(38,26,18,0.55)';
    ctx.stroke();

    // 안쪽 얇은 선 (작은 카드에서도 '카드'라는 느낌을 주는 프레임)
    roundRectPath(ctx, W * 0.085, W * 0.085, W * 0.83, CARD_H - W * 0.17, W * CFG.card.cornerRatio * 0.62);
    ctx.lineWidth = Math.max(2, W * 0.008);
    ctx.strokeStyle = 'rgba(120,95,70,0.35)';
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.strokeStyle = color;

    // 숫자/영문
    if (rank) {
      var label = String(rank);
      var size = label.length >= 2 ? CARD_H * 0.255 : CARD_H * 0.30;
      ctx.font = '900 ' + size + 'px "Arial Black", "Helvetica Neue", Arial, "Noto Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, W / 2, CARD_H * 0.305);
    }

    // 무늬 (겹침 없이 정가운데)
    var s = CARD_H * (rank ? 0.205 : 0.26);
    ctx.save();
    ctx.translate(W / 2, CARD_H * (rank ? 0.685 : 0.5));
    if (suit === 'h') drawHeart(ctx, s);
    else if (suit === 's') drawSpade(ctx, s);
    else if (suit === 'd') drawDiamond(ctx, s);
    else drawClub(ctx, s);
    ctx.restore();

    return cv;
  }

  window.CardArt = { makeCard: makeCard, WIDTH_RATIO: WIDTH_RATIO, CARD_H: CARD_H };
})();
