/* 실시간 상태 전달 — 서버 0원 · 가입 없음
 *
 *  1) 전파(기본): ntfy 규격 공개 서버 (기본 ntfy.adminforge.de / 예비 ntfy.envs.net)
 *     - 발행:  POST {base}/{topic}  (본문 = JSON 문자열, text/plain → CORS 사전요청 없음)
 *              실패 응답이면 HTTP 상태코드와 ntfy 오류코드(예: HTTP 429 (42904))를 Error 에 담아 던집니다.
 *     - 구독:  EventSource {base}/{topic}/sse?since=all|{lastId}
 *              (서버 캐시 12시간을 다시 보내 줘서 늦게 접속한 관객도 최신 상태를 바로 받음)
 *     ※ ntfy.sh 공식 서버는 외부 웹페이지 발행(Origin 헤더)을 403 blocked 로 막아서 쓰지 않습니다(2027-01-01 실측).
 *     ※ ntfy.envs.net 은 서버 전체 토픽 수 한도 초과 시 HTTP 429 {code:42904} 로 새 토픽 발행을 거부해서(실측)
 *        예비로 내렸습니다. 기본은 ntfy.adminforge.de (config.js servers[0], defaultServer: 0).
 *  2) 전파(예비): MQTT over WSS (EMQX / HiveMQ) — 여럿이 한 와이파이에 몰릴 때 대안, retained 로 복구
 *  3) 같은 기기 폴백: BroadcastChannel + localStorage (인터넷 없이 같은 폰/PC의 다른 탭끼리)
 *
 *  ※ 2027-01-01 ChatGPT 교차검증 지적 반영: SSE 수동 재연결은 CLOSED(readyState 2)일 때만,
 *    재연결 시 기존 EventSource 폐기, 폴링은 세대번호+AbortController로 중복/누수 방지,
 *    since 는 마지막 메시지 id 가 있으면 그 id 부터 받도록 합니다.
 */
(function () {
  'use strict';
  var CFG = window.EYE_CARD_CONFIG;

  function create(opts) {
    var R = CFG.radio;
    var room = opts.room;
    var topic = R.topicPrefix + room;
    var idx = clampInt(opts.serverIndex, 0, R.servers.length - 1);
    var srv = R.servers[idx];
    var closed = false;
    var st = { connected: false, detail: '연결 중…', transport: srv.type, server: srv.label, polls: 0, lastError: null, lastErrorAt: 0 };

    function clampInt(v, a, b) { v = parseInt(v, 10); if (isNaN(v)) v = a; return v < a ? a : (v > b ? b : v); }
    function emitStatus() { if (opts.onStatus) { try { opts.onStatus({ connected: st.connected, detail: st.detail, transport: st.transport, server: st.server }); } catch (e) {} } }
    function deliver(state, source) { if (closed || !state || typeof state !== 'object') return; if (opts.onMessage) opts.onMessage(state, source); }
    function setConn(ok, detail) { var changed = (st.connected !== ok) || (st.detail !== detail); st.connected = ok; st.detail = detail; if (changed) emitStatus(); }

    /* ---------- 3) 로컬(같은 기기) ---------- */
    var bc = null;
    try { if ('BroadcastChannel' in window) bc = new BroadcastChannel('lucid_ec_' + room); } catch (e) { bc = null; }
    if (bc) bc.onmessage = function (ev) { var d = ev.data; if (d && d.kind === 'state' && d.state) deliver(d.state, 'local'); };
    var storageKey = 'lucid_ec_state_' + room;
    function onStorage(ev) {
      if (ev.key === storageKey && ev.newValue) {
        try { var d = JSON.parse(ev.newValue); if (d && d.state) deliver(d.state, 'local'); } catch (e) {}
      }
    }
    window.addEventListener('storage', onStorage);
    function localPublish(state) {
      if (bc) { try { bc.postMessage({ kind: 'state', state: state, t: Date.now() }); } catch (e) {} }
      try { localStorage.setItem(storageKey, JSON.stringify({ state: state, t: Date.now() })); } catch (e) {}
    }

    /* ---------- 1) ntfy ---------- */
    var es = null, pollTimer = null, lastId = null, retryTimer = null;
    var pollAbort = null, pollGen = 0, errSince = 0;

    function ntfyUrl(path) { return srv.base.replace(/\/$/, '') + '/' + encodeURIComponent(topic) + path; }
    function parseState(raw) {
      if (typeof raw !== 'string') return null;
      var s; try { s = JSON.parse(raw); } catch (e) { return null; }
      return (s && typeof s === 'object') ? s : null;
    }
    function disposeSSE() {
      if (!es) return;
      es.onopen = null; es.onerror = null; es.onmessage = null;
      try { es.close(); } catch (e) {}
      es = null;
    }

    function connectNtfy() {
      if (closed || es) return;
      var url = ntfyUrl('/sse?since=' + encodeURIComponent(lastId || 'all'));
      try { es = new EventSource(url); }
      catch (e) { setConn(false, 'SSE 생성 실패'); scheduleReconnect(connectNtfy, 3000); return; }
      var me = es;   // 이 연결 전용 참조 (뒤늦은 이벤트가 새 연결 상태를 건드리지 않게)
      es.onopen = function () { if (me !== es) return; errSince = 0; setConn(true, '연결됨(실시간)'); stopPoll(); };
      es.addEventListener('open', function () { if (me !== es) return; errSince = 0; setConn(true, '연결됨(실시간)'); stopPoll(); });
      es.onmessage = function (ev) {
        if (me !== es) return;
        var d; try { d = JSON.parse(ev.data); } catch (e) { return; }
        if (!d) return;
        if (d.event === 'open') { errSince = 0; setConn(true, '연결됨(실시간)'); stopPoll(); return; }
        if (d.event === 'message') {
          errSince = 0;
          if (d.id) lastId = d.id;
          var s = parseState(d.message);
          if (s) deliver(s, 'radio');
        }
      };
      es.onerror = function () {
        if (me !== es) return;
        setConn(false, '재연결 중…');
        startPoll();
        if (es && es.readyState === 2) {   // CLOSED → 브라우저 자동 재연결이 멈춘 경우만 직접 다시 연결
          disposeSSE();
          scheduleReconnect(connectNtfy, 2500 + Math.random() * 1500);
          return;
        }
        // 브라우저 자동 재연결이 7초 넘게 성공하지 못하면(예: 429 반복) 닫고 백오프로 다시 시도
        // (그동안은 폴링이 2.6초 간격으로 상태를 받아 옵니다)
        if (!errSince) errSince = Date.now();
        var since = errSince;
        setTimeout(function () {
          if (closed || me !== es || st.connected) return;
          if (Date.now() - since >= 7000) {
            disposeSSE();
            scheduleReconnect(connectNtfy, 5000 + Math.random() * 4000);
          }
        }, 7200);
      };
    }
    function scheduleReconnect(fn, ms) {
      if (closed || retryTimer) return;
      retryTimer = setTimeout(function () { retryTimer = null; if (!closed) fn(); }, ms);
    }

    function startPoll() {
      if (closed || pollTimer || pollAbort || st.connected) return;
      var gen = pollGen;
      var tick = function () {
        pollTimer = null;
        if (closed || st.connected || gen !== pollGen) return;
        var url = ntfyUrl('/json?poll=1') + (lastId ? '&since=' + encodeURIComponent(lastId) : '&since=all');
        st.polls++;
        var ctrl = ('AbortController' in window) ? new AbortController() : null;
        pollAbort = ctrl;
        fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        }).then(function (txt) {
          if (closed || gen !== pollGen) return;
          txt.split('\n').forEach(function (line) {
            if (!line.trim()) return;
            var d; try { d = JSON.parse(line); } catch (e) { return; }
            if (d.event === 'message') {
              if (d.id) lastId = d.id;
              var s = parseState(d.message);
              if (s) deliver(s, 'radio-poll');
            }
          });
        }).catch(function () {}).then(function () {
          if (pollAbort === ctrl) pollAbort = null;
          if (!closed && !st.connected && gen === pollGen) pollTimer = setTimeout(tick, R.pollIntervalMs);
        });
      };
      pollTimer = setTimeout(tick, 1200);
    }
    function stopPoll() {
      pollGen++;
      if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
      if (pollAbort) { try { pollAbort.abort(); } catch (e) {} pollAbort = null; }
    }

    function publishNtfy(state) {
      var body = JSON.stringify(state);
      var ctrl = ('AbortController' in window) ? new AbortController() : null;
      var to = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : null;
      return fetch(srv.base.replace(/\/$/, '') + '/' + encodeURIComponent(topic), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: body,
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) {
        if (to) clearTimeout(to);
        if (r.ok) return r.text();      // JSON 이 아닌 응답이어도 성공 처리
        // 실패(예: 429 토픽 한도, 403 blocked) → 상태코드·ntfy 오류코드를 보존한 Error 로 거부
        return r.text().then(function (t) {
          var code = '', detail = '';
          try { var j = JSON.parse(t); if (j && j.code !== undefined) code = String(j.code); if (j && j.error) detail = String(j.error); } catch (e) { detail = String(t || '').slice(0, 160); }
          var err = new Error('HTTP ' + r.status + (code ? ' (' + code + ')' : '') + (detail ? ' · ' + detail : ''));
          err.status = r.status; err.code = code; err.detail = detail;
          throw err;
        }, function () {
          var err = new Error('HTTP ' + r.status);
          err.status = r.status; err.code = ''; err.detail = '';
          throw err;
        });
      }, function (e) { if (to) clearTimeout(to); throw e; });
    }

    /* ---------- 2) MQTT over WSS ---------- */
    var mqttClient = null, mqttLoading = false;
    function connectMqtt() {
      if (closed) return;
      if (window.mqtt) { openMqtt(); return; }
      if (mqttLoading) return;
      mqttLoading = true;
      var sc = document.createElement('script');
      sc.src = R.mqttLib;
      sc.onload = function () { mqttLoading = false; openMqtt(); };
      sc.onerror = function () { mqttLoading = false; setConn(false, 'MQTT 라이브러리 로드 실패'); };
      document.head.appendChild(sc);
    }
    function openMqtt() {
      if (closed || mqttClient) return;
      try {
        var cid = 'ecv_' + Math.random().toString(16).slice(2, 10);
        mqttClient = window.mqtt.connect(srv.url, { clientId: cid, clean: true, keepalive: 30, reconnectPeriod: 2500, connectTimeout: 8000 });
        mqttClient.on('connect', function () { setConn(true, '연결됨(MQTT)'); mqttClient.subscribe(topic, { qos: 0 }); });
        mqttClient.on('reconnect', function () { setConn(false, '재연결 중…'); });
        mqttClient.on('close', function () { setConn(false, '연결 끊김'); });
        mqttClient.on('error', function (e) { setConn(false, '오류: ' + (e && e.message ? e.message : e)); });
        mqttClient.on('message', function (t, payload) {
          var s = parseState(payload ? payload.toString() : null);
          if (s) deliver(s, 'radio');
        });
      } catch (e) { setConn(false, 'MQTT 시작 실패'); }
    }
    function publishMqtt(state) {
      return new Promise(function (resolve, reject) {
        if (!mqttClient) { reject(new Error('MQTT 미연결')); return; }
        mqttClient.publish(topic, JSON.stringify(state), { qos: 0, retain: true }, function (err) { if (err) reject(err); else resolve({ ok: true }); });
      });
    }

    /* ---------- 시작 ---------- */
    if (srv.type === 'ntfy') connectNtfy(); else connectMqtt();

    /* 화면이 꺼졌다 켜지거나 탭으로 돌아오면(iOS는 백그라운드에서 SSE를 끊어버림) 바로 다시 연결 */
    function onVisible() {
      if (closed || srv.type !== 'ntfy') return;
      if (document.visibilityState === 'visible' && (!st.connected || !es || es.readyState === 2)) {
        disposeSSE();
        errSince = 0; stopPoll();
        scheduleReconnect(connectNtfy, 60);
      }
    }
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);

    function publish(state) {
      localPublish(state);
      var p = (srv.type === 'ntfy') ? publishNtfy(state) : publishMqtt(state);
      // 마지막 발행 오류를 클라이언트 상태에도 남깁니다(테스트·진단용). 원래 약속(p)의 성공/실패는 그대로 전달.
      p.then(function () { st.lastError = null; st.lastErrorAt = 0; }, function (e) {
        st.lastError = String((e && e.message) || e);
        st.lastErrorAt = Date.now();
      });
      return p;
    }

    function close() {
      closed = true;
      stopPoll();
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      disposeSSE();
      if (mqttClient) { try { mqttClient.end(true); } catch (e) {} mqttClient = null; }
      if (bc) { try { bc.close(); } catch (e) {} bc = null; }
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onVisible);
    }

    return { publish: publish, close: close, topic: topic, server: srv, status: function () { return st; } };
  }

  /* 주소창 room 코드 정리: 영문 대문자/숫자만, 3자 미만이면 기본 방 */
  function normalizeRoom(v) {
    var s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (s.length < 3) s = CFG.defaultRoom;
    return s.slice(0, 12);
  }
  function newRoom() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 헷갈리는 I,O,0,1 제외
    var out = '', buf = new Uint8Array(6);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(buf);
    else for (var i = 0; i < 6; i++) buf[i] = Math.floor(Math.random() * 256);
    for (var j = 0; j < 6; j++) out += abc[buf[j] % abc.length];
    return out;
  }

  window.EyeRadio = { create: create, normalizeRoom: normalizeRoom, newRoom: newRoom };
})();
