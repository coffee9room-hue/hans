/* 마술사 화면
 *  - 겉보기: 관객 화면과 똑같은 깨끗한 사진 한 장
 *  - 모양(색+무늬): 사진 위 4방향 스와이프  ↑♠  →♥  ↓♦  ←♣
 *  - 숫자/영문: 모양 스와이프 '직후에만' 켜지는 하단 45% 투명 4×4 엄지 그리드
 *      [ A ][ 2 ][ 3 ][ 4 ]
 *      [ 5 ][ 6 ][ 7 ][ 8 ]
 *      [ 9 ][10 ][ J ][ Q ]
 *      [취소][   K (2칸)  ][확정]
 *  - 확정(그리드 확정 또는 상단 더블탭) 전까지 관객 화면은 무조건 깨끗한 원본 사진.
 *  - 취소 또는 새 방향 스와이프 = 처음부터 덮어쓰기
 *
 *  가이드 3단계 (좌상단 76px 안 3연속 탭으로 순환: 은은 → 연습 → 완전 투명 → 은은)
 *    ① subtle   (기본) : 스와이프 전 깨끗, 스와이프 뒤에만 하단 45%에 극저대비 점 격자 + 희미한 라벨
 *    ② practice        : 뚜렷한 4×4 가이드 + 상단 돋보기 미리보기 + 상태 알약
 *    ③ hidden          : 아무것도 안 보이는 완전 투명(기존 공연 모드)
 *    선택은 localStorage에 저장되고, qr.html에서 ?guide=subtle|practice|hidden&op=0.18 로 넘길 수 있음.
 *
 *  진동(Android): 모양 [35] · 숫자 [22] · 취소 [20,40,20] · 확정 [50,35,50] · 전송 성공 [90] · 실패 [30,50,30,50,30]
 *  초미세 시각 피드백: 우하단 7px 상태 점(모양=회검정/옅은 버건디, 숫자=흰 점 1회 깜빡, 성공=초록 0.8초, 실패=주황 3회)
 *                     좌상단 미세 텍스트 ♥7? → ♥7✓ (2초 뒤 자동 페이드아웃, 은은/연습 모드)
 *      우상단 76px 안 2연속 탭      → QR/방 오버레이 (관객 화면 지우기·다시 보내기·새 방)
 *      상단 22% 안쪽 더블탭        → 확정
 */
(function () {
  'use strict';
  var CFG = window.EYE_CARD_CONFIG, M = CFG.magician;
  var SUIT_SYM = { s: '♠', h: '♥', d: '♦', c: '♣' };
  var GRID = [['A', '2', '3', '4'], ['5', '6', '7', '8'], ['9', '10', 'J', 'Q']];
  var GUIDE_MODES = ['subtle', 'practice', 'hidden'];
  var GUIDE_LABEL = { subtle: '은은 가이드', practice: '연습 모드', hidden: '완전 투명' };
  var G = M.guide || {};
  var PAT = M.patterns || {};
  PAT.suit = PAT.suit || [35]; PAT.rank = PAT.rank || [22]; PAT.cancel = PAT.cancel || [20, 40, 20];
  PAT.confirm = PAT.confirm || [50, 35, 50]; PAT.sent = PAT.sent || [90]; PAT.fail = PAT.fail || [30, 50, 30, 50, 30];
  PAT.mode = PAT.mode || [18];
  function normMode(v) { v = String(v || '').toLowerCase(); return GUIDE_MODES.indexOf(v) >= 0 ? v : null; }
  function clampOp(v) {
    if (typeof v !== 'number' || isNaN(v)) return null;
    return Math.round(Math.max(G.minOpacity || 0.05, Math.min(G.maxOpacity || 0.45, v)) * 1000) / 1000;
  }

  var q = new URLSearchParams(location.search);
  var room = q.get('room') || localStorage.getItem('lucid_ec_last_room');
  if (!room) { location.replace('qr.html'); return; }
  room = window.EyeRadio.normalizeRoom(room);
  var serverIndex = parseInt(q.get('b'), 10);
  if (isNaN(serverIndex)) {
    /* 기기에 저장된 서버 번호는 서버 순서(config.radio.serverOrderVersion)가 같을 때만 사용.
       순서가 바뀌면 옛 번호가 다른 서버를 가리킬 수 있어 기본 서버로 돌아갑니다. */
    var savedIdx = NaN, savedVer = null;
    try {
      savedVer = localStorage.getItem('lucid_ec_server_ver');
      if (savedVer === String(CFG.radio.serverOrderVersion || 0)) savedIdx = parseInt(localStorage.getItem('lucid_ec_server'), 10);
    } catch (e) {}
    serverIndex = savedIdx;
  }
  if (isNaN(serverIndex) || serverIndex < 0 || serverIndex >= CFG.radio.servers.length) serverIndex = CFG.radio.defaultServer;
  var calibrate = q.get('calibrate') === '1';

  /* ---------- 가이드 모드/농도: 주소 파라미터 > 저장값 > 기본값(은은) ---------- */
  var storedMode = null, storedOp = null;
  try {
    storedMode = normMode(localStorage.getItem('lucid_ec_guide'));
    storedOp = clampOp(parseFloat(localStorage.getItem('lucid_ec_guide_op')));
  } catch (e) {}
  var guideMode = normMode(q.get('guide')) || storedMode || normMode(G.defaultMode) || 'subtle';
  var guideOp = clampOp(parseFloat(q.get('op')));
  if (guideOp === null) guideOp = (storedOp !== null) ? storedOp : (G.defaultOpacity || 0.18);
  function saveGuide() {
    try {
      localStorage.setItem('lucid_ec_guide', guideMode);
      localStorage.setItem('lucid_ec_guide_op', String(guideOp));
    } catch (e) {}
  }
  saveGuide();   // 주소로 들어온 설정도 다음 접속을 위해 저장
  /* 주소의 guide/op 는 첫 진입에만 쓰고 주소창에서 지운다 → 이후 새로고침·재방문에선 3연탭으로 바꾼 저장값이 유지됨 */
  try {
    if (q.has('guide') || q.has('op')) {
      var clean = new URL(location.href);
      clean.searchParams.delete('guide'); clean.searchParams.delete('op');
      history.replaceState(null, '', clean.toString());
    }
  } catch (e) {}

  var canvas = document.getElementById('stage');
  var guide = document.getElementById('guide');
  var grid = document.getElementById('grid');
  var info = document.getElementById('info');
  var loupe = document.getElementById('loupe');
  var lctx = loupe.getContext('2d');
  var micro = document.getElementById('micro');
  var dot = document.getElementById('dot');
  var qrOverlay = document.getElementById('qrOverlay');
  var qrBox = document.getElementById('qrBox');
  var qrRoom = document.getElementById('qrRoom');
  var qrUrl = document.getElementById('qrUrl');
  var qrStatus = document.getElementById('qrStatus');

  /* 마술사 화면은 미리보기 용도라 확대 연동 페이드인(zoomReveal)을 끈다 → 연습 모드에서 1x 여도 카드가 그대로 보임.
     (관객 화면 index.html 은 기본 적용: 2.5x 부터 서서히, 6x 이상에서 완전히 드러남) */
  var stage = window.EyeStage.create(canvas, { gestures: false, calibrate: calibrate, zoomReveal: false });

  /* ---------- 상태 ---------- */
  var st = { suit: null, rank: null };   // 아직 확정하지 않은 현재 선택
  var lastPublishedCard = null;          // 관객 화면에 지금 떠 있는 카드(null=깨끗)
  var lastPayload = null;
  var seqCounter = 0;
  var qrOpen = false;
  var publishes = [];                    // 테스트·기록용
  var vibeLog = [];                      // 테스트·기록용 (진동 패턴 호출 기록)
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
  function buzz(pat, kind) {
    var arr = (pat && pat.length) ? pat : [20];
    vibeLog.push({ t: Math.round(performance.now()), kind: kind || '', pattern: arr.slice() });
    if (vibeLog.length > 200) vibeLog.shift();
    if (M.vibrate && navigator.vibrate) { try { navigator.vibrate(arr); } catch (e) {} }
    if (M.audioClick && audioCtx) {
      try {
        var t = audioCtx.currentTime, o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.frequency.value = 1100; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.035);
        o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + 0.04);
      } catch (e) {}
    }
  }

  /* ---------- 초미세 시각 피드백: 우하단 7px 점 ---------- */
  var dotTimer = 0;
  function dotIdle() {
    clearTimeout(dotTimer); dotTimer = 0;
    dot.className = 'idle';
  }
  function dotHold(cls, ms) {
    clearTimeout(dotTimer);
    if (guideMode === 'hidden') ms = Math.min(ms, 500);   // 완전 투명: 아주 약하게 0.5초만
    dot.className = cls + ' flash';
    dotTimer = setTimeout(function () { dot.className = 'idle'; dotTimer = 0; }, ms);
  }
  function dotBlink(cls, times) {
    clearTimeout(dotTimer);
    dot.className = '';
    void dot.offsetWidth;                                   // 같은 칸을 460ms 안에 다시 눌러도 애니메이션이 다시 시작되게
    var ms = times >= 3 ? 940 : 460;
    if (guideMode === 'hidden' && times < 3) ms = Math.min(ms, 500);
    dot.className = cls + (times >= 3 ? ' blink3' : ' blink1');
    dotTimer = setTimeout(function () { dot.className = 'idle'; dotTimer = 0; }, ms);
  }
  /* 확정 진동 [50,35,50](135ms)이 끝난 뒤에 성공 진동 [90]이 울리도록 살짝 늦춘다.
     (navigator.vibrate 는 새 호출이 이전 패턴을 끊어 버려서, 응답이 빠르면 확정/성공이 섞임) */
  function sentBuzz(payload) {
    var wait = Math.max(0, 320 - (performance.now() - lastConfirmAt));
    if (wait <= 0) { buzz(PAT.sent, 'sent'); return; }
    setTimeout(function () { if (lastPayload === payload) buzz(PAT.sent, 'sent'); }, wait);
  }

  /* ---------- 초미세 텍스트: ♥7? → ♥7✓ (2초 뒤 자동 페이드아웃) ---------- */
  var microHideTimer = 0, microRestoreTimer = 0;
  function microShow(text, autoHideMs) {
    clearTimeout(microHideTimer);
    clearTimeout(microRestoreTimer);
    micro.textContent = text || '';
    micro.classList.toggle('show', !!text);
    if (text && autoHideMs) {
      microHideTimer = setTimeout(function () { micro.classList.remove('show'); }, autoHideMs);
    }
  }
  function microHide() { microShow('', 0); }

  /* ---------- 전송 ---------- */
  function nextSeq() {
    var key = 'lucid_ec_seq_' + room, v = 0;
    try { v = parseInt(localStorage.getItem(key) || '0', 10) || 0; } catch (e) {}
    seqCounter = Math.max(v, seqCounter) + 1;
    try { localStorage.setItem(key, String(seqCounter)); } catch (e) {}
    return seqCounter;
  }

  /* 오류에서 HTTP 상태코드 꼬리표를 뽑습니다: 'HTTP 429' 또는 'HTTP 429(42904)' */
  function httpTag(err) {
    if (err && err.status) return 'HTTP ' + err.status + (err.code ? '(' + err.code + ')' : '');
    var m = String((err && err.message) || err || '').match(/HTTP\s+(\d{3})(?:\s*\((\d+)\))?/);
    return m ? ('HTTP ' + m[1] + (m[2] ? '(' + m[2] + ')' : '')) : '';
  }
  function errText(err) { return String((err && err.message) || err || ''); }

  /* fb = { label } 이 있으면 '확정' 피드백(진동·점·텍스트)까지 담당 */
  function publishState(card, fb) {
    var payload = {
      v: 1, room: room,
      suit: card ? card.suit : null,
      rank: card ? card.rank : null,
      seq: nextSeq(), ts: Date.now()
    };
    lastPayload = payload;
    var rec = { t: Date.now(), payload: payload, ok: null, retries: 0, doneAt: null };
    publishes.push(rec);
    if (publishes.length > 50) publishes.shift();

    function onOk() {
      rec.ok = true; rec.doneAt = Date.now();
      statusText = '전송됨 #' + payload.seq;
      updateInfo();
      if (lastPayload === payload) {
        if (fb) {
          sentBuzz(payload);
          dotHold('k-ok', 800);
          microShow(fb.label + '✓', 2000);
        } else if (!card && micro.textContent === '지움✗') {
          restoreMicro();                               // 지우기 실패 표시가 있었다면 지금 선택 상태로 복구
        }
      }
    }
    function onFail(err) {
      var tag = httpTag(err);
      rec.ok = false; rec.err = errText(err); rec.status = (err && err.status) || 0; rec.code = (err && err.code) || ''; rec.httpTag = tag;
      statusText = '전송 실패' + (tag ? ' ' + tag : '') + ' — 자동 재시도';
      updateInfo();
      try { console.warn('[눈동자카드] 전송 실패 ' + (tag || '') + ' · ' + client.server.label + ' · #' + payload.seq + ' · ' + rec.err); } catch (e) {}
      if (lastPayload === payload && (fb || !card)) {   // 확정·재전송·지우기 실패 모두 알림
        buzz(PAT.fail, 'fail');
        dotBlink('k-fail', 3);
        microShow(fb ? fb.label + '✗' : '지움✗');
      }
      // 같은 payload 가 여전히 '가장 최근' 일 때만 한 번 재시도 (뒤늦은 재시도가 새 카드를 덮지 않게)
      setTimeout(function () {
        if (lastPayload !== payload) return;
        rec.retries++;
        client.publish(payload).then(function () {
          rec.ok = true; rec.doneAt = Date.now();
          statusText = '전송됨 #' + payload.seq;
          updateInfo();
          if (lastPayload === payload) {
            if (fb) {
              sentBuzz(payload);
              dotHold('k-ok', 800);
              microShow(fb.label + '✓', 2000);
            } else if (!card && micro.textContent === '지움✗') {
              restoreMicro();
            }
          }
        }).catch(function (e2) {
          var tag2 = httpTag(e2);
          rec.ok = false; rec.retryErr = errText(e2); rec.retryStatus = (e2 && e2.status) || 0; rec.retryCode = (e2 && e2.code) || ''; rec.retryHttpTag = tag2;
          statusText = '전송 실패' + (tag2 ? ' ' + tag2 : '') + ' — 연결 확인';
          updateInfo();
          try { console.warn('[눈동자카드] 재시도 실패 ' + (tag2 || '') + ' · ' + client.server.label + ' · #' + payload.seq + ' · ' + rec.retryErr); } catch (e) {}
          if (lastPayload === payload && (fb || !card)) {
            buzz(PAT.fail, 'fail');
            dotBlink('k-fail', 3);
            microShow(fb ? fb.label + '✗' : '지움✗');
          }
        });
      }, 1200);
    }
    client.publish(payload).then(onOk, onFail);
    return payload;
  }

  var client = window.EyeRadio.create({
    room: room, serverIndex: serverIndex,
    onStatus: function (s) { statusText = s.detail; updateInfo(); },
    onMessage: function () { /* 마술사 화면은 발행만 합니다 */ }
  });

  /* ---------- 동작 ---------- */
  function isPractice() { return guideMode === 'practice'; }

  function handleSwipe(dir) {
    var suit = M.suits[dir];
    if (!suit) return;
    if (lastPublishedCard) {          // 지난 판을 지우고 새 판 시작 → 관객 화면은 깨끗이
      lastPublishedCard = null;
      publishState(null);
    }
    st.suit = suit; st.rank = null;    // 다시 스와이프 = 처음부터 덮어쓰기
    buzz(PAT.suit, 'suit');
    dotHold((suit === 's' || suit === 'c') ? 'k-dark' : 'k-red', 500);   // 스페이드/클로버=회검정, 하트/다이아=옅은 버건디
    microShow(SUIT_SYM[suit] + '?', 0);
    refresh();
  }
  function handleRank(rank) {
    if (!st.suit || !rankCells[rank] || rank.indexOf('__') === 0) return;
    st.rank = rank;
    buzz(PAT.rank, 'rank');
    dotBlink('k-rank', 1);             // 흰 점 1회 깜빡
    flashCell(rank);                   // 손가락을 뗀 그 칸만 0.25s 옅게 하이라이트
    microShow(SUIT_SYM[st.suit] + rank + '?', 0);
    refresh();
  }
  function handleCancel() {
    if (!st.suit) return;
    st.suit = null; st.rank = null;
    buzz(PAT.cancel, 'cancel');
    dotIdle();
    microHide();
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
    var label = SUIT_SYM[card.suit] + card.rank;
    buzz(PAT.confirm, 'confirm');      // 확정 탭(전송 시작)
    microShow(label + '…', 0);         // 전송 중 표시
    publishState(card, { label: label });   // 성공 [90]+초록 점 0.8s, 실패 [30,50,30,50,30]+주황 3회
    refresh();
  }
  function flashCell(key) {
    var el = rankCells[key];
    if (!el) return;
    el.classList.remove('tapped');
    void el.offsetWidth;               // 애니메이션 재시작
    el.classList.add('tapped');
    setTimeout(function () { el.classList.remove('tapped'); }, 260);
  }

  function previewCard() {
    if (st.suit) return { suit: st.suit, rank: st.rank };
    return lastPublishedCard;
  }

  function refresh() {
    guide.classList.toggle('inactive', !st.suit);   // 은은: 스와이프 전 opacity 0 / 연습: 점선 격자 흐리게
    for (var rk in rankCells) {
      if (rk.indexOf('__') === 0) continue;
      rankCells[rk].classList.toggle('sel', !!(st.suit && st.rank === rk));
    }
    rankCells['__confirm'].classList.toggle('ready', !!(st.suit && st.rank));

    // 사진 속 눈 미리보기(합성)는 '연습 모드'에서만. 은은/완전 투명에서는 마술사 폰도 깨끗한 사진만.
    if (isPractice()) {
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
    if (!isPractice()) return;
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

  /* ---------- 가이드 모드 전환 ---------- */
  function applyGuide() {
    document.documentElement.style.setProperty('--guide-op', String(guideOp));
    document.body.setAttribute('data-guide', guideMode);
    refresh();
  }
  function setGuide(mode, op) {
    var m = normMode(mode);
    if (m) guideMode = m;
    if (op !== undefined && op !== null) { var o = clampOp(parseFloat(op)); if (o !== null) guideOp = o; }
    saveGuide();
    applyGuide();
  }
  function cycleGuide() {
    var i = GUIDE_MODES.indexOf(guideMode);
    guideMode = GUIDE_MODES[(i + 1) % GUIDE_MODES.length];
    saveGuide();
    applyGuide();
    buzz(PAT.mode, 'mode');
    if (guideMode !== 'hidden') {
      microShow('가이드 · ' + GUIDE_LABEL[guideMode], 1200);
      microRestoreTimer = setTimeout(function () { restoreMicro(); }, 1220);
    }
  }
  function restoreMicro() {
    if (st.suit) { microShow(SUIT_SYM[st.suit] + (st.rank || '') + '?', 0); return; }
    if (lastPublishedCard) {
      var label = SUIT_SYM[lastPublishedCard.suit] + lastPublishedCard.rank;
      if (micro.textContent === label + '✓') return;     // 방금 성공 표시는 그대로 두고 자체 2초 타이머에 맡김
      var rec = publishes[publishes.length - 1];
      if (rec && rec.payload && rec.payload.suit === lastPublishedCard.suit && rec.ok === false) { microShow(label + '✗', 0); return; }
      if (rec && rec.payload && rec.payload.suit === lastPublishedCard.suit && rec.ok === null) { microShow(label + '…', 0); return; }
    }
    microHide();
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

  /* 그리드는 실제 DOM 칸 사각형 기준으로 판정 → 점 격자/라벨이 보이는 칸과 손가락 히트박스가 정확히 일치.
     칸 사이 6px 틈·가장자리 여백은 가장 가까운 칸에 붙여서 오타(빗나감)를 줄입니다. */
  function hitCell(cx, cy) {
    var gr = guide.getBoundingClientRect();
    if (cy < gr.top - 2 || cy > gr.bottom + 2) return null;
    var best = null, bestD = 1e9;
    for (var k in rankCells) {
      var r = rankCells[k].getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      var ddx = Math.max(r.left - cx, 0, cx - r.right);
      var ddy = Math.max(r.top - cy, 0, cy - r.bottom);
      var d = Math.sqrt(ddx * ddx + ddy * ddy);
      if (d < bestD) { bestD = d; best = k; }
    }
    return bestD <= 40 ? best : null;
  }

  function handleTap(cx, cy) {
    var now = performance.now();
    var rect = canvas.getBoundingClientRect();
    var w = rect.width, h = rect.height;
    var x = cx - rect.left, y = cy - rect.top;
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    var rz = M.rehearsalZonePx, qz = M.qrZonePx;

    if (x <= rz && y <= rz) {                       // 좌상단 3연속 탭 → 가이드 3단계 순환
      lastTopTap = null; lastQRTap = 0;
      if (now - lastRehearsalTap < 600) rehearsalCount++; else rehearsalCount = 1;
      lastRehearsalTap = now;
      if (rehearsalCount >= 3) { rehearsalCount = 0; lastRehearsalTap = 0; cycleGuide(); }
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
    var key = hitCell(cx, cy);
    if (!key) return;
    if (key === '__cancel') { handleCancel(); return; }
    if (key === '__confirm') { handleConfirm(); return; }
    handleRank(key);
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
    lastPublishedCard = null; st.suit = null; st.rank = null; publishState(null); microHide(); dotIdle(); refresh();
  });
  document.getElementById('btnResend').addEventListener('click', function () {
    if (lastPublishedCard) publishState(lastPublishedCard, { label: SUIT_SYM[lastPublishedCard.suit] + lastPublishedCard.rank });
  });
  document.getElementById('btnNewRoom').addEventListener('click', function () { location.href = 'qr.html'; });

  window.addEventListener('keydown', function (e) {   // PC 테스트용 보조키(폰에서는 무관)
    if (e.key === 'r' || e.key === 'R') cycleGuide();
    if (e.key === 'q' || e.key === 'Q') toggleQR();
  });

  applyGuide();
  stage.whenReady(function () { refresh(); });

  window.__ec = {
    role: 'magician', room: room, serverIndex: serverIndex, stage: stage, client: client,
    publishes: publishes, vibeLog: vibeLog,
    getState: function () { return { st: st, lastPublishedCard: lastPublishedCard }; },
    getInfo: function () { return info.textContent; },
    getStatusText: function () { return statusText; },
    getGuideMode: function () { return guideMode; },
    getGuideOp: function () { return guideOp; },
    setGuide: setGuide, cycleGuide: cycleGuide,
    isRehearsal: function () { return isPractice(); },
    handleSwipe: handleSwipe, handleRank: handleRank, handleCancel: handleCancel, handleConfirm: handleConfirm,
    toggleQR: toggleQR, hitCell: hitCell
  };
})();
