# 🕹️ 준영이 오락실 (junyoung_arcade)

준영이(초4)의 손그림 캐릭터로 만든 **가족 게임 모음 아케이드 포털 v1.5 — 1~9호 게임 전부 원터치 플레이**.
`한판(hanpan.quickgames.workers.dev)`의 따뜻한 노란색 아케이드 감성을 오마주해 **100% 자체 제작**한 정적 웹앱입니다. (외부 라이브러리·CDN·폰트 없음)

- **라이브:** https://coffee9room-hue.github.io/hans/junyoung_arcade/
- **1호** [꼬꼬 대파 히어로](../chicken_egg_hero/) — `https://coffee9room-hue.github.io/hans/chicken_egg_hero/` · 배지 `NEW` · `chickenEggHero.v1`
- **2호** [1000톤 근육 닭 케틀벨 팡팡!](../muscle_chicken_slam/) — `https://coffee9room-hue.github.io/hans/muscle_chicken_slam/` · 배지 `리듬 액션` · `muscleChickenSlam.v1`
- **3호** [종이왕국 디펜스](../paper_defense/) — `https://coffee9room-hue.github.io/hans/paper_defense/` · 배지 `디펜스` · `paperDefense.v1.best`
- **4호** [고래 파도 점프](../whale_jump/) — `https://coffee9room-hue.github.io/hans/whale_jump/` · 배지 `점프 러너` · `whaleJump.v1`
- **5호** [준영이 올스타즈 배틀](../allstars_battle/) — `https://coffee9room-hue.github.io/hans/allstars_battle/` · 배지 `2인 대전`
- **6호** [종이 로켓 1945](../paper_rocket_1945/) — `https://coffee9room-hue.github.io/hans/paper_rocket_1945/` · 배지 `비행기 슈팅` · `paperRocket1945.v1`
- **7호** [터보 옐로우 vs 로켓 레드](../turbo_yellow_car/) — `https://coffee9room-hue.github.io/hans/turbo_yellow_car/` · 배지 `추격 슈팅` · `turboYellowCar.v1` (✂️ 손그림 ↔ 🎨 일러스트 전환)
- **8호** [사이버 아레나](../cyber_arena/) — `https://coffee9room-hue.github.io/hans/cyber_arena/` · 배지 `3D 배틀로얄` · `cyberArena.v1` (Three.js 3D · TPS↔FPS 바이저 · 전용 수노 BGM)
- **9호** [카드 짝맞추기 40장](../card_match_40/) — `https://coffee9room-hue.github.io/hans/card_match_40/` · 배지 `카드 짝맞추기` · `cardMatch40.v1` (오늘의 게임 · 20종 캐릭터 40장 · 손그림↔일러스트 · 2인 대결 · 시간제한)

## 구성 파일

| 파일 | 역할 |
|---|---|
| `index.html` | 포털 화면 (헤더 · 오늘의 게임 · 최고점 보드 · 최근 플레이 · 모든 게임 · 모달 · 토스트) |
| `style.css` | 노란색(`#FFD84D`~`#FFE066`) 테마, 굵은 다크 브라운 테두리(`#3A2610`), 카드·배지·모달 스타일 |
| `app.js` | `games.json` 로드·렌더, 즐겨찾기/검색/필터, 최고점 연동, 최근 플레이, 공유, PWA 설치 안내 |
| `games.json` | **게임 목록 데이터** — 1~9호 9개 게임 모두 `status: "live"` |
| `manifest.webmanifest` | PWA 매니페스트 (`준영이 오락실`, standalone, `#FFD84D`) |
| `sw.js` | 서비스 워커 — **네트워크 우선**(늘 최신), 오프라인일 때만 캐시로 표시. 캐시 `junyoung-arcade-v9` |
| `assets/thumb_chicken.webp` · `.png` | 1호 표지 일러스트 (640×640) — `downloads/junyoung_arcade/thumb_chicken_hero.png`에서 생성 |
| `assets/thumb_muscle_chicken.webp` · `.png` | 2호 표지 일러스트 (640×640) — `downloads/junyoung_arcade/thumb_muscle_chicken.png`(1024)에서 리사이즈·최적화 |
| `assets/thumb_paper_defense.webp` · `.png` | 3호 표지 일러스트 (640×640) — `downloads/junyoung_arcade/thumb_paper_defense.png`(1024)에서 리사이즈·최적화 |
| `assets/thumb_whale_jump.webp` · `.png` | 4호 표지 일러스트 (640×640) — `downloads/junyoung_arcade/thumb_whale_jump.png`(1024)에서 리사이즈·최적화 |
| `assets/thumb_allstars_battle.webp` | 5호 표지 일러스트 — `downloads/junyoung_arcade/thumb_allstars_battle.png`에서 생성 |
| `assets/thumb_paper_rocket_v32.webp` | 6호 표지 일러스트 — `downloads/junyoung_arcade/thumb_paper_rocket_v32.png`에서 생성 |
| `assets/thumb_turbo_yellow.webp` | 7호 표지 일러스트 (960×540) — `downloads/junyoung_arcade/thumb_turbo_yellow.png`(960×540)에서 생성 |
| `assets/thumb_cyber_arena.webp` | 8호 표지 일러스트 (960×540) — `downloads/junyoung_arcade/thumb_cyber_arena.png`(960×540, 카툰 안경+헬멧 시안)에서 생성 |
| `assets/thumb_card_match_40.webp` | 9호 표지 일러스트 (960×540) — `downloads/junyoung_arcade/thumb_card_match_40.png`(960×540, 카드 뒷면 카툰 준영+캐릭터 카드)에서 생성 |
| `assets/icon-192.png` · `icon-512.png` | PWA 앱 아이콘 (1호 표지 일러스트) |
| `assets/icon-maskable-512.png` | maskable 아이콘 (가장자리 흐린 배경 + 가운데 78% 일러스트) |
| `assets/apple-touch-icon.png` · `favicon-32.png` | iOS 홈 화면 아이콘 · 파비콘 |

- 썸네일은 화면에 `.webp`(장당 52~73KB, q82)를 쓰고, 같은 그림 `.png`(640×640, optimize)도 함께 둡니다. 원본 1024 PNG(1.3~1.6MB)는 `downloads/junyoung_arcade/`에 그대로 있습니다.
- 서비스 워커 precache에는 포털이 실제로 불러오는 `.webp` 4장만 넣습니다(오프라인 첫 설치 용량을 가볍게).

## 기능

1. **헤더** — 타이틀 `준영이 오락실` / 부제 `준영이(초4) 손그림으로 만든 가족 게임 모음`, `공유하기`(Web Share → 안 되면 링크 복사), `홈 화면에 추가`(PWA 설치 프롬프트 + 안드로이드·아이폰 단계별 안내 모달).
2. **상단 하이라이트 바 (2열, 모바일 1열)**
   - `오늘의 게임`: `games.json`의 `today: true` 게임(9호 카드 짝맞추기 40장) 표지·설명·`▶ 한판 하기` 바로가기·내 최고점.
   - `내 최고점 보드`: 가족 닉네임 전환(🎨 준영 · ⚽ 준희 · 🪄 아빠 · 🌸 엄마) + 선택한 사람의 최고점 + 가족 순위 4줄.
     게임 본체의 `localStorage` 최고점을 같은 주소(`github.io`)에서 바로 읽어와 자동 반영합니다.
3. **최근 플레이** — 게임을 연 순서대로 가로 스크롤 칩(최대 8개). 기록이 없으면 첫 한판 안내 칩.
4. **모든 게임 그리드** — 모바일 2열 · 태블릿 3열 · PC 4열. **9장 모두 LIVE 카드**(`한판 9개 · 준비 중 0개`):
   | 번호 | 제목 | 배지 | 카드 설명 | 카드 아래 한 줄 |
   |---|---|---|---|---|
   | 1호 | 꼬꼬 대파 히어로 | `NEW` | 준영이가 그린 닭 캐릭터가 주인공! … | 표지 일러스트 · 게임 속은 준영이 진짜 손그림! |
   | 2호 | 1000톤 근육 닭 케틀벨 팡팡! | `리듬 액션` | 1000톤 케틀벨 타이밍 강타! 프라이팬은 피해! | 표지 일러스트 · 게임 속은 준영이 진짜 손그림! |
   | 3호 | 종이왕국 디펜스 | `디펜스` | 괴물들을 막고 아빠 손가락 "딱!"으로 꽃·하트 정화! | 표지 일러스트 · 게임 속은 종이 컷아웃 스타일! |
   | 4호 | 고래 파도 점프 | `점프 러너` | 2단 물대포 점프 & 무지개 조개 거대 파도 돌진! | 표지 일러스트 · 게임 속은 스케치북 파스텔 바다! |
   | 5호 | 준영이 올스타즈 배틀 | `2인 대전` | 9명 전원 필살기·공격 포즈! … | 온라인 2인 대전(PeerJS) · 공격 포즈 9종 완비! |
   | 6호 | 종이 로켓 1945 | `비행기 슈팅` | 3탄 보스 러시 · 보스 필살기 포즈 전환 · … | v3.2 · 수노 BGM · 듀얼 스킨 · 3탄 보스 러시! |
   | 7호 | 터보 옐로우 vs 로켓 레드 | `추격 슈팅` | 🔨 망치로 총 달린 터보 카 변신! … | 준영이 손그림 ↔ 카툰 일러스트 실시간 전환 · 수노 BGM! |
   | 8호 | 사이버 아레나 | `3D 배틀로얄` | 헬멧 쓰고 네온 도심으로! … | 3D WebGL(Three.js) · v2.0 고퀄 카툰 빌보드 · TPS↔FPS 바이저 · 전용 수노 BGM! |
   | 9호 | 카드 짝맞추기 40장 | `카드 짝맞추기` | 20종 캐릭터 40장! 같은 그림·손그림↔일러스트·2인 대결·시간제한까지! | 20종 캐릭터 40장 · 손그림↔일러스트 · 2인 대결 · 시간제한 · 최고점 기록! |
   - 카드를 누르면 `../<게임 폴더>/` 로 이동(최근 플레이·플레이어 기록), 오른쪽 위 `☆/★` 즐겨찾기.
   - `status: "coming_soon"` 슬롯이 다시 생기면 예전처럼 `COMING SOON` 카드 + *"준영이가 다음 캐릭터 그림을 그려 주면 여기에 바로 추가돼요!"* 모달로 보입니다(5호 자리 대비 코드 유지).
5. **즐겨찾기 `☆/★` · `전체 / ★ 즐겨찾기` 필터 · 검색바** — 모두 `localStorage['junyoungArcade.v1']`에 영구 저장.
6. **PWA** — `manifest.webmanifest` + 192/512/maskable 아이콘 + `apple-touch-icon` + 서비스 워커(`sw.js`, 네트워크 우선). 크롬 `설치` 배너(가능한 기기) 또는 메뉴의 `홈 화면에 추가`로 앱처럼 열립니다.

## 새 게임 추가하는 법

`games.json`의 `games` 배열에 항목을 하나 더 넣고, 준비중 슬롯(`slot-N`)을 지우면 끝입니다. `app.js`의 `FALLBACK_GAMES`에도 같은 항목을 넣고, 썸네일을 `assets/`에 넣은 뒤 `sw.js`의 `CACHE` 버전을 올리고 `PRECACHE`에 추가하세요.

```json
{
  "id": "새_게임_폴더명",
  "no": 5,
  "status": "live",
  "badge": "장르 배지",
  "title": "게임 이름",
  "tagline": "오늘의 게임 카드에 들어갈 한 줄",
  "description": "카드에 보여 줄 두 줄 설명",
  "note": "표지 일러스트 · 게임 속은 …",
  "url": "../새_게임_폴더/",
  "thumb": "assets/thumb_새게임.webp",
  "thumbAlt": "썸네일 대체 텍스트",
  "character": "검색에 걸릴 캐릭터 이름들",
  "tags": ["검색어1", "검색어2"],
  "meta": ["5호 게임", "혼자서 놀기"],
  "controls": "PC: … / 폰: …",
  "addedAt": "2027-01-02",
  "today": false,
  "scoreKey": "게임이_저장하는_localStorage_키"
}
```

- `scoreKey`를 넣으면 그 게임의 최고점을 보드에 자동 연동합니다. 읽는 형식은 두 가지:
  - `{best: 숫자, …}` JSON — 1·2·4호 (`chickenEggHero.v1`, `muscleChickenSlam.v1`, `whaleJump.v1`)
  - 숫자만 저장한 키 — 3호 (`paperDefense.v1.best` → `4567` 같은 숫자)
- `games.json`을 못 불러오면 `app.js` 안의 `FALLBACK_GAMES`(같은 1~4호 내용)로 같은 화면을 그립니다.

## 저장소(localStorage) 키

| 키 | 주인 | 내용 |
|---|---|---|
| `junyoungArcade.v1` | 포털 | `{nick, favs[], recent[], scores{nick:{gameId:점수}}, seenBest{gameId:점수}, lastPlay{id,nick,t}}` |
| `chickenEggHero.v1` | 1호 본체 | `{best, muted}` — 읽기만 함 |
| `muscleChickenSlam.v1` | 2호 본체 | `{best, muted}` — 읽기만 함 |
| `paperDefense.v1.best` | 3호 본체 | 최고 점수 숫자 — 읽기만 함 (`paperDefense.v1.muted`는 음소거라 안 읽음) |
| `whaleJump.v1` | 4호 본체 | `{best, muted}` — 읽기만 함 |

최고점 동기화 규칙: 게임에서 돌아왔을 때 게임 저장소의 `best`가 이전에 본 값보다 크면, 6시간 안에 그 게임을 연 닉네임(없으면 현재 닉네임)의 기록으로 남깁니다. 게임 폴더는 무변경(읽기만).

## 검증 (2027-01-02 · Playwright Chromium · 1~4호 연결 후)

- **343/343 PASS** — 데스크톱 `1280×800` + 모바일 `390×844`(터치, DPR 2) 두 뷰포트.
- HTTP 200: `index.html`, `games.json`, `style.css`, `app.js`, `sw.js`, `manifest.webmanifest`, 썸네일 4종 `.webp` + `.png`, 아이콘 5종. 실패 요청 0.
- 카드 4장 모두 `.is-live` · 준비중 0장 · 카운트 칩 `한판 4개 · 준비 중 0개` · 제목·링크(`../<폴더>/`)·배지(`NEW`/`리듬 액션`/`디펜스`/`점프 러너`)·설명·meta 칩·alt·썸네일 4장 로드(`naturalWidth 640`).
- 4개 카드 클릭 → 각 게임 폴더로 이동(캔버스 표시) → 돌아오면 `아빠` 명의 최고점 승격 + 최근 플레이 등록, 새로고침 후 유지. `▶ 한판 하기` → 1호 이동.
- 4개 게임 실제 저장 키로 최고점 기록: `chickenEggHero.v1` 1,234 · `muscleChickenSlam.v1` 2,345 · `paperDefense.v1.best` 4,567 · `whaleJump.v1` 3,456 → `junyoungArcade.v1.scores.준희`에 4개 모두 반영, 보드 표시 1,234.
- 즐겨찾기 토글 ★ + 토스트 + 새로고침 유지, `즐겨찾기` 필터 1장·빈 즐겨찾기 안내, 검색(`닭` 2 · `슈팅` 1 · `케틀벨` 1 · `디펜스` 1 · `점프 러너` 1 · `고래` 2 · `아빠 손가락` 1 · 없는 단어 안내 · ✕ 지우기).
- 설치 안내 모달(안드로이드·아이폰 각 3단계), 공유하기 → 클립보드에 포털 주소 + 토스트.
- 서비스 워커 활성(scope `/junyoung_arcade/`), 캐시 `junyoung-arcade-v2`에 썸네일 4장 precache, **오프라인에도 포털 열림 + 썸네일 4장 + 저장 기록 유지**.
- `games.json` 요청을 막았을 때 `FALLBACK_GAMES`로 4장 live 동일 표시, 콘솔 오류 0.
- 가로 넘침 0 (desktop·mobile), 콘솔 error 0, 페이지 오류 0.
- 스크린샷: `downloads/junyoung_arcade/preview_desktop_4games.png` · `preview_mobile_4games.png`.
- 교차 검토: Gemini(`gemini-3.5-flash-lite`)에 diff 검토 요청 → 버그 없음 · scoreKey 4종 소스 일치 · FALLBACK/games.json 동기 확인.

## 참고

- 표지 일러스트는 하이브리드 확정안(한판 스타일 카툰 일러스트), 게임 속 캐릭터는 1·2호 준영이 손그림 누끼 / 3호 종이 컷아웃 / 4호 스케치북 파스텔 바다입니다. 게임 본체 폴더(`chicken_egg_hero/` · `muscle_chicken_slam/` · `paper_defense/` · `whale_jump/`)는 건드리지 않습니다.
- 헤드리스 환경이라 실제 폰(안드로이드 크롬)의 `홈 화면에 추가` 설치 배너·Web Share 시트·실기기 소리/터치는 실기기에서 한 번 확인하면 좋습니다.
