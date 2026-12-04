# 단어 사전 마이그레이션 (Migration + Backfill + UI)

## 1. 배경·결정
- 격언 고정, 추가 없음. 매 요청 외부 API(ZenQuotes/번역/사전) 호출은 낭비.
- 단어 뜻·발음을 런타임 외부 호출이 아닌 DB 마이그레이션 + 1회 백필로 고정.
- `MinoTransCache(md5→번역)` 패턴을 단어 레벨로 확장.

## 2. DDL (alembic 신규 리비전 1건)
- `MinoWord` 1테이블만 추가. 매핑 테이블 없음 (조회 키=단어 자체).
  - `word VARCHAR(64) PK` (소문자 정규화)
  - `level SMALLINT NOT NULL DEFAULT 0` (`0=제외, 1=기본, 2=심화`)
  - `phonetic VARCHAR(128)`, `audio_url TEXT` (파일이 아닌 URL만)
  - `def_en TEXT`, `meaning_ko TEXT`
  - `reg_date TIMESTAMP DEFAULT now()`
- 추후 `MinoTransCache` 전량 백필 후 외부 fallback 제거, 격언 본문도 `ORDER BY random() LIMIT 1` DB 조회로 전환.

## 3. 백필 (1회성, 런타임 아님)
- `MinoQuotes.q`에서 `[A-Za-z]+` 추출 → 소문자 distinct (수천 개 규모).
- 단어당 1회만 `dictionaryapi.dev` + MyMemory 호출 → insert. `sleep` + 실패분 재시도.
- 런타임 404 시 외부 호출 금지 (원칙 유지).

## 4. 런타임 API (DB만)
- `GET /chat/word?w=` → `SELECT`만 반환. miss면 404/빈값.

## 5. UI (현행 유지, 하단 미니팝업)
- 영문 명언 속 내용어만 `span.w`로 감싸기. 번역·저자는 제외.
- 클릭 1회 → 전역 팝업 1개(`#like-notification` 패턴 재사용)에 `단어 /발음/ [🔊] / 한글뜻 / 영문정의 1줄`.
- `li` 바깥 전역 팝업이라 카드 소멸과 무관. `chat.html` 수정 없음(JS 동적 생성).
- `selectstart/dblclick` 차단은 `message-container`에 한해 해제. 버튼·배경 더블클릭 새로고침 유지.
- 발음은 `audio_url` 우선, 없으면 `speechSynthesis` 폴백.
- 수정 파일: `static/js/chat.js` +30줄, `static/css/chat.css` +20줄, `app.py` +10줄.

## 6. 수준 선별 (길이 기준 폐기)
- 반례: `aid, blunt` — 짧아도 모름. 길이로 자르지 않음.
- `level 0=제외`: 닫힌 부류 150개만 (`the, a, is, to, of, and…`). 밑줄·클릭 없음.
- `level 1=기본 / 2=심화`: 나머지 내용어는 길이 무관 전부 클릭 가능.
  - `1` (예: `make, time, life…`): 클릭 가능 + 옅은 밑줄
  - `2` (예: `aid, blunt, resilience…`): 클릭 가능 + 진한 점선
- v1은 불용어표 1개로 판정, 빈도 파일 없음. v2에서 NGSL 2800 CSV 1개로 1/2 경계 정교화. 개인별 난이도는 v3.

## 7. 순서
1. DDL → 2. 백필 → 3. `/chat/word` → 4. UI → 5. 격언·번역 외부 의존 제거.

## 8. 제외·위험
- 제외: CEFR·수능어휘 연동, 개인 단어장, 사이드 패널, 말풍선 위치계산.
- 위험: 사전 없는 고유명사·신조어는 발음·뜻이 비어 저장됨. MyMemory 할당량 초과 시 백필 지연. TTS 음질은 브라우저 상이. 카드당 클릭 대상 10개 내외.
