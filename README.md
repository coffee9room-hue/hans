# DeskPet Web — 책상 위 AI 펫 (스마트폰 브라우저)

DeskPet 1.54 (ESP32-S3-Touch-LCD-1.54 펌웨어)와 같은 **디자인·콘셉트·핵심 5기능**을 스마트폰 브라우저로 옮긴 **단독 실행** 웹 앱입니다.
설치·외부 라이브러리·CDN 없이 `index.html` 하나로 동작하며, 인터넷은 **Open-Meteo 날씨**와 **Google Gemini API** 호출에만 씁니다.

- **바로 열기 (캐시 우회):** https://coffee9room-hue.github.io/hans/?v=deskpet
- **파일:** `index.html` (단독 실행)
- 기본값: 이름 **몽이** · 도시 **인천** · 테마 **시안** · 모델 **gemini-3.5-flash-lite**

## 핵심 5기능

| # | 기능 | 내용 |
|---|---|---|
| 1 | 말로 수다 & 아무거나 질문 | `gemini-3.5-flash-lite` 호출(`x-goog-api-key` 헤더) · 최근 **8턴** 멀티턴 기억 + `🧹 대화 초기화` · 말투 4종(친근·다정·차분·존댓말) 즉시 프롬프트 반영 · Web Speech 한국어 STT `🎤 음성 듣기` + `🔁 상시 듣기`(TTS 직전 마이크 중단 에코 방지) · TTS 답변 + 답변 말풍선 · API 키가 없으면 인사·시간·날짜·실시간 날씨·표정 놀이 로컬 응답과 설정 안내를 정직하게 표시 |
| 2 | 표정 12종 + 색상 테마 8종 | `idle happy love sad angry sleepy surprised curious dizzy listening thinking speaking` — DeskPet 1.54 `face_engine.cpp` 와 같은 240×240 좌표·도형(캡슐 눈·광택·깜빡임·하트·눈물·김·Zzz·나선+별·음파·점3개·소리 막대). 테마 8종(시안·민트·핑크·코랄·앰버·라벤더·스카이블루·퓨어화이트)은 `palettes.h` RGB565 색 그대로, 원탭 변경 + `localStorage` 영구 저장. 하단에 표정 미리보기 칩 12개 |
| 3 | 터치·쓰다듬기·흔들기 | 얼굴 탭 → `happy` + Web Audio 기분음 / 문지르기 → `love`(하트눈) + 멜로디 / 흔들기(`devicemotion` 가속도·각속도) + `😵 흔들기` 버튼 폴백 → `dizzy` / 탭 칩·좌우 스와이프로 `얼굴 ↔ 시계·날씨 ↔ 타이머` 전환 |
| 4 | 시계·날씨·집중 타이머 | KST 큰 숫자 시계(5×7 픽셀 폰트), 날짜·요일, Open-Meteo 실시간 날씨(기본 인천, 도시 10곳, 15분 자동 갱신, 탭 새로고침), 뽀모도로 **집중 25분 / 휴식 5분** 원형 진행 링 + 시작·일시정지·리셋, 완료 시 알림 멜로디 + `happy` + 말풍선 |
| 5 | 1분 설정 시트 `⚙` | 펫 이름(기본 몽이, 8자) · 말투 4종 · 눈 색상 8종 · 날씨 도시 10곳 · Gemini API 키 + `🔌 연결 테스트`(실제 결과·오류 문구 정직 표시) · TTS/상시 듣기 토글 · 대화 초기화. 바꾸는 즉시 자동 저장 |

## 저장소와 이전 버전 호환

- 새 저장 키: `localStorage['deskpet_web_v1']` — `{ name, tone, theme, city, geminiKey, tts, always, migrated }`
- **이전 버전 API 키 자동 마이그레이션:** 첫 실행 때 `localStorage['lucidRobot_v2_settings']` 안의 `geminiKey` 가 있으면 자동으로 새 저장 키로 가져옵니다(원래 키는 지우지 않음). 토스트로 알려 줍니다. 사용자가 키를 지운 뒤에는 다시 가져오지 않습니다(`migrated`).
- API 키는 이 브라우저(localStorage)에만 있고 `x-goog-api-key` 헤더로 Google Gemini에만 전송됩니다. Open-Meteo 날씨 요청에는 키가 가지 않습니다.
- 대화 기록은 메모리에만 있고 새로고침하면 사라집니다(최근 8턴).

## 검증 (2026-12-29 · Playwright 헤드리스)

- 자동 검사 **70/70** + 보조 **9/9** + 정적 **25/25 PASS** — JS 페이지 오류 0, 콘솔 오류 0(의도적으로 모의 실패시킨 400·네트워크 중단 2건 제외).
- 검증 항목: 로드·표정 칩 12·테마 8·도시 10 / 얼굴 탭→happy→idle / 문지르기→love / 흔들기 버튼→dizzy / 표정 11종 칩 전환 / 테마 전환·새로고침 유지 / 탭·스와이프 화면 전환 / 타이머 시작·일시정지·리셋·단계·완료(알림→happy+말풍선) / 설정 이름·말투·도시·TTS 저장·유지 / 키 없음 로컬 응답 + 실시간 날씨(오늘·내일) / `lucidRobot_v2_settings` 키 자동 마이그레이션(원본 보존·지운 키 재가져오기 없음) / 연결 테스트 성공·400 오류 문구(모의 응답) / 멀티턴 8턴 상한·역할 순서·시스템 프롬프트(이름·말투·시각·날씨, 금지어 0) / 대화 초기화 / 네트워크 실패 정직 표시 / 오프라인 날씨 실패→탭 재시도 / 비 아이콘.
- 스크린샷(실제 렌더링 캡처): `downloads/phone_robot_demo/preview_deskpet_web/deskpet_web_01_face_themes.png` · `deskpet_web_02_expressions.png` · `deskpet_web_03_clock_timer.png`
- **미검증 (실기기 Chrome 필요):** 마이크 권한·한국어 STT 실제 인식 / TTS 음성 재생(기기의 한국어 음성) / 가속도계 흔들기 감지(권한·임계값) / Web Audio 실제 소리 / 실제 Gemini 키로의 라이브 대화(모의 응답으로만 검증).

## 참고

- 모바일 세로 화면 최적화(360×640 ~ 390×844 확인), 가로 화면은 도크 2열로 축소.
- 실패 시 정직하게 표시: 날씨 "날씨를 불러오지 못했어요 · 탭: 다시 시도", AI "네트워크 오류 — 인터넷 연결을 확인해 주세요." 등.
- 이전 v3 페이지 백업: `downloads/phone_robot_demo/index_v3_backup.html` (로컬 보관, 저장소에는 포함하지 않음).
