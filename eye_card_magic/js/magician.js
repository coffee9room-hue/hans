/* 마술사 화면
 *  - 겉보기: 관객 화면과 똑같은 깨끗한 사진 한 장 (공연 중에는 합성·가이드 모두 숨김)
 *  - 모양(색+무늬): 사진 위 4방향 스와이프  ↑♠  →♥  ↓♦  ←♣
 *  - 숫자/영문: 모양 스와이프 '직후에만' 켜지는 하단 45% 투명 4×4 엄지 그리드
 *      [ A ][ 2 ][ 3 ][ 4 ]
 *      [ 5 ][ 6 ][ 7 ][ 8 ]
 *      [ 9 ][10 ][ J ][ Q ]
 *      [취소][   K (2칸)  ][확정]
 *  - 확정(그리드 확정 또는 상단 더블탭) 전까지 관객 화면은 무조건 깨끗한 원본 사진.
 *  - 취소 또는 새 방향 스와이프 = 처음부터 덮어쓰기
 *  - 숨은 제스처
 *      좌상단 76px 안 3연속 탭      → 리허설(연습) 모드 ON/OFF (반투명 가이드 + 내 눈 미리보기 + 돋보기)
 *      우상단 76px 안 2연속 탭      → QR/방 오버레이 (관객 화면 지우기·다시 보내기·새 방)
 *      상단 22% 안쪽 더블탭        → 확정
 */
(function () {
  'use strict';
  var CFG = window.EYE_CARD_CONFIG, M = CFG.magician;
  var SUIT_SYM = { s: '♠', h: '♥', d: '♦', c: '♣' };
  var GRID = [['A', '2', '3', '4'], ['5', '6', '7', '8'], ['9', '10', 'J', 'Q']];

  var q = new URLSearchParams(location.search);
  var room = q.get('room') || localStorage.getItem('lucid_ec_last_room');
  if (!room) { location.replace('qr.html'); return; }
  room = window.EyeRadio.normalizeRoom(room);
  var serverIndex = parseInt(q.get('b'), 10);
  if (isNaN(serverIndex)) { serverIndex = parseInt(localStorage.getItem('lucid_ec_server'), 10); }
  if (isNaN(serverIndex)) serverIndex = CFG.radio.defaultServer;
  var calibrate = q.get('calibrate') === '1';

  var canvas = document.getElementById('stage');
  var guide = document.getElementById('guide');
  var grid = document.getElementById('grid');
  var info = document.getElementById('info');
  var loupe = document.getElementById('loupe');
  var lctx = loupe.getContext('2d');
  var qrOverlay = document.getElementById('qrOverlay');
  var qrBox = document.getElementById('qrBox');
  var qrRoom = document.getElementById('qrRoom');
  var qrUrl = document.getElementById('qrUrl');
  var qrStatus = document.getElementById('qrStatus');

  var stage = window.EyeStage.create(canvas, { gestures: false, calibrate: calibrate });

  /* ---------- 상태 ---------- */
  var st = { suit: null, rank: null };   // 아직 확정하지 않은 현재 선택
  var lastPublishedCard = null;          // 관객 화면에 지금 떠 있는 카드(null=깨끗)
  var lastPayload = null;
  var seqCounter = 0;
  var rehearsal = false, qrOpen = false;
  var publishes = [];                    // 테스트·기록용
  var statusText = '연결 중…';
  var lastConfirmAt = 0;

  /* ---------- 그리드 DOM ---------- */
  var rankCells = {};
  (function buildGrid() {
    function mk(text, row, col, cls) {
      var d = document.createElement('div');
      d.className = 'cell' + (cls ? ' ' + cls : '');
      d.style.gridRow = String(row);
      if (col.span) { d.style.gridColumn = col.start + ' / span ' + col.span; }
      else d.style.gridColumn = String(col);
      d.textContent = text;
      grid.appendChild(d);
      return d;
    }
    for (var r = 0; r < 3; r++) for (var c = 0; c < 4; c++) {
      rankCells[GRID[r][c]] = mk(GRID[r][c], r + 1, c + 1);
    }
    rankCells['__cancel'] = mk('취소', 4, 1, 'cancel');
    rankCells['K'] = mk('K', 4, { start: 2, span: 2 });
    rankCells['__confirm'] = mk('확정', 4, 4, 'confirm');
  })();

  /* ---------- 소리/진동 ---------- */
  var audioCtx = null;
  function ensureAudio() {
    if (!M.audioClick) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) { audioCtx = null; }
  }
  function buzz(pattern) {
    if (M.vibrate && navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) {} }
    if (M.audioClick && audioCtx) {
      try {
        var t = audioCtx.currentTime, o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.frequency.value = 1100; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.035);
        o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + 0.04);
      } catch (e) {}
    }
  }

  /* ---------- 전송 ---------- */
  function nextSeq() {
    var key = 'lucid_ec_seq_' + room, v = 0;
    try { v = parseInt(localStorage.getItem(key) || '0', 10) || 0; } catch (e) {}
    seqCounter = Math.max(v, seqCounter) + 1;
    try { localStorage.setItem(key, String(seqCounter)); } catch (e) {}
    return seqCounter;
  }

  function publishState(card) {
    var payload = {
      v: 1, room: room,
      suit: card ? card.suit : null,
      rank: card ? card.rank : null,
      seq: nextSeq(), ts: Date.now()
    };
    lastPayload = payload;
    publishes.push({ t: Date.now(), payload: payload, ok: null });
    var rec = publishes[publishes.length - 1];
    client.publish(payload).then(function () {
      rec.ok = true; rec.doneAt = Date.now();
      statusText = '전송됨 #' + payload.seq;
      updateInfo();
    }).catch(function (err) {
      rec.ok = false; rec.err = String(err);
      statusText = '전송 실패 — 자동 재시도';
      updateInfo();
      // 같은 payload 가 여전히 '가장 최근' 일 때만 한 번 재시도 (뒤늦은 재시도가 새 카드를 덮지 않게)
      setTimeout(function () {
        if (lastPayload === payload) client.publish(payload).catch(function () {});
      }, 1200);
    });
    return payload;
  }

  var client = window.EyeRadio.create({
    room: room, serverIndex: serverIndex,
    onStatus: function (s) { statusText = s.detail; updateInfo(); },
    onMessage: function () { /* 마술사 화면은 발행만 합니다 */ }
  });

  /* ---------- 동작 ---------- */
  function handleSwipe(dir) {
    var suit = M.suits[dir];
    if (!suit) return;
    if (lastPublishedCard) {          // 지난 판을 지우고 새 판 시작 → 관객 화면은 깨끗이
      lastPublishedCard = null;
      publishState(null);
    }
    st.suit = suit; st.rank = null;    // 다시 스와이프 = 처음부터 덮어쓰기
    buzz([14]);
    refresh();
  }
  function handleRank(rank) {
    if (!st.suit) return;
    st.rank = rank;
    buzz([9]);
    refresh();
  }
  function handleCancel() {
    st.suit = null; st.rank = null;
    buzz([8, 26, 8]);
    refresh();
  }
  function handleConfirm() {
    if (!st.suit || !st.rank) return;
    var now = performance.now();
    if (now - lastConfirmAt < 350) return;   // 더블탭 중복 방지
    lastConfirmAt = now;
    var card = { suit: st.suit, rank: st.rank };
    st.suit = null; st.rank = null;
    lastPublishedCard = card;
    publishState(card);
    buzz([12, 34, 70]);
    refresh();
  }

  function previewCard() {
    if (st.suit) return { suit: st.suit, rank: st.rank };
    return lastPublishedCard;
  }

  function refresh() {
    guide.classList.toggle('inactive', !st.suit);
    for (var rk in rankCells) {
      if (rk.indexOf('__') === 0) continue;
      rankCells[rk].classList.toggle('sel', !!(st.suit && st.rank === rk));
    }
    rankCells['__confirm'].classList.toggle('ready', !!(st.suit && st.rank));

    // 공연 중(rehearsal OFF)에는 마술사 폰도 무조건 깨끗한 사진만.
    if (rehearsal) {
      var pv = previewCard();
      if (pv && pv.suit) stage.setCard(pv.suit, pv.rank); else stage.setCard(null);
    } else {
      stage.setCard(null);
    }
    drawLoupe();
    updateInfo();
  }

  function updateInfo() {
    var sel = st.suit ? (SUIT_SYM[st.suit] + (st.rank ? st.rank : '–') + ' (미확정)')
      : (lastPublishedCard ? ('표시 중 ' + SUIT_SYM[lastPublishedCard.suit] + lastPublishedCard.rank) : '대기(깨끗)');
    info.textContent = '연습 모드 · 방 ' + room + ' · ' + statusText + ' · ' + sel;
    qrStatus.textContent = statusText + ' · ' + client.server.label;
  }

  function drawLoupe() {
    if (!rehearsal) return;
    var L = loupe.width;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.fillStyle = '#0b0908'; lctx.fillRect(0, 0, L, L);
    if (!stage.isReady()) return;
    var e = CFG.eyes[0], img = stage.image(), pv = previewCard();
    var k = (L * 0.64) / (2 * e.radius);
    lctx.save();
    lctx.translate(L / 2, L / 2); lctx.scale(k, k); lctx.translate(-e.x, -e.y);
    lctx.imageSmoothingEnabled = true; lctx.imageSmoothingQuality = 'high';
    var half = (L / 2) / k;
    lctx.drawImage(img, e.x - half, e.y - half, half * 2, half * 2, e.x - half, e.y - half, half * 2, half * 2);
    if (pv && pv.suit) window.EyeComposite.drawEyeCard(lctx, e, pv.suit, pv.rank, 1);
    lctx.restore();
  }

  function toggleRehearsal() {
    rehearsal = !rehearsal;
    document.body.classList.toggle('rehearsal', rehearsal);
    buzz([8, 30, 8]);
    refresh();
  }

  /* ---------- 입력(포인터) ---------- */
  var ptr = null, lastRehearsalTap = 0, rehearsalCount = 0, lastQRTap = 0, lastTopTap = null;

  canvas.addEventListener('pointerdown', function (e) {
    if (qrOpen) return;
    ensureAudio();
    if (ptr) { ptr.multi = true; resetTapSequences(); return; }
    ptr = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: false, multi: false };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    if (Math.hypot(e.clientX - ptr.x0, e.clientY - ptr.y0) > 10) ptr.moved = true;
  });
  canvas.addEventListener('pointerup', function (e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    var p = ptr; ptr = null;
    if (p.multi) return;
    var dt = performance.now() - p.t0;
    var dx = e.clientX - p.x0, dy = e.clientY - p.y0;
    var dist = Math.hypot(dx, dy);
    var ax = Math.abs(dx), ay = Math.abs(dy);
    if (dt <= 650 && dist >= M.swipeMinPx) {
      resetTapSequences();
      if (ax > ay * 1.35) handleSwipe(dx > 0 ? 'right' : 'left');
      else if (ay > ax * 1.35) handleSwipe(dy > 0 ? 'down' : 'up');
      return;                                   // 대각선처럼 애매한 방향은 무시
    }
    if (dt <= 520 && dist <= 18) handleTap(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointercancel', function (e) { if (ptr && e.pointerId === ptr.id) ptr = null; resetTapSequences(); });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  function resetTapSequences() { lastTopTap = null; lastQRTap = 0; lastRehearsalTap = 0; rehearsalCount = 0; }

  function handleTap(cx, cy) {
    var now = performance.now();
    var rect = canvas.getBoundingClientRect();
    var w = rect.width, h = rect.height;
    var x = cx - rect.left, y = cy - rect.top;
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    var rz = M.rehearsalZonePx, qz = M.qrZonePx;

    if (x <= rz && y <= rz) {                       // 좌상단 3연속 탭 → 리허설
      lastTopTap = null; lastQRTap = 0;
      if (now - lastRehearsalTap < 600) rehearsalCount++; else rehearsalCount = 1;
      lastRehearsalTap = now;
      if (rehearsalCount >= 3) { rehearsalCount = 0; lastRehearsalTap = 0; toggleRehearsal(); }
      return;
    }
    rehearsalCount = 0; lastRehearsalTap = 0;

    if (x >= w - qz && y <= qz) {                   // 우상단 2연속 탭 → QR 오버레이
      lastTopTap = null;
      if (now - lastQRTap < 450) { lastQRTap = 0; toggleQR(); } else lastQRTap = now;
      return;
    }
    lastQRTap = 0;

    if (y <= h * M.confirmTopRatio) {               // 상단 더블탭 → 확정
      if (lastTopTap && now - lastTopTap.t < 450 && Math.hypot(x - lastTopTap.x, y - lastTopTap.y) < 70) {
        lastTopTap = null; handleConfirm();
      } else lastTopTap = { t: now, x: x, y: y };
      return;
    }
    lastTopTap = null;

    if (!st.suit) return;                           // 그리드는 모양 스와이프 직후에만 활성
    var gy = h * (1 - M.gridHeightRatio);
    if (y < gy || y >= h) return;
    var col = Math.floor(x / (w / 4));
    var row = Math.floor((y - gy) / ((h - gy) / 4));
    if (col < 0 || col > 3 || row < 0 || row > 3) return;
    if (row < 3) { handleRank(GRID[row][col]); return; }
    if (col === 0) handleCancel();
    else if (col === 3) handleConfirm();
    else handleRank('K');
  }

  /* ---------- QR 오버레이 ---------- */
  function audienceUrl() {
    var base = location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
    return base + 'index.html?room=' + encodeURIComponent(room) + '&b=' + serverIndex;
  }
  function toggleQR(force) {
    qrOpen = (force === undefined) ? !qrOpen : !!force;
    qrOverlay.classList.toggle('open', qrOpen);
    if (qrOpen) renderQR();
  }
  function renderQR() {
    var url = audienceUrl();
    qrRoom.textContent = room;
    qrUrl.textContent = url;
    try {
      var qr = qrcode(0, 'M'); qr.addData(url); qr.make();
      qrBox.innerHTML = qr.createSvgTag(4, 2, '관객용 QR', '관객용 QR');
    } catch (e) { qrBox.textContent = 'QR 생성 실패'; }
    updateInfo();
  }
  document.getElementById('btnClose').addEventListener('click', function () { toggleQR(false); });
  document.getElementById('btnClear').addEventListener('click', function () {
    lastPublishedCard = null; st.suit = null; st.rank = null; publishState(null); refresh();
  });
  document.getElementById('btnResend').addEventListener('click', function () {
    if (lastPublishedCard) publishState(lastPublishedCard);
  });
  document.getElementById('btnNewRoom').addEventListener('click', function () { location.href = 'qr.html'; });

  window.addEventListener('keydown', function (e) {   // PC 테스트용 보조키(폰에서는 무관)
    if (e.key === 'r' || e.key === 'R') toggleRehearsal();
    if (e.key === 'q' || e.key === 'Q') toggleQR();
  });

  refresh();
  stage.whenReady(function () { refresh(); });

  window.__ec = {
    role: 'magician', room: room, serverIndex: serverIndex, stage: stage, client: client,
    publishes: publishes, getState: function () { return { st: st, lastPublishedCard: lastPublishedCard }; },
    getInfo: function () { return info.textContent; }, isRehearsal: function () { return rehearsal; },
    handleSwipe: handleSwipe, toggleRehearsal: toggleRehearsal, toggleQR: toggleQR
  };
})();
