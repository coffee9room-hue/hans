/* 준영이 오락실 — games.json 목록으로 그려지는 가족 아케이드 포털 (외부 라이브러리 없음) */
(function () {
  'use strict';

  var STORE_KEY = 'junyoungArcade.v1';
  var RECENT_MAX = 8;
  var PLAY_TTL = 6 * 60 * 60 * 1000; // 게임을 다녀온 뒤 6시간 안에 오른 최고점은 '그 게임을 연 사람' 몫으로 기록

  var NICKNAMES = [
    { id: '준영', emoji: '🎨' },
    { id: '준희', emoji: '⚽' },
    { id: '아빠', emoji: '🪄' },
    { id: '엄마', emoji: '🌸' }
  ];

  // games.json을 못 불러왔을 때 쓰는 기본 목록 (games.json과 같은 내용 · 1~9호)
  var FALLBACK_GAMES = [
    {
      id: 'chicken_egg_hero', no: 1, status: 'live', badge: 'NEW',
      title: '꼬꼬 대파 히어로',
      tagline: '대파를 쏘고 달걀후라이를 먹으면 1000톤 근육 닭으로 변신!',
      description: '준영이가 그린 닭 캐릭터가 주인공! 대파 알을 쏘며 괴물을 물리치고, 달걀후라이를 먹으면 1000톤 근육 닭으로 변신해요.',
      note: '표지 일러스트 · 게임 속은 준영이 진짜 손그림!',
      url: '../chicken_egg_hero/',
      thumb: 'assets/thumb_chicken.webp',
      thumbAlt: '대파와 닭 모양 알 총을 든 꼬꼬 대파 히어로 표지 일러스트',
      character: '닭 캐릭터, 대파, 닭 모양 알 총, 벌, 핑크 슬라임',
      tags: ['닭', '슈팅', '대파', '근육 닭', '준영이 손그림'],
      meta: ['1호 게임', '혼자서 놀기'],
      addedAt: '2027-01-02', today: false, scoreKey: 'chickenEggHero.v1'
    },
    {
      id: 'muscle_chicken_slam', no: 2, status: 'live', badge: '리듬 액션',
      title: '1000톤 근육 닭 케틀벨 팡팡!',
      tagline: '1000톤 케틀벨로 젤리·벌·프라이팬 악당을 팡팡! PERFECT 타이밍 강타!',
      description: '1000톤 케틀벨 타이밍 강타! 프라이팬은 피해!',
      note: '표지 일러스트 · 게임 속은 준영이 진짜 손그림!',
      url: '../muscle_chicken_slam/',
      thumb: 'assets/thumb_muscle_chicken.webp',
      thumbAlt: '1000톤 케틀벨을 든 근육 닭과 젤리·프라이팬 악당 표지 일러스트',
      character: '1000톤 근육 닭, 케틀벨, 젤리, 벌, 프라이팬, 폭탄',
      tags: ['근육 닭', '케틀벨', '리듬 액션', '스매시', '준영이 손그림'],
      meta: ['2호 게임', '혼자서 놀기'],
      addedAt: '2027-01-02', today: false, scoreKey: 'muscleChickenSlam.v1'
    },
    {
      id: 'paper_defense', no: 3, status: 'live', badge: '디펜스',
      title: '종이왕국 디펜스',
      tagline: '괴물들을 막고 아빠 손가락 "딱!"으로 꽃·하트 정화!',
      description: '괴물들을 막고 아빠 손가락 "딱!"으로 꽃·하트 정화!',
      note: '표지 일러스트 · 게임 속은 종이 컷아웃 스타일!',
      url: '../paper_defense/',
      thumb: 'assets/thumb_paper_defense.webp',
      thumbAlt: '거대 손가락 \'딱!\'과 종이 스틱맨·고래 물대포가 맞서는 종이왕국 디펜스 표지 일러스트',
      character: '칼 스틱맨, 레이저 스틱맨, 로켓, 고래 물대포, 꽃게, 왕이빨 팩맨, 핑크 뿔 대장',
      tags: ['디펜스', '종이왕국', '아빠 손가락', '딱', '꽃', '하트', '스틱맨'],
      meta: ['3호 게임', '혼자서 놀기'],
      addedAt: '2027-01-02', today: false, scoreKey: 'paperDefense.v1.best'
    },
    {
      id: 'whale_jump', no: 4, status: 'live', badge: '점프 러너',
      title: '고래 파도 점프',
      tagline: '2단 물대포 점프 & 무지개 조개 거대 파도 돌진!',
      description: '2단 물대포 점프 & 무지개 조개 거대 파도 돌진!',
      note: '표지 일러스트 · 게임 속은 스케치북 파스텔 바다!',
      url: '../whale_jump/',
      thumb: 'assets/thumb_whale_jump.webp',
      thumbAlt: '파도 위를 날아오르는 고래와 무지개 조개·꽃게 표지 일러스트',
      character: '고래, 무지개 조개, 파란 물고기, 황금 물고기, 왕이빨 상어, 꽃게',
      tags: ['고래', '점프 러너', '물대포', '무지개 조개', '파도', '바다', '물고기'],
      meta: ['4호 게임', '혼자서 놀기'],
      addedAt: '2027-01-02', today: false, scoreKey: 'whaleJump.v1'
    },
    {
      id: 'allstars_battle', no: 5, status: 'live', badge: '2인 대전',
      title: '준영이 올스타즈 배틀',
      tagline: '9명 전원 필살기·공격 포즈! 기 모으면 진짜 스케치 변신 + 폰 2인 대전!',
      description: '준영이가 그린 9명이 총출동! 평상시는 일러스트, 공격할 땐 팔 뻗는 전용 액션 포즈, 기 모을 땐 진짜 스케치 손그림으로 변신해요. 각자 폰으로 4자리 방 번호만 넣으면 온라인 2인 대전도 바로 가능!',
      note: '온라인 2인 대전(PeerJS) · 공격 포즈 9종 완비!',
      url: '../allstars_battle/',
      thumb: 'assets/thumb_allstars_battle.webp',
      thumbAlt: '꼬꼬, 갑옷 근육닭, 참치마요 로봇이 네온 링에서 격돌하는 올스타즈 배틀 표지 일러스트',
      character: '꼬꼬, 갑옷 근육닭, 토끼 메카, 타이탄 메카, 참치마요 로봇, 삼각김밥 변기, 젖소 건슬링어, 핑크 돼지, 미니 판다',
      tags: ['대전', '격투', '2인용', '온라인', '9명', '스케치 변신', '준영이 손그림'],
      meta: ['5호 게임', '혼자 / 2인 온라인'],
      addedAt: '2027-01-02', today: false, scoreKey: ''
    },
    {
      id: 'paper_rocket_1945', no: 6, status: 'live', badge: '비행기 슈팅',
      title: '종이 로켓 1945',
      tagline: '준영이가 직접 로켓에 탑승 출발! 종이 오리기 ↔ 카툰 1945 실시간 전환!',
      description: '오프닝에서 준영이가 로켓 창문에 쏙 타고 출발해요! 종이·색연필 오려 붙인 스타일과 깔끔 카툰 1945 스타일을 버튼 하나로 실시간 전환하며 꽃게·복어·팩맨과 거대 핑크 뿔 괴물 보스를 물리쳐요.',
      note: '준영이 탑승 오프닝 · 듀얼 스킨 · 보스전!',
      url: '../paper_rocket_1945/',
      thumb: 'assets/thumb_paper_rocket.webp',
      thumbAlt: '종이 오려 붙인 로켓과 꽃게·복어·핑크 뿔 괴물 보스가 맞서는 종이 로켓 1945 표지',
      character: '파일럿 준영, 불꽃 로켓, 빨간 꽃게, 가시 복어, 왕이빨 팩맨, 핑크 뿔 털보 괴물',
      tags: ['비행기', '슈팅', '로켓', '1945', '보스전', '준영이 탑승', '종이 오리기'],
      meta: ['6호 게임', '혼자서 놀기'],
      addedAt: '2027-01-02', today: false, scoreKey: 'paperRocket1945.v1'
    },
    {
      id: 'turbo_yellow_car', no: 7, status: 'live', badge: '추격 슈팅',
      title: '터보 옐로우 vs 로켓 레드',
      tagline: '🔨 망치로 총 달린 터보 카 변신! 🔄 포탑 앞↔뒤로 뒤에서 오는 악당까지!',
      description: '준영이가 그린 노란 차와 빨간 로켓 트럭의 도로 한판 승부! 1막은 장애물을 피하며 🔨 망치를 잡고, 2막은 총 달린 터보 카로 변신해 Lv.3 MAX까지 강화! 3막은 로켓 돌진·폭탄·거대 점프에 맞서는 정면 대결이에요. ✂️ 손그림 ↔ 🎨 일러스트 스킨도 실시간 전환!',
      note: '준영이 손그림 ↔ 카툰 일러스트 실시간 전환 · 수노 BGM!',
      url: '../turbo_yellow_car/',
      thumb: 'assets/thumb_turbo_yellow.webp',
      thumbAlt: '노란 터보 카와 포탄·망치, 빨간 로켓 트럭이 도로에서 맞서는 터보 옐로우 vs 로켓 레드 표지',
      character: '노란 터보 카, 빨간 로켓 트럭, 핑크 악당, 망치, 바위, 드럼통, 미니 드론',
      tags: ['자동차', '횡스크롤', '추격', '슈팅', '터보', '로켓', '보스전', '포탑', '스킨 전환', '준영이 손그림'],
      meta: ['7호 게임', '혼자서 놀기'],
      controls: 'PC: ←→/A·D 이동 · ↑/W/Space 점프 · Q·F·Tab 포탑 앞↔뒤 · V 스킨 · M 음소거 / 폰: 드래그 이동 · ⬆️ 점프 · 🔄 포탑',
      addedAt: '2027-01-02', today: false, scoreKey: 'turboYellowCar.v1'
    },
    {
      id: 'cyber_arena', no: 8, status: 'live', badge: '3D 배틀로얄',
      title: '사이버 아레나',
      tagline: '헬멧 쓰고 네온 도심으로! 로봇 12명과 최후의 1인 VICTORY!',
      description: '카툰 준영이가 전술 헬멧과 투명 시안 바이저를 쓰고 200m 네온 도심에 투입! v2.0에서 네모 블록 캐릭터가 고퀄 카툰 2.5D 빌보드(주인공 뒤태·사격 포즈 + 카툰 안드로이드 로봇 + FPS 총기 뷰모델)로 변신! 에너지 라이플·SMG·샷건·보급 스나이퍼로 무장하고 자기장(블루존)을 피하며 로봇 생존자 12명과 최후의 1인을 가려요. TPS↔FPS 바이저 시점 전환, 자동 루팅, 충격 수류탄, 빨간 연기 보급 상자까지!',
      note: '3D WebGL(Three.js) · v2.0 고퀄 카툰 빌보드 · TPS↔FPS 바이저 · 전용 수노 BGM!',
      url: '../cyber_arena/?v=20',
      thumb: 'assets/thumb_cyber_arena.webp',
      thumbAlt: '안경 쓴 카툰 소년과 헬멧·투명 시안 바이저를 쓴 모습, 네온 도심 전장이 배경인 사이버 아레나 표지',
      character: '준영, 로봇 생존자 12명, 전술 헬멧 Lv.1~3, 에너지 라이플, 스캐터 펄스, 레일 스나이퍼, 보급 상자',
      tags: ['3D', '배틀로얄', '슈팅', '네온', '자기장', 'TPS', 'FPS', '헬멧', '준영이'],
      meta: ['8호 게임', '혼자서 놀기'],
      controls: 'PC: WASD 이동 · 마우스(클릭 후) 시점 · 좌클릭 발사 · Space 점프 · C 앉기 · R 재장전 · 1/2 무기 · V TPS↔FPS · G 수류탄 · H 회복 · E 교체 · M 소리 / 폰: 왼쪽 40% 조이스틱 · 오른쪽 드래그 시점 · 발사 버튼(누른 채 드래그) · 조준=시점 전환',
      addedAt: '2027-01-02', today: false, scoreKey: 'cyberArena.v1'
    },
    {
      id: 'card_match_40', no: 9, status: 'live', badge: '카드 짝맞추기',
      title: '카드 짝맞추기 40장',
      tagline: '20종 캐릭터 40장! 같은 그림·손그림↔일러스트·2인 대결·시간제한까지!',
      description: '꼬꼬·판다·꽃게·아기 고래·터보 카·사이버 안드로이드… 준영이 오락실 8개 게임의 20종 캐릭터가 40장 카드로 총출동! 기본은 20쌍(40장), 6쌍·10쌍도 골라서 한판. 같은 그림 모드와 손그림↔일러스트 모드, 혼자서 또는 2인 대결(맞추면 한 번 더!), 무제한~60·90·120·180초 시간제한, 콤보 보너스에 최고 점수까지! 카드 뒷면은 안경 쓴 카툰 준영이.',
      note: '20종 캐릭터 40장 · 손그림↔일러스트 · 2인 대결 · 시간제한 · 최고점 기록!',
      url: '../card_match_40/',
      thumb: 'assets/thumb_card_match_40.webp',
      thumbAlt: '안경 쓴 카툰 준영이 카드 뒷면을 가운데로 꼬꼬·판다·꽃게·아기 고래·좀비·핑크 뿔 괴물·핑크 돼지·안드로이드 카드가 팡 터지는 카드 짝맞추기 40장 표지',
      character: '꼬꼬, 미니 판다, 꽃게, 아기 고래, 노란 터보 카, 사이버 안드로이드, 핑크 뿔 괴물, 왕이빨 팩맨, 핑크 돼지, 젖소 건슬링어, 갑옷 근육닭, 토끼 메카, 타이탄 메카, 참치마요 로봇, 삼각김밥 변기, 복어, 불꽃 로켓, 초록 좀비, 터보 카 MAX, 빨간 로켓 트럭',
      tags: ['카드', '짝맞추기', '기억력', '퍼즐', '보드', '2인용', '손그림↔일러스트', '시간제한', '40장', '준영이'],
      meta: ['9호 게임', '혼자 / 2인 대결'],
      controls: '폰·PC: 카드 탭/클릭해서 뒤집기 · 시작 화면에서 판 수(6·10·20쌍)·시간제한(무제한~180초)·짝 모드·인원 선택',
      addedAt: '2027-01-03', today: true, scoreKey: 'cardMatch40.v1'
    }
  ];

  var state = loadState();
  var games = [];
  var todayGame = null;
  var filter = 'all';
  var query = '';
  var deferredInstall = null;
  var modalOpen = false;
  var lastFocus = null;
  var toastTimer = 0;

  function $(id) { return document.getElementById(id); }

  function fmt(n) {
    var v = Number(n) || 0;
    try { return v.toLocaleString('ko-KR'); } catch (e) { return String(v); }
  }

  // ------------------------------------------------------------ 저장소
  function defaultState() {
    return { v: 1, nick: '준영', favs: [], recent: [], scores: {}, seenBest: {}, lastPlay: null };
  }
  function validNick(id) {
    for (var i = 0; i < NICKNAMES.length; i++) if (NICKNAMES[i].id === id) return true;
    return false;
  }
  function loadState() {
    var s = defaultState();
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return s;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return s;
      if (validNick(o.nick)) s.nick = o.nick;
      if (Array.isArray(o.favs)) {
        s.favs = o.favs.filter(function (id) { return typeof id === 'string'; });
      }
      if (Array.isArray(o.recent)) {
        s.recent = o.recent.filter(function (r) { return r && typeof r.id === 'string'; }).slice(0, RECENT_MAX);
      }
      if (o.scores && typeof o.scores === 'object') s.scores = o.scores;
      if (o.seenBest && typeof o.seenBest === 'object') s.seenBest = o.seenBest;
      if (o.lastPlay && typeof o.lastPlay === 'object' && typeof o.lastPlay.id === 'string') s.lastPlay = o.lastPlay;
    } catch (e) { /* 저장소를 못 쓰는 환경이면 기본값으로 시작 */ }
    return s;
  }
  function saveState() {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* 무시 */ }
  }

  function myScore(nick, gameId) {
    var row = state.scores[nick];
    var v = row ? Number(row[gameId]) : 0;
    return isFinite(v) && v > 0 ? Math.floor(v) : 0;
  }
  function setMyScore(nick, gameId, v) {
    if (!state.scores[nick] || typeof state.scores[nick] !== 'object') state.scores[nick] = {};
    state.scores[nick][gameId] = v;
  }
  function nickEmoji(nick) {
    for (var i = 0; i < NICKNAMES.length; i++) if (NICKNAMES[i].id === nick) return NICKNAMES[i].emoji;
    return '🙂';
  }

  // 게임 본체가 자기 localStorage에 남긴 최고점 읽기 (같은 github.io 주소라 저장소를 같이 씀)
  // · 꼬꼬 대파 히어로·근육 닭·고래: {best, muted} JSON (scoreKey = 'chickenEggHero.v1' 등)
  // · 종이왕국 디펜스: 최고점 숫자만 저장 (scoreKey = 'paperDefense.v1.best' → JSON.parse 결과가 숫자)
  function readGameBest(game) {
    if (!game || !game.scoreKey) return null;
    try {
      var raw = window.localStorage.getItem(game.scoreKey);
      if (!raw) return 0;
      var o = JSON.parse(raw);
      if (typeof o === 'number') return isFinite(o) && o > 0 ? Math.floor(o) : 0;
      var n = Number(o && (o.best != null ? o.best : o.highScore));
      return isFinite(n) && n > 0 ? Math.floor(n) : 0;
    } catch (e) { return null; }
  }

  function syncScores(announce) {
    var dirty = false;
    var credited = [];
    games.forEach(function (g) {
      if (g.status !== 'live' || !g.scoreKey) return;
      var best = readGameBest(g);
      if (best == null) return;
      var seen = Number(state.seenBest[g.id]) || 0;
      if (best > seen) {
        var who = state.nick;
        var lp = state.lastPlay;
        if (lp && lp.id === g.id && validNick(lp.nick) && (Date.now() - Number(lp.t || 0)) < PLAY_TTL) who = lp.nick;
        if (best > myScore(who, g.id)) {
          setMyScore(who, g.id, best);
          credited.push({ who: who, game: g, score: best });
        }
        state.seenBest[g.id] = best;
        dirty = true;
      } else if (best !== seen) {
        state.seenBest[g.id] = best;
        dirty = true;
      }
    });
    if (dirty) saveState();
    if (announce && credited.length) {
      var c = credited[0];
      toast('🏆 ' + c.who + '의 최고점이 ' + fmt(c.score) + '점이 됐어요!');
    }
    return credited;
  }

  // ------------------------------------------------------------ 게임 목록 불러오기
  function loadGames() {
    if (!window.fetch) return Promise.resolve(FALLBACK_GAMES);
    return fetch('games.json', { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        var list = Array.isArray(data) ? data : (data && data.games);
        if (!Array.isArray(list) || !list.length) throw new Error('빈 games.json');
        return list;
      })
      .catch(function (err) {
        if (window.console && console.warn) console.warn('[junyoung-arcade] games.json 대신 기본 목록을 씁니다:', err);
        return FALLBACK_GAMES;
      });
  }

  function findGame(id) {
    for (var i = 0; i < games.length; i++) if (games[i].id === id) return games[i];
    return null;
  }
  function findLiveGame(id) {
    var g = findGame(id);
    return g && g.status === 'live' ? g : null;
  }

  // ------------------------------------------------------------ 렌더: 닉네임 칩
  function renderNickChips() {
    var wrap = $('nickChips');
    wrap.innerHTML = '';
    NICKNAMES.forEach(function (n) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'nick-chip';
      b.dataset.nick = n.id;
      b.setAttribute('aria-pressed', state.nick === n.id ? 'true' : 'false');
      var em = document.createElement('span');
      em.textContent = n.emoji; em.setAttribute('aria-hidden', 'true');
      var nm = document.createElement('span');
      nm.textContent = n.id;
      b.appendChild(em); b.appendChild(nm);
      b.addEventListener('click', function () {
        if (state.nick === n.id) return;
        state.nick = n.id;
        saveState();
        renderNickChips();
        renderBoard();
        renderToday();
      });
      wrap.appendChild(b);
    });
  }

  // ------------------------------------------------------------ 렌더: 최고점 보드
  function renderBoard() {
    var g = todayGame;
    var scoreEl = $('boardScore');
    var boxEl = $('boardScoreBox');
    var labelEl = $('boardLabel');
    if (g) {
      $('boardGame').textContent = g.title;
      var mine = myScore(state.nick, g.id);
      scoreEl.textContent = mine > 0 ? fmt(mine) : '—';
      $('boardUnit').hidden = !(mine > 0);
      boxEl.classList.toggle('is-zero', mine <= 0);
      labelEl.textContent = mine > 0
        ? nickEmoji(state.nick) + ' ' + state.nick + '의 최고점! 멋져요 🎉'
        : nickEmoji(state.nick) + ' ' + state.nick + ' — 아직 기록이 없어요. 한판 해볼까요?';
    }

    var list = $('rankList');
    list.innerHTML = '';
    var rows = NICKNAMES.map(function (n, i) {
      return { n: n, score: g ? myScore(n.id, g.id) : 0, i: i };
    });
    rows.sort(function (a, b) { return (b.score - a.score) || (a.i - b.i); });
    rows.forEach(function (r, idx) {
      var li = document.createElement('li');
      li.className = 'rank-row' + (r.n.id === state.nick ? ' is-me' : '');
      var no = document.createElement('span');
      no.className = 'rank-no'; no.textContent = String(idx + 1);
      var nm = document.createElement('span');
      nm.className = 'rank-name';
      nm.textContent = r.n.emoji + ' ' + r.n.id;
      if (r.n.id === state.nick) {
        var tag = document.createElement('span');
        tag.className = 'rank-me-tag'; tag.textContent = '나';
        nm.appendChild(tag);
      }
      var sc = document.createElement('span');
      sc.className = 'rank-score' + (r.score > 0 ? '' : ' is-zero');
      sc.textContent = r.score > 0 ? fmt(r.score) + '점' : '기록 없음';
      li.appendChild(no); li.appendChild(nm); li.appendChild(sc);
      list.appendChild(li);
    });
  }

  // ------------------------------------------------------------ 렌더: 오늘의 게임
  function renderToday() {
    var g = todayGame;
    if (!g) return;
    $('todayTitle').textContent = g.title;
    $('todayDesc').textContent = g.tagline || g.description || '';
    var play = $('todayPlay');
    play.href = g.url;
    play.dataset.game = g.id;
    var thumb = $('todayThumb');
    thumb.src = g.thumb;
    thumb.alt = g.thumbAlt || (g.title + ' 표지 일러스트');
    var bestEl = $('todayBest');
    var mine = myScore(state.nick, g.id);
    if (mine > 0) {
      bestEl.textContent = '🏆 ' + state.nick + ' 최고점 ' + fmt(mine) + '점';
      bestEl.hidden = false;
    } else {
      bestEl.textContent = state.nick + ' — 아직 기록이 없어요. 첫 한판!' ;
      bestEl.hidden = false;
    }
  }

  // ------------------------------------------------------------ 렌더: 최근 플레이
  function renderRecent() {
    var row = $('recentRow');
    row.innerHTML = '';
    var items = [];
    state.recent.forEach(function (r) {
      var g = findLiveGame(r.id);
      if (g && !items.some(function (x) { return x.g.id === g.id; })) items.push({ r: r, g: g });
    });
    if (!items.length) {
      var g0 = todayGame;
      if (g0) {
        var a = document.createElement('a');
        a.className = 'recent-empty';
        a.href = g0.url;
        a.dataset.game = g0.id;
        a.textContent = '아직 플레이한 게임이 없어요 — 첫 한판 해볼까요? 🎮';
        row.appendChild(a);
      } else {
        var d = document.createElement('div');
        d.className = 'recent-empty';
        d.textContent = '아직 플레이한 게임이 없어요.';
        row.appendChild(d);
      }
      return;
    }
    items.forEach(function (x) {
      var a = document.createElement('a');
      a.className = 'recent-item';
      a.href = x.g.url;
      a.dataset.game = x.g.id;
      var th = document.createElement('span');
      th.className = 'recent-thumb';
      var img = document.createElement('img');
      img.src = x.g.thumb; img.alt = ''; img.width = 44; img.height = 44;
      img.loading = 'lazy'; img.decoding = 'async';
      th.appendChild(img);
      var nm = document.createElement('span');
      nm.className = 'recent-name'; nm.textContent = x.g.title;
      a.appendChild(th); a.appendChild(nm);
      row.appendChild(a);
    });
  }

  // ------------------------------------------------------------ 렌더: 게임 그리드
  function gameMatches(g, q) {
    if (!q) return true;
    var hay = [g.title, g.description, g.tagline, g.character, (g.tags || []).join(' ')].join(' ').toLowerCase();
    return q.split(/\s+/).every(function (w) { return !w || hay.indexOf(w) >= 0; });
  }
  function visibleGames() {
    var q = query.trim().toLowerCase();
    var list = games.filter(function (g) { return gameMatches(g, q); });
    if (filter === 'fav') {
      list = list.filter(function (g) { return g.status === 'live' && state.favs.indexOf(g.id) >= 0; });
    }
    return list;
  }

  function buildCard(g, i) {
    var live = g.status === 'live';
    var art = document.createElement('article');
    art.className = 'game-card ' + (live ? 'is-live' : 'is-coming');
    art.dataset.id = g.id;
    art.style.setProperty('--i', String(Math.min(i, 8)));

    var thumb = document.createElement('div');
    thumb.className = 'card-thumb';

    if (live) {
      var img = document.createElement('img');
      img.src = g.thumb;
      img.alt = g.thumbAlt || (g.title + ' 썸네일');
      img.width = 320; img.height = 320;
      img.loading = 'lazy'; img.decoding = 'async';
      thumb.appendChild(img);

      if (g.badge) {
        var badge = document.createElement('span');
        badge.className = 'badge badge-new';
        badge.textContent = g.badge;
        thumb.appendChild(badge);
      }

      var fav = document.createElement('button');
      fav.type = 'button';
      fav.className = 'fav-btn';
      var isFav = state.favs.indexOf(g.id) >= 0;
      fav.setAttribute('aria-pressed', isFav ? 'true' : 'false');
      fav.setAttribute('aria-label', (isFav ? '즐겨찾기 해제: ' : '즐겨찾기 추가: ') + g.title);
      fav.textContent = isFav ? '★' : '☆';
      fav.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        toggleFav(g);
      });
      thumb.appendChild(fav);
    } else {
      var mark = document.createElement('span');
      mark.className = 'soon-mark'; mark.textContent = '?';
      mark.setAttribute('aria-hidden', 'true');
      thumb.appendChild(mark);
      var crayon = document.createElement('span');
      crayon.className = 'soon-crayon'; crayon.textContent = '🖍️';
      crayon.setAttribute('aria-hidden', 'true');
      thumb.appendChild(crayon);
      var sb = document.createElement('span');
      sb.className = 'badge badge-soon';
      sb.textContent = g.badge || 'COMING SOON';
      thumb.appendChild(sb);
    }
    art.appendChild(thumb);

    var body = document.createElement('div');
    body.className = 'card-body';

    var h3 = document.createElement('h3');
    h3.className = 'card-title';
    if (live) {
      var link = document.createElement('a');
      link.className = 'card-link';
      link.href = g.url;
      link.dataset.game = g.id;
      link.textContent = g.title;
      h3.appendChild(link);
    } else {
      h3.textContent = g.title;
    }
    body.appendChild(h3);

    var desc = document.createElement('p');
    desc.className = 'card-desc';
    desc.textContent = g.description || g.tagline || '';
    body.appendChild(desc);

    if (live && g.note) {
      var note = document.createElement('p');
      note.className = 'card-note';
      note.textContent = g.note;
      body.appendChild(note);
    }

    var meta = document.createElement('div');
    meta.className = 'card-meta';
    (g.meta || []).forEach(function (t) {
      var c = document.createElement('span');
      c.className = 'meta-chip'; c.textContent = t;
      meta.appendChild(c);
    });
    body.appendChild(meta);
    art.appendChild(body);

    if (!live) {
      art.setAttribute('role', 'button');
      art.setAttribute('tabindex', '0');
      art.setAttribute('aria-label', g.title + ' — 준비 중 안내 보기');
      art.addEventListener('click', function (ev) {
        if (ev.target && ev.target.closest && ev.target.closest('.fav-btn')) return;
        openComingModal(g);
      });
      art.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openComingModal(g); }
      });
    }
    return art;
  }

  function toggleFav(g) {
    var idx = state.favs.indexOf(g.id);
    var on = idx < 0;
    if (on) state.favs.push(g.id); else state.favs.splice(idx, 1);
    saveState();
    toast(on ? '★ 즐겨찾기에 담았어요: ' + g.title : '☆ 즐겨찾기에서 뺐어요: ' + g.title);
    renderGrid();
    if (on) {
      var btn = document.querySelector('.game-card[data-id="' + cssEscape(g.id) + '"] .fav-btn');
      if (btn) { btn.classList.add('fav-pop'); }
    }
  }
  function cssEscape(s) {
    return String(s).replace(/["\\]/g, '\\$&');
  }

  function updateCounts(shown) {
    var liveCount = 0, favLive = 0;
    games.forEach(function (g) {
      if (g.status !== 'live') return;
      liveCount++;
      if (state.favs.indexOf(g.id) >= 0) favLive++;
    });
    var soonCount = games.length - liveCount;
    $('favCount').textContent = favLive ? String(favLive) : '';
    var label;
    if (query.trim()) label = shown + '개 찾음';
    else if (filter === 'fav') label = '즐겨찾기 ' + favLive + '개';
    else label = '한판 ' + liveCount + '개 · 준비 중 ' + soonCount + '개';
    $('gameCount').textContent = label;
  }

  function renderGrid() {
    var grid = $('gameGrid');
    var empty = $('emptyState');
    var list = visibleGames();
    grid.innerHTML = '';
    list.forEach(function (g, i) { grid.appendChild(buildCard(g, i)); });
    updateCounts(list.length);

    empty.innerHTML = '';
    if (!list.length) {
      var q = query.trim();
      var b = document.createElement('b');
      b.textContent = q ? '🔍' : '☆';
      empty.appendChild(b);
      empty.appendChild(document.createTextNode(
        q ? '‘' + q + '’에 맞는 게임이 없어요. 다른 이름으로 찾아보세요!'
          : '아직 즐겨찾기한 게임이 없어요. 게임 카드 오른쪽 위 ☆를 눌러 담아 보세요!'
      ));
      empty.hidden = false;
    } else {
      empty.hidden = true;
    }
  }

  // ------------------------------------------------------------ 놀이 기록
  function markPlayed(game) {
    if (!game) return;
    var now = Date.now();
    state.recent = [{ id: game.id, t: now }].concat(state.recent.filter(function (r) { return r.id !== game.id; })).slice(0, RECENT_MAX);
    state.lastPlay = { id: game.id, nick: state.nick, t: now };
    saveState();
  }

  // ------------------------------------------------------------ 토스트
  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  // ------------------------------------------------------------ 모달
  function openModal(opts) {
    modalOpen = true;
    lastFocus = document.activeElement;
    $('modalEmoji').textContent = opts.emoji || '';
    $('modalTitle').textContent = opts.title || '';
    var body = $('modalBody');
    body.innerHTML = '';
    if (opts.buildBody) opts.buildBody(body);
    var actions = $('modalActions');
    actions.innerHTML = '';
    (opts.actions || []).forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn' + (a.primary ? ' btn-play' : '');
      b.textContent = a.label;
      b.addEventListener('click', function () {
        if (a.onClick) a.onClick();
        if (a.close !== false) closeModal();
      });
      actions.appendChild(b);
    });
    $('modal').hidden = false;
    document.body.classList.add('modal-on');
    try { $('modalClose').focus(); } catch (e) {}
  }

  function closeModal() {
    if (!modalOpen) return;
    modalOpen = false;
    $('modal').hidden = true;
    document.body.classList.remove('modal-on');
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }

  function openComingModal(g) {
    openModal({
      emoji: '🎨',
      title: (g.no ? g.no + '호 게임은 ' : '') + '아직 준비 중이에요!',
      buildBody: function (body) {
        var p = document.createElement('p');
        p.textContent = '준영이가 다음 캐릭터 그림을 그려 주면 여기에 바로 추가돼요!';
        body.appendChild(p);
        var q = document.createElement('p');
        q.textContent = '기대해 주세요 — 곧 만나요 🖍️';
        body.appendChild(q);
      },
      actions: [{ label: '알겠어요!', close: true }]
    });
  }

  function isStandalone() {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    return window.navigator.standalone === true;
  }

  function makePlatform(title, steps) {
    var box = document.createElement('div');
    box.className = 'plat';
    var t = document.createElement('span');
    t.className = 'plat-title'; t.textContent = title;
    box.appendChild(t);
    var ol = document.createElement('ol');
    ol.className = 'steps';
    steps.forEach(function (s, i) {
      var li = document.createElement('li');
      var num = document.createElement('span');
      num.className = 'num'; num.textContent = String(i + 1);
      var tx = document.createElement('span');
      tx.textContent = s;
      li.appendChild(num); li.appendChild(tx);
      ol.appendChild(li);
    });
    box.appendChild(ol);
    return box;
  }

  function doInstall() {
    if (!deferredInstall) return;
    var ev = deferredInstall;
    deferredInstall = null;
    try { ev.prompt(); } catch (e) {}
    if (ev.userChoice && ev.userChoice.then) {
      ev.userChoice.then(function (res) {
        if (res && res.outcome === 'accepted') toast('🎉 홈 화면에 추가됐어요!');
        else toast('괜찮아요 — 나중에 다시 추가하면 돼요!');
      }).catch(function () {});
    }
  }

  function openInstallModal() {
    if (isStandalone()) {
      openModal({
        emoji: '🏠',
        title: '이미 홈 화면에서 열고 있어요!',
        buildBody: function (body) {
          var p = document.createElement('p');
          p.textContent = '준영이 오락실이 앱처럼 홈 화면에 있어요. 바로 게임을 골라 한판 하면 돼요!';
          body.appendChild(p);
        },
        actions: [{ label: '좋아요!', close: true }]
      });
      return;
    }
    openModal({
      emoji: '📲',
      title: '홈 화면에 추가하고 앱처럼 열기',
      buildBody: function (body) {
        if (deferredInstall) {
          var p0 = document.createElement('p');
          p0.textContent = '이 기기에서는 아래 버튼 한 번이면 홈 화면에 추가돼요!';
          body.appendChild(p0);
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn-play install-now';
          btn.textContent = '📲 지금 홈 화면에 추가하기';
          btn.addEventListener('click', function () { doInstall(); closeModal(); });
          body.appendChild(btn);
        }
        body.appendChild(makePlatform('🤖 안드로이드 · 크롬', [
          '오른쪽 위 ⋮ 메뉴를 눌러요',
          '“홈 화면에 추가” 또는 “앱 설치”를 눌러요',
          '“추가”를 누르면 끝!'
        ]));
        body.appendChild(makePlatform('🍎 아이폰 · 사파리', [
          '아래쪽 공유 버튼(⬆️)을 눌러요',
          '“홈 화면에 추가”를 눌러요',
          '오른쪽 위 “추가”를 누르면 끝!'
        ]));
        var tip = document.createElement('p');
        tip.className = 'modal-tip';
        tip.textContent = '홈 화면에 추가하면 전체 화면으로 열려서 더 편해요.';
        body.appendChild(tip);
      },
      actions: [{ label: '닫기', close: true }]
    });
  }

  // ------------------------------------------------------------ 공유
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select(); ta.setSelectionRange(0, text.length);
      var ok = document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }
  function copyUrl(url) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        toast('🔗 링크를 복사했어요! 가족에게 보내 보세요.');
      }).catch(function () {
        if (legacyCopy(url)) toast('🔗 링크를 복사했어요! 가족에게 보내 보세요.');
        else toast('주소창의 주소를 복사해서 보내 주세요!');
      });
      return;
    }
    if (legacyCopy(url)) toast('🔗 링크를 복사했어요! 가족에게 보내 보세요.');
    else toast('주소창의 주소를 복사해서 보내 주세요!');
  }
  function sharePortal() {
    var url = location.href.split('#')[0];
    if (navigator.share) {
      navigator.share({
        title: '준영이 오락실 🕹️',
        text: '준영이 손그림으로 만든 가족 게임 모음! 1호부터 4호까지 한판 해봐요!',
        url: url
      }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        copyUrl(url);
      });
      return;
    }
    copyUrl(url);
  }

  // ------------------------------------------------------------ 이벤트 연결
  function bindStaticUI() {
    $('btnShare').addEventListener('click', sharePortal);
    $('btnInstall').addEventListener('click', openInstallModal);
    $('modalClose').addEventListener('click', closeModal);
    $('modal').addEventListener('click', function (ev) {
      if (ev.target === $('modal')) closeModal();
    });

    var tabs = document.querySelectorAll('.tab');
    Array.prototype.forEach.call(tabs, function (tab) {
      tab.addEventListener('click', function () {
        filter = tab.dataset.filter === 'fav' ? 'fav' : 'all';
        Array.prototype.forEach.call(tabs, function (t) {
          var on = t === tab;
          t.classList.toggle('is-active', on);
          t.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        renderGrid();
      });
    });

    var input = $('searchInput');
    input.addEventListener('input', function () {
      query = input.value || '';
      $('searchClear').hidden = !query;
      renderGrid();
    });
    $('searchClear').addEventListener('click', function () {
      query = ''; input.value = ''; $('searchClear').hidden = true;
      renderGrid();
      try { input.focus(); } catch (e) {}
    });

    // 게임을 여는 모든 링크(오늘의 게임·최근 플레이·카드) → 최근 플레이/플레이어 기록
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      var a = t && t.closest ? t.closest('a[data-game]') : null;
      if (!a) return;
      var g = findLiveGame(a.dataset.game);
      if (g) markPlayed(g);
    });

    document.addEventListener('keydown', function (ev) {
      if (!modalOpen) return;
      if (ev.key === 'Escape') { ev.preventDefault(); closeModal(); return; }
      if (ev.key === 'Tab') {
        var card = $('modalCard');
        var f = card.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
      }
    });

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredInstall = e;
    });
    window.addEventListener('appinstalled', function () {
      toast('🎉 홈 화면에 추가됐어요!');
    });

    function onReturn() {
      if (document.visibilityState === 'hidden') return;
      var credited = syncScores(true);
      if (credited.length) { renderBoard(); renderToday(); }
    }
    window.addEventListener('pageshow', function (ev) { if (ev.persisted) onReturn(); });
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
  }

  // ------------------------------------------------------------ PWA 서비스 워커
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    var go = function () {
      navigator.serviceWorker.register('sw.js').catch(function (err) {
        if (window.console && console.warn) console.warn('[junyoung-arcade] 서비스 워커 등록 실패:', err);
      });
    };
    if (document.readyState === 'complete') go();
    else window.addEventListener('load', go);
  }

  // ------------------------------------------------------------ 시작
  function init() {
    bindStaticUI();
    renderNickChips();
    registerServiceWorker();
    loadGames().then(function (list) {
      games = list;
      todayGame = games.filter(function (g) { return g.status === 'live' && g.today; })[0]
        || games.filter(function (g) { return g.status === 'live'; })[0] || null;
      syncScores(true);
      renderToday();
      renderBoard();
      renderRecent();
      renderGrid();
      document.body.classList.add('ready');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
