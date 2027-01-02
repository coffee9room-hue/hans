# 🃏 카드 짝맞추기 40장 (card_match_40) — 준영이 오락실 9호

20종 캐릭터 **40장(20쌍)** 카드 짝맞추기. 단일 `index.html`(인라인 CSS·JS, 외부 라이브러리·CDN·폰트 없음) 정적 웹앱.

- **라이브:** https://coffee9room-hue.github.io/hans/card_match_40/
- **오락실 포털(9호 · 오늘의 게임):** https://coffee9room-hue.github.io/hans/junyoung_arcade/
- **저장 키:** `localStorage['cardMatch40.v1']` → `{ v, best, bestTime, plays, wins, muted }` (포털은 `o.best`를 최고점으로 읽음)
- **카드 뒷면:** 안경 쓴 카툰 준영이(공개 저장소 원칙 — 실제 아이 사진·영상·전체 실명 미사용, `assets/card_back.webp` 600×800)

## 게임 규칙

| 항목 | 내용 |
|---|---|
| 판 수 | **20쌍 40장(기본)** · 10쌍 20장 · 6쌍 12장 |
| 시간제한 | 무제한(기본) · 60초 · 90초 · 120초 · 180초 |
| 짝 모드 | **같은 그림**(기본 — 같은 일러스트 2장) · **손그림↔일러스트**(같은 캐릭터의 손그림 1장 + 일러스트 1장) |
| 인원 | 혼자서(기본) · **2인 대결**(P1↔P2 턴, 맞추면 한 번 더! 틀리면 턴 넘김) |
| 미리보기 | 시작 시 **잠깐 보기 1.5초**(켜기/끄기) |
| 화면 배치 | **가로 8×5 · 세로 5×8**(40장, 스크롤 없이 화면에 맞춤) / 10쌍 가로 5×4·세로 4×5 / 6쌍 가로 4×3·세로 3×4 |

- **점수:** 짝 1쌍 = `100 + min(콤보-1, 10) × 25`점. 연속으로 맞추면 콤보 상승(🔥 배지), 틀리면 콤보 0.
- **콤보/토스트:** 짝을 맞추면 황금 반짝임 + 캐릭터 이름 토스트(`꼬꼬 짝! +100 🔥 2콤보`, 2인은 `· 한 번 더!`).
- **연타 방지:** 두 장을 판정하는 동안(정답 180ms·오답 700ms) 입력 잠금 → 세 번째 카드 클릭 무시.
- **타임오버:** 남은 10초 이하 빨간 펄스+틱 소리, 0초가 되면 **타임오버 결과 화면**(맞춘 쌍·점수·`다시 도전`) — 단, 두 장 판정 중에는 타임아웃을 보류하고 마지막 짝을 맞추면 타임오버 대신 승리.
- **2인 결과:** P1·P2 쌍/점수 비교, `🎨 P1 승리!` / `⚽ P2 승리!` / `무승부!`.
- **기록:** 승리 시 최고 점수(`best`)와 20쌍 최단 완주(`bestTime`, 초)를 저장. 타임오버는 `plays`만 증가(최고점 미저장).
- **사운드:** Web Audio 절차 합성 6종(뒤집기 착 · 정답 띠링(콤보 상승) · 오답 뾱 · 10초 틱 · 승리 팡파르 · 타임오버) + 음소거(🔊/🔇, 저장됨). BGM 없음. `ctx.filter` 미사용.

## 20종 캐릭터

| # | id | 이름 | 일러스트 원본 | 손그림 원본 |
|---|---|---|---|---|
| 1 | kkokko | 꼬꼬 | allstars_battle/illust/chicken | allstars_battle/sketch/chicken |
| 2 | panda | 미니 판다 | allstars_battle/illust/panda | allstars_battle/sketch/panda |
| 3 | crab | 꽃게 | paper_rocket_1945/cartoon/crab | paper_rocket_1945/paper/crab |
| 4 | whale | 아기 고래 | `images` 신규 생성 | `images --edit` 손그림 생성 |
| 5 | car_yellow | 노란 터보 카 | turbo_yellow_car/illust/car_yellow | turbo_yellow_car/sketch/car_yellow |
| 6 | android | 사이버 안드로이드 | cyber_arena/sprites/bot_front_idle | `images --edit` 손그림 생성 |
| 7 | boss | 핑크 뿔 괴물 | paper_rocket_1945/cartoon/boss | paper_rocket_1945/paper/boss |
| 8 | pacman | 왕이빨 팩맨 | paper_rocket_1945/cartoon/pacman | paper_rocket_1945/paper/pacman |
| 9 | pig | 핑크 돼지 | allstars_battle/illust/pig | allstars_battle/sketch/pig |
| 10 | cow | 젖소 건슬링어 | allstars_battle/illust/cow | allstars_battle/sketch/cow |
| 11 | muscle_chicken | 갑옷 근육닭 | allstars_battle/illust/muscle_chicken | allstars_battle/sketch/muscle_chicken |
| 12 | rabbit_mecha | 토끼 메카 | allstars_battle/illust/rabbit_mecha | allstars_battle/sketch/rabbit_mecha |
| 13 | titan | 타이탄 메카 | allstars_battle/illust/titan | allstars_battle/sketch/titan |
| 14 | tuna_robot | 참치마요 로봇 | allstars_battle/illust/tuna_robot | allstars_battle/sketch/tuna_robot |
| 15 | toilet | 삼각김밥 변기 | allstars_battle/illust/toilet | allstars_battle/sketch/toilet |
| 16 | puffer | 복어 | paper_rocket_1945/cartoon/puffer | paper_rocket_1945/paper/puffer |
| 17 | rocket | 불꽃 로켓 | paper_rocket_1945/cartoon/rocket | paper_rocket_1945/paper/rocket |
| 18 | zombie | 초록 좀비 | paper_defense/assets/boss_zombie | `images --edit` 손그림 생성 |
| 19 | car_yellow_up | 터보 카 MAX | turbo_yellow_car/illust/car_yellow_up | turbo_yellow_car/sketch/car_yellow_up |
| 20 | car_red_boss | 빨간 로켓 트럭 | turbo_yellow_car/illust/car_red_boss | turbo_yellow_car/sketch/car_red_boss |

- 앞쪽 6·10종(꼬꼬·판다·꽃게·고래·터보 카·안드로이드·핑크 뿔 괴물·팩맨·돼지·젖소)이 6쌍/10쌍 판에도 등장합니다.
- 모든 캐릭터가 **일러스트 1장 + 손그림 1장**(총 40장)을 갖춰, `손그림↔일러스트` 모드에서 20쌍 전부 다른 그림 짝이 됩니다.
- 자산은 400×400 투명 `.webp`로 정규화(가장자리 22px 이상 여백, alpha 자동 크롭 → LANCZOS 리사이즈). 생성 스크립트 `tools/make_assets.py`.

## 파일 구성

| 경로 | 설명 |
|---|---|
| `index.html` | 게임 전체(HTML+CSS+JS, 약 50KB) |
| `assets/card_back.webp` | 카드 뒷면 (600×800, 안경 쓴 카툰 준영이 + 네이비·골드·시안 홀로그램 테두리) — `concept_01_junyoung_glasses.png` 참조 `images --edit` |
| `assets/cards/<id>.webp` | 캐릭터 일러스트 20장 |
| `assets/cards/<id>_sk.webp` | 캐릭터 손그림 20장 |
| `screenshots/` | 검증 스크린샷 (아래 목록) |
| `reviews/` | Gemini 3.6 Flash 교차 코드 리뷰 원문 |
| `tools/` | 자산 파이프라인·Playwright 검증 스크립트·결과 JSON |
| `../junyoung_arcade/` | 오락실 포털 9호 연동 (`games.json`·`app.js`·`sw.js v9`·`assets/thumb_card_match_40.webp`) |

## 검증용 훅 `window.CM40`

| 메서드 | 용도 |
|---|---|
| `CM40.state()` | 현재 상태(phase·lock·matched·score·combo·turn·pPairs·deck[{charId,img,faceUp,matched}]·cols/rows·cw/ch·orient) |
| `CM40.setConfig({pairs,timeLimit,mode,players,peek})` | 설정 변경(칩 UI 동기화) |
| `CM40.start()` / `CM40.click(i)` | 시작 · i번 카드 클릭 |
| `CM40.save()` | 저장값 사본 |
| `CM40.testSetRemaining(ms)` | (테스트 전용) 남은 시간을 ms로 당김 |

## 검증 결과 (Playwright headless Chromium · 2027-01-03)

| 스위트 | 결과 | 주요 내용 |
|---|---|---|
| `test_functional.py` (1280×800) | **40/40 PASS** | 시작 화면·기본 설정·잠깐 보기 1.5초·40장 이미지 로드(깨짐 0)·20종×2장·8×5 무스크롤·클릭 뒤집기·재클릭 무시·3장 연타 방지·0.7초 오답 복귀·정답/콤보 점수(100→225)·토스트·콤보 배지·오답 콤보 리셋·음소거 저장·20쌍 승리·localStorage `cardMatch40.v1`·다시 도전·← 설정·콘솔/pageerror/4xx 0 |
| `test_modes.py` (1280×800) | **34/34 PASS** | 60초 카운트다운·진행 바 감소·10초 빨간 펄스·틱·타임오버 결과·타임오버 후 다시 도전·2인 턴 전환(정답 유지/오답 교대)·승리 판정·손그림↔일러스트(일러스트+`_sk` 짝)·10쌍 완주·6쌍 완주·**시간 종료 직전 마지막 짝=승리**·**오답 판정 중 타임아웃 보류** |
| `test_mobile.py` (390×844 · 844×390, 터치·DPR2) | **16/16 PASS** | 세로 5×8(70×93)·무스크롤·HUD 한 줄·터치 뒤집기/짝 맞추기·회전 시 8×5 재배치·가로 8×5(48×64)·가로 시작 화면 무스크롤·60초 HUD 넘침 0 |
| `test_arcade.py` (포털) | **15/15 PASS** | 카드 9장 LIVE·9호 카드/오늘의 게임·썸네일 960×540·카드 클릭→게임 부팅·6쌍 완주 기록→포털 최고점 보드 반영·SW v9 precache·모바일 넘침 0 |

### 교차 코드 리뷰 — Gemini 3.6 Flash (`reviews/`)

- **1차** `2027-01-03_gemini-3.6-flash-code-review.md`: 자체 모순된 오탐 3건(오답 시 두 장 뒤집힘·3장 클릭 잠금 등은 코드/테스트로 정상 확인) 외에 **유효한 지적 2건** 반영 →
  1. 두 장 판정(정답 180ms·오답 700ms) 중 시간이 0이 되면 마지막 짝을 맞춰도 타임오버가 되는 경합 → `G.pendingPair`로 판정 중 타임아웃 보류 + `resumeClock()` 재개, 마지막 짝은 승리 처리.
  2. 2인 대결에서 맞춘 뒤 턴이 유지된다는 안내가 없음 → 토스트에 `· 한 번 더!` 추가.
- **2차(수정 후)** `2027-01-03_gemini-3.6-flash-code-review-postfix.md`: **치명적 버그 없음**. (지적 2건은 각각 이미 `faceUp` 가드로 처리됨, `bestTime`은 20쌍 전용 설계로 정상.)

## 스크린샷 (`screenshots/`)

| 파일 | 내용 |
|---|---|
| `01_start.png` | 시작 화면(40장·시간제한·짝 모드·인원 칩 + 카드 뒷면 미리보기) |
| `02_board_40_landscape.png` | 40장 뒷면 보드 가로 8×5 (1280×800) |
| `03_board_40_portrait_mobile.png` | 40장 뒷면 보드 세로 5×8 (390×844) |
| `04_play_flipped_matched.png` | 짝 맞춘 카드(황금) + 뒤집힌 카드 + 토스트 플레이 |
| `04b_play_after_miss.png` | 오답 카드가 다시 뒤집힌 뒤(맞춘 짝만 황금 테두리) |
| `05_win.png` | 20쌍 승리 결과(신기록·점수·시간·최고 콤보·뒤집은 횟수) |
| `06_danger_10s.png` / `06_timeover.png` | 10초 이하 빨간 펄스 경고 / 타임오버 결과 |
| `07_handdraw_mode.png` | 손그림↔일러스트 모드(10쌍) |
| `08_2p_turn.png` | 2인 대결(턴 표시·한 번 더 토스트) |
| `09_arcade_portal_9games.png` · `09b_arcade_portal_9grid.png` · `10_arcade_portal_mobile_9th.png` | 오락실 포털 9종(오늘의 게임 + 9호 카드) |
| `11_mobile_start.png` · `12_mobile_play.png` · `13_mobile_landscape_board.png` | 모바일 시작·플레이·가로 보드 |
| `verify_20_sheet.png` | **20종 캐릭터 전체 스프라이트 시트**(일러스트/손그림 나란히 — 겹침·깨짐·잘림 0 검수) |

## 미검증

- 실기기 Android Chrome에서의 실제 손가락 터치감·발열·배터리는 측정하지 못했습니다(헤드리스 390×844·844×390 터치 에뮬레이션 기준).
- 효과음은 재생·음소거·저장만 검증했고 실제 청취는 하지 못했습니다.
- 844×390 가로 폰에서 40장 카드는 48×64px로 작은 편입니다(8×5 고정 배치 요구에 따른 결과).
