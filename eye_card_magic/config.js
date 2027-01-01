/* =========================================================================
 *  루시드매직 · 눈동자 카드 리빌 — 설정 파일 (상민님이 직접 고치는 곳)
 * =========================================================================
 *  이 파일 하나만 고치면 사진 교체·눈 좌표·카드 크기·반사광·전송 서버가 바뀝니다.
 *
 *  [상민님 실제 사진으로 바꾸는 법 — 3분]
 *  1) 새 사진을 assets/ 폴더에 넣습니다. (정면·클로즈업일수록 눈동자가 커서 유리)
 *  2) 아래 photo.src 를 새 파일 이름으로 바꿉니다.
 *  3) 양쪽 눈의 x, y, radius 를 새 사진 기준으로 잽니다.
 *     - 눈동자(홍채) 왼쪽 끝·오른쪽 끝 픽셀을 재서 (left+right)/2 = x, (right-left)/2 = radius.
 *     - 위·아래 끝을 재서 (top+bottom)/2 = y, (bottom-top)/2 = ryScale * radius.
 *     - 좌표는 사진의 '원본 픽셀' 기준입니다(화면 표시 크기 아님).
 *     - 보정이 편하도록 magician.html 또는 index.html 뒤에 ?calibrate=1 을 붙이면
 *       눈 위치·반지름 가이드 원이 화면에 겹쳐 보입니다(관객이 여는 주소에는 붙이지 마세요).
 *  4) tiltDeg 는 눈동자 기울기(시계방향 +, 이 사진은 머리가 기울어 약 -18°).
 *  5) highlight 는 원본 눈에 있던 반사광(하얀 점) 위치입니다. dx,dy = 눈 중심에서의 오프셋.
 * -------------------------------------------------------------------------
 *  ※ 이 사진은 상반신 크롭(원본 1102x2048 → 크롭 860x1120 → 2배 Lanczos 1720x2240)이며
 *     얼굴·눈은 AI 변형 없이 순수 크롭/리사이즈만 했습니다.
 */
window.EYE_CARD_CONFIG = {

  photo: {
    src: 'assets/magician_portrait.jpg',     // 확정: 상반신 크롭(1720x2240)
    alt: '한상민 마술사'
  },

  eyes: [
    /* 관객 화면에서 왼쪽 눈 (상민님 오른쪽 눈).
       사진 1720x2240 기준 실측: 홍채 중심 (546, 596), 반지름 약 15.3px, 기울기 -18° */
    {
      id: 'viewerLeft',
      x: 546.0, y: 596.0,
      radius: 15.3,
      rxScale: 1.00, ryScale: 0.95,
      tiltDeg: -18,
      cardHeightRatio: 0.85,   // 카드 높이 = 홍채 지름(radius*2) * 이 값
      cardOffsetX: 0, cardOffsetY: 0,
      opacity: 0.80,
      highlight: { dx: 1.2, dy: -8.4, rx: 3.6, ry: 4.6, rotDeg: -18, alpha: 0.88 }
    },
    /* 관객 화면에서 오른쪽 눈 (상민님 왼쪽 눈).
       실측: 홍채 중심 (726, 536), 반지름 약 15.0px, 기울기 -18° */
    {
      id: 'viewerRight',
      x: 726.0, y: 536.0,
      radius: 15.0,
      rxScale: 1.00, ryScale: 0.95,
      tiltDeg: -18,
      cardHeightRatio: 0.84,
      cardOffsetX: 0, cardOffsetY: 0,
      opacity: 0.80,
      highlight: { dx: -1.6, dy: -6.2, rx: 3.2, ry: 4.2, rotDeg: -18, alpha: 0.80 }
    }
  ],

  card: {
    aspect: 1.40,             // 카드 세로/가로 비율 (트럼프 표준 88.9/63.5)
    cornerRatio: 0.12,        // 모서리 둥글기 (가로 기준)
    paper: '#efe9da',         // 카드 종이색
    ink: '#17161c',           // 검정 무늬 잉크
    red: '#c8102e',           // 빨강 무늬 잉크
    curve: 0.34,              // 구면(배럴) 왜곡 세기 0(평면)~0.6
    tint: 'rgba(72,42,24,0.30)',      // 홍채 색과 섞는 따뜻한 덧칠
    edgeShade: 'rgba(10,6,4,0.58)',   // 가장자리 어두워짐(둥근 눈 표면 느낌)
    rimFeather: 0.34          // 홍채 테두리에서 카드가 흐려지는 비율 0~0.8
  },

  zoom: {
    minZoom: 1,
    maxZoom: 20,              // 핀치 최대 확대(화면 맞춤=1 기준)
    doubleTapZoom: 13,        // 두 번 탭했을 때 바로 확대되는 배율
    maxDpr: 2                 // 캔버스 해상도 상한(iOS Safari 메모리 보호 — 3으로 올리면 더 선명하지만 무거움)
  },

  reveal: { fadeMs: 420 },    // 카드가 나타날 때 밝아지는 시간

  radio: {
    topicPrefix: 'lucid-ec-',
    /* ver 2027-01-01 실측(2차):
       - ntfy.sh 공식 서버는 외부 웹페이지 발행(Origin 헤더)을 403 blocked 로 거부 → 쓰지 않음.
       - ntfy.adminforge.de: 브라우저 발행(200)·SSE 구독(CORS *) 모두 정상 → 기본(0번) 서버.
       - ntfy.envs.net: 서버 전체 토픽 수 한도에 걸리면 HTTP 429
         {"code":42904,"error":"limit reached: the total number of topics on the server has been reached…"}
         로 새 방(새 토픽) 발행을 거부함(실측) → 예비(1번)로 내림.
       - MQTT(EMQX/HiveMQ)는 가입 없이 브라우저에서 바로 쓰고 retained 로 늦게 접속한 관객도 복구 가능.
         (일부 공용 와이파이에서 8084/8884 포트가 막힐 수 있어 예비 경로로 둠) */
    serverOrderVersion: 2,   // 서버 순서가 바뀌면 올림 — 기기에 저장된 옛 서버 번호(lucid_ec_server)를 무효화
    servers: [
      { id: 'adminforge', type: 'ntfy', label: 'ntfy.adminforge.de',      base: 'https://ntfy.adminforge.de' },
      { id: 'envs',       type: 'ntfy', label: 'ntfy.envs.net (예비)',   base: 'https://ntfy.envs.net' },
      { id: 'emqx',       type: 'mqtt', label: 'EMQX MQTT (wss 8084)', url: 'wss://broker.emqx.io:8084/mqtt' },
      { id: 'hivemq',     type: 'mqtt', label: 'HiveMQ MQTT (wss 8884)', url: 'wss://broker.hivemq.com:8884/mqtt' }
    ],
    defaultServer: 0,
    mqttLib: 'vendor/mqtt.min.js',
    pollIntervalMs: 2600      // SSE 가 끊겼을 때만 쓰는 예비 폴링 간격
  },

  magician: {
    swipeMinPx: 34,            // 이보다 길게 밀면 스와이프
    gridHeightRatio: 0.45,     // 하단 45% = 한 손 엄지 그리드
    confirmTopRatio: 0.22,     // 상단 22% 더블탭 = 확정
    rehearsalZonePx: 76,       // 좌상단 76px 안 3연속 탭 = 리허설 토글
    qrZonePx: 76,              // 우상단 76px 안 2연속 탭 = QR 오버레이
    suits: { up: 's', right: 'h', down: 'd', left: 'c' },   // ↑♠ →♥ ↓♦ ←♣
    vibrate: true,             // Android: navigator.vibrate 사용
    audioClick: false,         // iOS(진동 미지원)용 아주 짧은 클릭음 — 공연 중 들릴 수 있어 기본 꺼둠

    /* 가이드 3단계 (폰 좌상단 3연탭 또는 qr.html에서 선택 · localStorage에 저장)
     *   subtle   = ① 은은한 가이드(기본): 모양 스와이프 전 깨끗, 스와이프 뒤에만 하단 45% 극저대비 점 격자+희미한 라벨
     *   practice = ② 연습 모드: 뚜렷한 4×4 가이드 + 돋보기 미리보기 + 상태 알약
     *   hidden   = ③ 완전 투명: 공연용, 화면에 아무것도 안 보임 */
    guide: {
      defaultMode: 'subtle',
      defaultOpacity: 0.18,     // 은은한 가이드 기본 농도 (?op=0.18)
      opacities: { weak: 0.10, mid: 0.18, strong: 0.30 },   // qr.html 약 / 중 / 강
      minOpacity: 0.05,
      maxOpacity: 0.45
    },

    /* 진동 패턴(ms) — Android Chrome 즉시 체감. 배열 = [진동, 쉼, 진동, …] */
    patterns: {
      suit:    [35],                     // 모양 스와이프 성공
      rank:    [22],                     // 숫자(A~K) 탭
      cancel:  [20, 40, 20],             // 취소 탭
      confirm: [50, 35, 50],             // 확정 탭(전송 시작)
      sent:    [90],                     // 서버 전송 완료(성공)
      fail:    [30, 50, 30, 50, 30],     // 서버 전송 실패
      mode:    [18]                      // 가이드 모드 전환(3연탭)
    }
  },

  defaultRoom: 'DEMO01'        // 주소에 room 이 없을 때 쓰는 체험용 방 코드
};
