/* 관객 화면 — 사진 한 장, UI 크롬 없음. 핀치 줌으로 눈동자를 확대하면 그 안에 카드가 있습니다. */
(function () {
  'use strict';
  var CFG = window.EYE_CARD_CONFIG;
  var q = new URLSearchParams(location.search);
  var room = window.EyeRadio.normalizeRoom(q.get('room'));
  var serverIndex = parseInt(q.get('b'), 10); if (isNaN(serverIndex)) serverIndex = CFG.radio.defaultServer;
  var calibrate = q.get('calibrate') === '1';

  var canvas = document.getElementById('stage');
  var stage = window.EyeStage.create(canvas, { gestures: true, calibrate: calibrate });

  var lastSeq = 0, current = null, log = [], lastSource = null;

  var client = window.EyeRadio.create({
    room: room,
    serverIndex: serverIndex,
    onMessage: function (state, source) {
      apply(state, source);
    },
    onStatus: function (s) {
      log.push({ kind: 'status', t: Date.now(), s: s });
      if (log.length > 200) log.shift();
    }
  });

  function validRank(r) {
    return ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].indexOf(String(r)) >= 0;
  }

  function apply(state, source) {
    if (!state || typeof state !== 'object') return;
    if (state.v !== undefined && state.v !== 1) return;
    if (!Number.isSafeInteger(state.seq) || state.seq < 1 || state.seq > 1000000000) return;
    if (String(state.room || '').toUpperCase() !== room) return;   // room 없는 메시지도 거부
    if (state.seq <= lastSeq) return;

    // 깨끗한 상태(초기화)
    if (state.suit === null || state.suit === undefined || state.suit === '') {
      if (state.rank !== null && state.rank !== undefined && state.rank !== '') return;
      lastSeq = state.seq; current = null; lastSource = source;
      stage.setCard(null);
      log.push({ kind: 'apply', seq: state.seq, card: null, src: source, t: Date.now(), ts: state.ts || null });
      if (log.length > 200) log.shift();
      return;
    }
    if (['s', 'h', 'd', 'c'].indexOf(state.suit) < 0 || !validRank(state.rank)) return;

    lastSeq = state.seq;
    current = { suit: state.suit, rank: String(state.rank) };
    lastSource = source;
    stage.setCard(current.suit, current.rank);
    log.push({ kind: 'apply', seq: state.seq, card: current, src: source, t: Date.now(), ts: state.ts || null });
    if (log.length > 200) log.shift();
  }

  window.__ec = {
    role: 'audience', room: room, serverIndex: serverIndex, client: client, stage: stage, log: log,
    getCard: function () { return current; },
    getLastSeq: function () { return lastSeq; }
  };
})();
