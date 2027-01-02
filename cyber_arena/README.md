# 🎮 사이버 아레나 (Cyber Arena) v2.0

준영이 오락실 **8호 게임** — Three.js r170 기반 3D 배틀로얄 웹앱 (ES 모듈 15개, 빌드 도구 없음, 정적 GitHub Pages).

- **라이브:** https://coffee9room-hue.github.io/hans/cyber_arena/
- **오락실 포털(8호 · 오늘의 게임):** https://coffee9room-hue.github.io/hans/junyoung_arcade/
- **설계 근거:** Claude × Gemini 교차 설계 검토 문서(2027-01-02) + 최종 승인안
- **캐릭터(v2.0):** 네모 블록 모델을 **고해상도 카툰 빌보드(2.5D×3D)**로 전면 교체 — `assets/sprites/` 7종(`hero_back_idle/walk/aim`, `bot_front_idle/fire`, `bot_back_idle`, `fps_ar`). `images --edit`로 `preview_opt1_smooth_cel3d.png`·`concept_02_junyoung_helmet_glasses.png` 화풍을 참조해 생성 → 순백 배경 flood-fill 누끼(내부 구멍 자동 판별·가장자리 디프린지) → 포즈별 발바닥 정렬 정규화(주인공 896×720·2.12m, 봇 480×640·2.0m) → `.webp`(총 390KB). 컷씬은 v1.0 카툰 시안 누끼 `assets/intro_boy.webp`·`assets/intro_hero.webp` 유지 (실사진 아님·AI 생성 카툰 일러스트)
- **BGM:** Suno `Neon Zone Drop` (v6.1 Instrumental, 2:10) — https://suno.com/song/cd5e3082-3649-457d-b5b9-9b09dbd93836

## 실행

`index.html`을 정적 호스팅(GitHub Pages)에 올리면 끝. `importmap`으로 `three@0.170.0` (jsDelivr)을 고정 로드합니다.
로컬 확인은 아무 정적 서버(`python3 -m http.server`)에서 `/cyber_arena/` 경로로 엽니다.

- 첫 화면 `▶ 탭해서 시작` → **7초 인트로 컷씬**(1초 후부터 `건너뛰기 ▶`·Esc·Enter 스킵) → TPS 전투 시작
- URL 옵션: `?touch=1` 터치 UI 강제 · `?touch=0` 터치 UI 끄기 · `?autostart=1` 타이틀 건너뛰고 컷씬부터

## 조작

| | PC | 폰(가로) |
|---|---|---|
| 이동 | `W A S D` | 왼쪽 40% 터치 → 그 자리에 **동적 조이스틱**(반경 60px) |
| 시점 | 마우스(캔버스 클릭 → 포인터 락) / 화살표 키 | 오른쪽 드래그 |
| 사격 | 좌클릭(꾹 = 연사) | **발사** 버튼(누른 채 드래그하면 시점 회전 동시) |
| 시점 전환 | `V` | **조준** / **시점** 버튼 (TPS ↔ FPS 바이저) |
| 점프·앉기 | `Space` · `C` | **점프** · **앉기** |
| 재장전 | `R` | **재장전** |
| 무기 교체 | `1` `2` · `E`(근처 무기와 교체) · 휠 | 슬롯 2칸 탭 · **교체** |
| 회복·수류탄 | `H`(최적 회복템 자동 선택) · `G` | **회복** · **수류탄** |
| 소리 | `M` · 우상단 🔊 | 우상단 🔊 |

## 게임 규칙 (v1.0)

- **맵:** 200×200m 네온 도심(1층 평면). 건물 23개·컨테이너 45개·방벽 12개(모두 충돌 AABB 정확 일치)·헬기장(H 발판 0.35m)·편의점 외관·가로등 144개·옥상 광고판 4장·먼 스카이라인. 건물 내부 진입 없음.
- **자기장(블루존):** 육각 시안 벽, 5페이즈 · 반경 `100 → 72 → 48 → 28 → 14 → 6m` · 종료 `2:00 / 3:35 / 4:55 / 6:00 / 7:00` · 밖에서 초당 피해 `1 / 2 / 4 / 7 / 12` (실드·헬멧 무시) · 7:00 최종 자기장 · **8:00 하드 캡**(남은 봇 실드 제거 + 돌진).
- **참가자:** 플레이어(준영, 시작 AR 30/60 + 붕대 1 + 수류탄 1 + 헬멧 Lv.1) + **로봇 생존자 12명**(부품별 InstancedMesh 6종, 1m 격자 A* + 공용 flow field, 4Hz 판단·8Hz 시야, 화면 밖 추상 결투 + 연출 감독으로 생존자 곡선 13→11→8→5→3).
- **무기 4종 (`js/data.js` 단일 소스):** AR(14뎀·8/s·30발·50m 감쇠)·SMG(10·12/s·35발·25m)·샷건(9×8·1.2/s·5발·12m)·스나이퍼(80·0.8/s·5발·보급 전용·스코프 FOV 14°). 감쇠 거리 밖은 60% 피해.
- **방어구:** 헬멧(피해 경감 5/10/15% · HUD Lv 표시, Lv.3은 바이저 색 금색) · 조끼(실드 30/55/80, 먼저 소모) · 백팩(회복 한도 ×1.0/1.5/2.0).
- **회복 3종:** 붕대(+20, 최대 75)·구급상자(100%)·에너지 드링크(15초 초당 +2, 이속 +10%).
- **투척:** 충격 수류탄(반경 6m·30뎀·넉백·2.5초 퓨즈). 가방에 최대 2개.
- **보급 상자:** `0:45`(빠른 테스트 겸 첫 투하) · `2:00` · `4:00` — 낙하산 20초 강하 → **빨간 연기** + 스나이퍼·Lv.3 헬멧/조끼·Lv.2 백팩·구급상자·드링크·저격 셀 20·에너지 셀 60·수류탄. 미니맵에 분홍 다이아 마커.
- **자동 루팅(1.5m):** 탄약·회복·수류탄 자동, 방어구는 상위 등급만(동급 조끼는 실드 보충), 무기는 빈 칸 자동, 두 칸이 차면 `교체` 버튼으로 현재 무기와 스왑(버린 무기 3초 재획득 금지).
- **조준 보조:** 적 주변 4° 안 감도 ×0.55(50m·시야 확보) · 약한 자석(6° 안, 초당 최대 25°, 사격+이동/룩 입력 중) · 탄 보정(AR·SMG 2°, 스나이퍼 0.8°, 벽 너머 금지) · 봇 히트박스 ×1.2. **카메라 스냅 없음.**
- **무혈 연출:** 피격 = 시안 파티클·실드 팅, 아웃 = 홀로그램 파편(로봇), 플레이어 아웃 = "긴급 탈출 OUT", 승리 = `VICTORY! 최후의 1인!`.
- **기록:** `localStorage['cyberArena.v1']` = `{ best(최다 킬), wins, kills, played, muted }` → 오락실 최고점 보드(`scoreKey: cyberArena.v1`)와 연동.
- **사운드:** Web Audio 절차 합성(총성 4종·히트·실드·킬·루팅·수류탄·자기장·승/패·재장전 등) + Suno BGM(loop, 음소거·`visibilitychange` 연동).

## 파일 구조

```
cyber_arena/
  index.html          # importmap(three@0.170.0) · HUD·컷씬·타이틀·결과 DOM
  style.css           # 네온 HUD · 바이저 프레임 · 스코프 · 모바일 버튼(844×390 대응)
  assets/
    bgm.mp3           # Suno 'Neon Zone Drop' 2:10 · 160kbps (2,600,363 B)
    intro_boy.webp    # 컷씬: 헬멧 전 안경 소년 (누끼 카툰)
    intro_hero.webp   # 컷씬: 헬멧·투명 시안 바이저 소년 (누끼 카툰)
    sprites/          # v2.0 고해상도 카툰 빌보드 7종(webp)
      hero_back_idle.webp · hero_back_walk.webp · hero_back_aim.webp   # 896×720 · 2.12m
      bot_front_idle.webp · bot_front_fire.webp · bot_back_idle.webp   # 480×640 · 2.0m
      fps_ar.webp                                                        # FPS 총기 뷰모델 1057×598
  js/
    main.js           # 부트스트랩 · 상태 전환(title→cutscene→play→result) · window.__ca 디버그 API
    loop.js           # 고정 60Hz 스텝 + rAF 렌더
    renderer.js       # WebGLRenderer(antialias false, DPR≤1.25) · 적응형 해상도 0.6~1.0
    world.js          # 200×200m 맵 · 캔버스 절차 텍스처 · InstancedMesh · AABB 충돌/광선/LOS
    nav.js            # 200×200 1m 격자(40k) A* + 공용 flow field
    zone.js           # 5페이즈 자기장 · 육각 시안 벽 · 안전지대 원
    player.js         # 플레이어 상태·이동·충돌·체력·회복·재장전·v2.0 카툰 빌보드(상태별 idle/walk/aim·바운스·반동·피격 틴트)
    camera.js         # TPS(1.4/0.6/3.2m·FOV50) ↔ FPS(눈 1.35m·FOV40·스코프14)
    input.js          # Pointer Events 멀티터치(조이스틱/룩/사격+드래그) · 키보드 · 마우스
    weapons.js        # 발사·산탄·탄 보정·트레이서·파티클·수류탄 · v2.0 FPS 카툰 총기 DOM 오버레이(#fpsView 반동/흔들림/재장전 틸트)
    items.js          # 아이템 풀(InstancedMesh) · 자동 루팅 · 교체 · 보급 상자/연기
    bots.js           # 로봇 12명 FSM · v2.0 카툰 Sprite 12개(텍스처 3종 공유·정면/뒷모습 자동 전환·사격 포즈) + 그림자 InstancedMesh · 연출 감독 · 조준 보조
    ui.js             # HUD · 원형 미니맵 · 킬 피드 · 토스트 · 컷씬 · 결과
    audio.js          # Web Audio 절차 합성 효과음 + BGM
    data.js           # ★ 모든 밸런스 수치 단일 소스
  README.md
```

## 검증 (2027-01-03 · v2.0 · Playwright headless Chromium + SwiftShader)

- **기능 85/85 PASS** (데스크톱 1280×800): v1.0의 모든 항목 그대로 통과(컷씬·이동·충돌·자동사격·재장전·봇 피격/처치·자동 루팅·교체·회복·수류탄·자기장 5페이즈·보급·스나이퍼·V 시점 토글·음소거·봇 60초 이동·승/패 결과·기록·5회 재시작) + 콘솔/pageerror/4xx **0**.
- **모바일 23/23 PASS** (844×390 · 터치 · DPR2): 터치 UI·조이스틱·발사/드래그·버튼 6종·하단 바 겹침 0·가로 넘침 0, 오류 0.
- **오락실 연동 13/13 PASS**: 8호 카드·오늘의 게임·썸네일 960×540(v2.0으로 숫자 갱신) 로드, 카드 클릭 → `/cyber_arena/?v=20`, 기록 보드 반영, 서비스 워커 `junyoung-arcade-v8` + 썸네일 precache, 모바일 포털 오류 0.
- **v2.0 스프라이트 17/17 PASS** (`v20_sprite_results.json`): 스프라이트 7종 HTTP 200·텍스처 3+3종 로드, 봇 12명이 텍스처 3종 객체를 공유(메모리 절약), 정지→`hero_back_idle` / 이동→`hero_back_walk`+바운스 / 사격→`hero_back_aim`+반동+총구 화염, 피격 시안 틴트·재시작 시 흰색 원복, 봇 카메라 향함→`bot_front_idle`·사격→`bot_front_fire`·등짐→`bot_back_idle`·피격 틴트, FPS 진입 시 `#fpsView` 표시·반동 transform·총구 화염 `.on`, 스나이퍼 스코프/TPS/결과 화면에서 숨김, 콘솔 0.
- **렌더 예산(헤드리스 측정):** draw calls 37(타이틀)~43(전투) — v1.0 94(타이틀)·83(모바일 전투)에서 크게 감소 · 삼각형 약 7,100 (예산 130/180k) · 적응형 해상도 0.6~0.7(SwiftShader CPU 렌더 기준, 실기기 GPU와 무관) · 스프라이트 추가 용량 390KB.
- **교차 코드 리뷰:** Gemini 3.6 Flash(`reviews/2027-01-03_v20_gemini-3.6-flash-code-review.md`) → `Player.reset()`에서 피격 틴트 색·회전이 원복되지 않던 문제 수정, 텍스처 비동기 로드 중 포즈 전환 시 순간 사라짐 방지(로드된 포즈로 대체). 보조로 Gemini 3.5 Flash 점검도 실행. "재시작 시 DOM 총기 상태 불일치"는 `UI.setState()`가 `#fpsView`를 직접 숨기고 `weapons.update()`가 매 프레임 상태를 재계산하므로 실제 재현되지 않음을 확인.
- **스크린샷(직접 검수):** `downloads/cyber_arena/screenshots/v20_*.png` — `v20_tps_gameplay`·`v20_tps_shoot`·`v20_fps_visor`·`v20_supply_loot`·`v20_mobile_844x390` + `v20_title`·`v20_tps_walk`·`v20_bot_back_front`·`v20_fps_reload`·`v20_mobile_fps` (v1.0 스크린샷 12장도 보존).

## 알려진 한계 (실기기 미검증)

- 실기기 Android Chrome**에서 8분 연속 프레임·발열·배터리·실제 터치 감도는 검증하지 못했습니다**(헤드리스 SwiftShader CPU 렌더 기준 측정만). `CFG.TPS/FPS`·`data.js` 수치로 조정 가능.
- BGM·효과음의 실제 음량과 배합(음량 밸런스)은 귀로 확인하지 못했습니다. 음소거·일시정지·탭 숨김 연동만 검증.
- Suno 공식 MP3 대신 같은 곡의 무손실 WAV 원본을 160kbps MP3로 변환해 넣었습니다(용량 예산). 곡 링크·크레딧은 `downloads/cyber_arena/BGM_NOTES.md` 참고.
- 캐릭터는 카툰 시안 기반 2.5D 빌보드 스프라이트라 정면·뒤·사격 등 3포즈(봇은 정면 idle/fire·뒷모습)만 있으며, 카메라 각도에 맞춰 빌보드가 항상 화면을 향합니다. 실제 사진·영상·전체 실명은 저장소에 넣지 않았습니다.
- 실기기 Android Chrome에서의 60fps·발열·터치감, FPS 총기 오버레이의 실기기 크기·위치 체감은 검증하지 못했습니다(헤드리스 1280×800·844×390 렌더 기준).
