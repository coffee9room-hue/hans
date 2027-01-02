# 🕹️ 준영이 오락실 (junyoung_arcade)

준영이(초4)의 손그림 캐릭터로 만든 **가족 게임 모음 아케이드 포털 v1.0**.
`한판(hanpan.quickgames.workers.dev)`의 따뜻한 노란색 아케이드 감성을 오마주해 **100% 자체 제작**한 정적 웹앱입니다. (외부 라이브러리·CDN·폰트 없음)

- **라이브:** https://coffee9room-hue.github.io/hans/junyoung_arcade/
- **1호 게임:** [꼬꼬 대파 히어로](../chicken_egg_hero/) — `https://coffee9room-hue.github.io/hans/chicken_egg_hero/`

## 구성 파일

| 파일 | 역할 |
|---|---|
| `index.html` | 포털 화면 (헤더 · 오늘의 게임 · 최고점 보드 · 최근 플레이 · 모든 게임 · 모달 · 토스트) |
| `style.css` | 노란색(`#FFD84D`~`#FFE066`) 테마, 굵은 다크 브라운 테두리(`#3A2610`), 카드·배지·모달 스타일 |
| `app.js` | `games.json` 로드·렌더, 즐겨찾기/검색/필터, 최고점 연동, 최근 플레이, 공유, PWA 설치 안내 |
| `games.json` | **게임 목록 데이터** — 새 게임은 여기에 항목만 추가하면 바로 늘어납니다 |
| `manifest.webmanifest` | PWA 매니페스트 (`준영이 오락실`, standalone, `#FFD84D`) |
| `sw.js` | 서비스 워커 — **네트워크 우선**(늘 최신), 오프라인일 때만 캐시로 표시. 크롬 설치 가능(PWA) 조건 충족 |
| `assets/thumb_chicken.webp` · `.png` | 1호 게임 표지 일러스트(640×640). 하이브리드 표지 — `downloads/junyoung_arcade/thumb_chicken_hero.png`에서 생성 |
| `assets/icon-192.png` · `icon-512.png` | PWA 앱 아이콘 (같은 표지 일러스트) |
| `assets/icon-maskable-512.png` | maskable 아이콘 (가장자리 흐린 배경 + 가운데 78% 일러스트) |
| `assets/apple-touch-icon.png` · `favicon-32.png` | iOS 홈 화면 아이콘 · 파비콘 |

## 기능

1. **헤더** — 타이틀 `준영이 오락실` / 부제 `준영이(초4) 손그림으로 만든 가족 게임 모음`, `공유하기`(Web Share → 안 되면 링크 복사), `홈 화면에 추가`(PWA 설치 프롬프트 + 안드로이드·아이폰 단계별 안내 모달).
2. **상단 하이라이트 바 (2열, 모바일 1열)**
   - `오늘의 게임`: `games.json`의 `today: true` 게임(꼬꼬 대파 히어로) 표지·설명·`▶ 한판 하기` 바로가기·내 최고점.
   - `내 최고점 보드`: 가족 닉네임 전환(🎨 준영 · ⚽ 준희 · 🪄 아빠 · 🌸 엄마) + 선택한 사람의 최고점 + 가족 순위 4줄.
     게임 본체의 `localStorage['chickenEggHero.v1'].best`를 같은 주소(`github.io`)에서 바로 읽어와 자동 반영합니다.
3. **최근 플레이** — 게임을 연 순서대로 가로 스크롤 칩(최대 8개). 기록이 없으면 첫 한판 안내 칩.
4. **모든 게임 그리드** — 모바일 2열 · 태블릿 3열 · PC 4열. 1호 게임 LIVE 카드(`NEW`, 표지, `표지 일러스트 · 게임 속은 준영이 진짜 손그림!`) + 준비중 슬롯 3칸(`COMING SOON`, 탭하면 *"준영이가 다음 캐릭터 그림을 그려 주면 여기에 바로 추가돼요!"* 모달).
5. **즐겨찾기 `☆/★` · `전체 / ★ 즐겨찾기` 필터 · 검색바** — 모두 `localStorage['junyoungArcade.v1']`에 영구 저장.
6. **PWA** — `manifest.webmanifest` + 192/512/maskable 아이콘 + `apple-touch-icon` + 서비스 워커(`sw.js`, 네트워크 우선). 크롬 `설치` 배너(가능한 기기) 또는 메뉴의 `홈 화면에 추가`로 앱처럼 열립니다.

## 새 게임 추가하는 법

`games.json`의 `games` 배열에 항목을 하나 더 넣고, 준비중 슬롯(`slot-N`)을 지우면 끝입니다.

```json
{
  "id": "새_게임_폴더명",
  "no": 2,
  "status": "live",
  "badge": "NEW",
  "title": "게임 이름",
  "tagline": "오늘의 게임 카드에 들어갈 한 줄",
  "description": "카드에 보여 줄 두 줄 설명",
  "note": "표지 일러스트 · 게임 속은 준영이 진짜 손그림!",
  "url": "../새_게임_폴더/",
  "thumb": "assets/thumb_새게임.webp",
  "thumbAlt": "썸네일 대체 텍스트",
  "tags": ["검색어1", "검색어2"],
  "meta": ["2호 게임", "혼자서 놀기"],
  "today": false,
  "scoreKey": "게임이_저장하는_localStorage_키"
}
```

- `status: "coming_soon"` 이면 준비중 슬롯 카드가 됩니다.
- `scoreKey`를 넣으면 그 게임의 최고점(`{best: 숫자}` 형태 JSON)을 보드에 자동 연동합니다. 없으면 점수 연동만 건너뜁니다.
- `games.json`을 못 불러오면 `app.js` 안의 `FALLBACK_GAMES`로 같은 화면을 그립니다.

## 저장소(localStorage) 키

| 키 | 내용 |
|---|---|
| `junyoungArcade.v1` | `{nick, favs[], recent[], scores{nick:{gameId:점수}}, seenBest{gameId:점수}, lastPlay{id,nick,t}}` |
| `chickenEggHero.v1` | 꼬꼬 대파 히어로 본체가 쓰는 `{best, muted}` — 읽기만 함 (게임 폴더는 무변경) |

최고점 동기화 규칙: 게임에서 돌아왔을 때 게임 저장소의 `best`가 이전에 본 값보다 크면, 6시간 안에 그 게임을 연 닉네임(없으면 현재 닉네임)의 기록으로 남깁니다.

## 검증 (2027-01-02 · Playwright Chromium)

- **227/227 PASS** — 데스크톱 `1280×800` + 모바일 `390×844`(터치, DPR 2) 두 뷰포트.
- 가로 넘침 0 (desktop/mobile `scrollWidth == innerWidth`), 콘솔 오류 0, 페이지 오류 0, 실패 요청 0.
- HTTP 200: `index.html`, `games.json`, `manifest.webmanifest`, `style.css`, `app.js`, `thumb_chicken.webp/.png`, `icon-192/512/maskable`, `apple-touch-icon`, `favicon-32`.
- 그리드 열 수: desktop 4열 · mobile 2열. 모든 `img`에 `alt` 속성.
- `오늘의 게임`·카드·최근 플레이 링크 → `../chicken_egg_hero/` (절대주소 `.../hans/chicken_egg_hero/`), 카드 썸네일 로드 확인.
- 즐겨찾기 토글 ★ + 토스트 + 새로고침 유지, `즐겨찾기` 필터 1장 · 빈 즐겨찾기 안내 · 전체 복귀, 검색("닭"·"슈팅" 1장, "준비중" 3장, 없는 단어 → 안내, ✕ 지우기).
- 준비중 모달(제목·본문·알겠어요·Esc·Enter 열기·배경 클릭 닫기·포커스·배경 스크롤 잠금), 설치 안내 모달(안드로이드·아이폰 각 3단계).
- 공유하기 → 클립보드에 포털 주소 복사 + 토스트.
- 닉네임 전환·저장 유지, 게임 최고점(1,234) 자동 표시, 게임에 다녀오면 `아빠` 명의로 2,500점 승격 + 최근 플레이 칩 등록, 새로고침 후 유지.
- 서비스 워커 활성(scope `/junyoung_arcade/`), 페이지 제어 확인, **오프라인 재접속에도 캐시로 포털 열림 + 저장 기록 유지**.
- 스크린샷: `downloads/junyoung_arcade/preview_desktop.png` · `preview_mobile.png`.

## 참고

- 표지 일러스트는 하이브리드 확정안(한판 스타일 카툰 일러스트), 게임 속 캐릭터는 준영이 손그림 누끼 그대로 유지합니다. `chicken_egg_hero/` 본체는 건드리지 않습니다.
- 헤드리스 환경이라 실제 폰(안드로이드 크롬)의 `홈 화면에 추가` 설치 배너·Web Share 시트는 실기기에서 한 번 확인하면 좋습니다.
