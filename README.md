# SS리그

리그·팀·시즌이 랜덤으로 나오면 그 팀에서 선수 한 명씩 골라 베스트 11을 만드는 축구 드래프트 게임.
처음에 대회 규모(4·8·16·32팀)를 고르고, 팀을 다 만들면 월드컵(조별리그 → 토너먼트)을 치른다. 경기는 문자중계와 2D 경기장으로 보고, 끝나면 득점왕·도움왕·MOM 같은 개인 기록이 나온다.

→ https://2sseul.github.io/soccer_game/

| 서버 선택 | 드래프트 (서버 1) | 국가대표 (서버 4) | 완성한 팀 |
|:-:|:-:|:-:|:-:|
| <img src="docs/screenshots/servers.png" width="200"> | <img src="docs/screenshots/draft.png" width="200"> | <img src="docs/screenshots/national.png" width="200"> | <img src="docs/screenshots/team.png" width="200"> |
| **문자중계** | **프리킥 키커 선택** | **우승 · 개인 기록** | |
| <img src="docs/screenshots/live.png" width="200"> | <img src="docs/screenshots/setpiece.png" width="200"> | <img src="docs/screenshots/champion.png" width="200"> | |

## 실행

```bash
npm install
npm run dev        # http://localhost:5173 (같은 와이파이의 휴대폰에서도 접속 가능)
npm run build      # dist/ 에 정적 파일 생성 → 아무 정적 호스팅에 올리면 됨
```

진행 상황은 브라우저 localStorage 에 저장된다 (서버 없음). 브라우저를 꺼도 남지만 기기·브라우저마다 따로다.

## 배포

`main` 브랜치에 push 하면 GitHub Actions(`.github/workflows/deploy.yml`)가 빌드해서 GitHub Pages 에 올린다.
새 버전이 올라가면 앱 안에 업데이트 알림이 뜬다 (`src/components/UpdateToast.jsx`).

### 홈 화면 앱 (PWA)
- `public/manifest.webmanifest`, `public/icons/` (아이콘 재생성: `python3 scripts/make_icons.py`), `public/sw.js`
- 서비스 워커는 빌드(배포) 버전에서만 등록된다. 페이지는 네트워크 우선, JS·데이터는 캐시 후 갱신.
- 저장 공간 영구 보관 요청(`navigator.storage.persist`)과 설치 안내는 `src/pwa.js`, `src/components/InstallGuide.jsx`.
- 아이폰은 Safari 와 홈 화면 앱의 저장이 분리되어 있으니, 홈 화면에 추가한 뒤 그 아이콘으로만 플레이할 것.

## 게임 규칙

처음 들어가면 서버를 고른다. 서버마다 팀·월드컵·역대 기록이 따로 저장된다.

### 공통
- 팀을 만들 때 포메이션을 고른다 (8종). 팀 이름은 따로 정하지 않는다.
- 선수는 **그 시즌의 주 포지션** 자리에만 넣을 수 있다 (그 시즌 가장 많이 뛴 포지션은 항상, 나머지는 출전의 20% 이상 뛴 포지션만, 최대 3개).
  - 윙백(LWB/RWB)은 원본 데이터에 없어서 LB·LM / RB·RM 을 인정.
- 같은 선수는 시즌이 달라도 한 팀에 중복 불가. 다시 돌리기 불가.
- 대회 규모: 4팀(바로 4강) · 8팀(조 2개 → 4강) · 16팀(조 4개 → 8강) · 32팀(조 8개 → 16강). 끝나면 기록을 저장하고 팀 1부터 다시.

### 서버 1 · 랜덤 올스타
- 라운드마다(11번) 리그 랜덤(프리미어리그·라리가·세리에 A·분데스리가·그 외 유럽 명문이 같은 확률) → 그 리그의 팀 랜덤 → 그 팀의 시즌 랜덤.
- 남은 자리에 넣을 수 있는 선수가 있는 팀·시즌만 뽑힌다. 팀 이름은 "팀 N".

### 서버 2 · 원클럽 레전드 (`src/game/club.js`)
- 팀은 처음 한 번만 랜덤(리그 같은 확률 → 팀), 이후 라운드마다 그 팀의 시즌만 랜덤.
- 11명 전원이 그 팀에서 뛰었던 선수. 팀 이름은 그 클럽 이름.
- 팀을 먼저 뽑고, 그 클럽 선수로 채울 수 있는 포메이션 중에서 고른다.
- 이번 대회 사이클에서 이미 만든 클럽은 다시 나오지 않는다.

### 서버 3 · 올타임 슬롯
- 팀은 한 번만 랜덤 → 포메이션 선택. 시즌은 없다.
- 빈 자리마다 그 클럽 역대 선수가 1명씩 랜덤으로 나온다 (OVR은 그 클럽 최고 시즌 기준).
- 한 명을 고정하면 나머지 빈 자리만 다시 랜덤. 11명을 고정하면 완성.
- 챔피언스리그(옛 유러피언컵 포함) 우승 경험이 있는 22개 클럽은 3배 더 자주 나온다 (`CHAMPIONS`, `src/game/club.js`).
- 막힘 방지: 11명을 다 채울 수 있는 클럽만 뽑히고, 넣으면 남은 자리를 다 채울 수 없게 되는 배치는 막는다 (이분 매칭으로 검사).

### 서버 4 · 국가대표
- 서버 3과 같은 규칙인데 팀 대신 나라를 한 번 랜덤으로 뽑는다. 이미 만든 나라는 다시 안 나온다.
- 선수 풀: 2000년 이후에 뛴, 성인 A매치 경력이 있는 전 세계 선수 (리그 상관없음).
  - 영어 위키백과 "<나라> men's international footballers" 분류(`scripts/fetch_internationals.py`)의 선수를 정보 상자의 클럽 경력·A매치 기록과 합침 (`scripts/fetch_world_players.py` → `data-raw/wiki_world.json`). A매치 10경기 이상(`MIN_CAPS`)만 나오고, 횟수를 모르는 선수는 뺌.
  - 나라는 실제로 뛴 대표팀 기준. FIFA 회원국과 일부 비회원 지역.
- 역대 월드컵 본선(1930~2026)에 한 번이라도 나갔고 FIFA 랭킹 100위 안(2026년 11월 기준)인 나라만 나온다 (76개국, `WORLD_CUP`·`OUT_OF_TOP100` in `scripts/nations_ko.py`). 포메이션 하나 이상 11명을 채울 수 있어야 함.
- 후보 카드: 소속팀(리그 데이터가 있으면 최고 시즌 클럽, 없으면 지금 팀 또는 가장 많이 뛴 팀)과 그 리그의 나라, A매치 출전·골. A매치 도움은 공개 데이터가 없어서 표시 안 함.
- 리그 데이터가 없는 선수의 OVR 은 A매치·골·뛴 클럽 수준으로 추정, 포지션은 위키백과 표기 기준.
- 후보는 모든 선수가 같은 확률로 나옴.
- 월드컵 16강 이상에 오른 적이 있는 나라는 같은 대륙의 다른 나라보다 3배 더 자주 나온다 (`WC16`, `src/game/club.js`).
- 대륙별 쿼터: 나라를 뽑을 때 남은 쿼터만큼의 확률로 대륙을 먼저 뽑음 (`CONFED_QUOTA`, `src/game/club.js`).
  - 32팀 = 유럽 13 · 아프리카 5 · 남미 5 · 아시아 4 · 북중미 4 · 오세아니아 1 (2022년 비율 기준)
  - 16팀 = 7·3·2·2·2, 8팀 = 4·1·1·1·1, 4팀 = 유럽 2·아프리카 1·남미 1
- 조 편성: 한 조에 유럽 최대 2팀, 다른 대륙은 1팀 (`drawGroups`, `src/game/worldcup.js`).
- 리그 데이터가 있는 선수: OVR = 클럽 경력 최고 시즌, 포지션 = 클럽 경력 전체의 주 포지션, 기록 = 클럽 통산.
- 데이터: `public/data/nations.json` (나라 이름·국기는 `scripts/nations_ko.py`).

## 월드컵 경기

### 문자중계
- "경기 시작(문자중계)": 결과를 미리 계산해 `wc.live` 에 저장하고 분 단위 중계 + 2D 경기장(선수 얼굴·이름)으로 공개 (`src/game/commentary.js`, `src/components/LiveMatch.jsx`, `src/components/PitchView.jsx`). 중간에 닫거나 앱을 꺼도 같은 결과로 이어 본다.
- "모두 진행 / 끝까지"는 키커 선택 없이 자동(추천 키커)으로 진행.

### 경기 엔진 (`src/game/sim.js`)
- 공격·수비를 중앙/측면 두 갈래로 나눠, 갈래마다 (내 공격 인원 ÷ 상대 수비 인원) × (공격수 평균 OVR − 상대 수비수 평균 OVR) 로 기대득점을 구하고 중원(평균 OVR + 인원)으로 보정 → 포아송으로 골 수.
- 포메이션 상성(예: 3백은 측면이 약함)과 선수 배치가 결과에 반영되고, 경기마다 선수 컨디션(OVR ±2.5)이 달라진다.
- 토너먼트는 연장(30분) → 승부차기.

### 세트피스
- 코너킥: 자동. 추천 키커 OVR 에 따라 코너킥 득점이 조금 달라짐.
- 페널티킥(팀당 90분 0.13회)·직접 프리킥(0.6회)은 "기회"로 만들어 두고, 문자중계에서는 그 순간 시계를 멈추고 찰 선수를 고른다. 성공 확률은 그날 컨디션이 반영된 키커 OVR 기준 (페널티킥 평균 76%, 프리킥 평균 10%).
- 그래서 중계 경기는 단계별로 진행: `startMatch` → `resolveOpp` → (90분 동점 토너먼트면) `addExtraTime` → `finalizeMatch` (`src/game/sim.js`, `startLive`/`resolveLive`/`endLiveSegment` in `src/game/worldcup.js`).
- 승부차기: 연장까지 비기면 양 팀 키커 5명을 순서대로 직접 고른다 (서든데스는 나머지 선수가 추천 순서로).

## 설정

- 효과음(Web Audio 로 합성, 음원 파일 없음 — `src/sfx.js`) · 진동(안드로이드) 켜고 끄기
- 남은 팀 자동 생성 (테스트용, 같은 규칙으로 나머지 팀을 채움)
- 초기화 세 단계
  - **월드컵만 다시 하기**: 진행 중인 월드컵만 지우고 만든 팀은 그대로 → 조 추첨부터 다시
  - **진행 중인 게임만 초기화**: 만든 팀·만드는 중인 팀·진행 중인 월드컵을 지움. 역대 기록은 남음
  - **서버 전체 초기화**: 그 서버의 팀·월드컵·역대 기록 전부 (서버 선택 화면에서도 서버별로 가능)

## 데이터

- 출처: [transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets) (CC0)
- 범위: 2013/14 ~ 2025/26, 프리미어리그 전체 팀, 라리가·세리에 A·분데스리가에서 챔피언스리그 본선에 한 번이라도 나간 팀, 그 외 유럽 명문 21팀. 팀 목록은 `scripts/build_data.py` 의 `ALL_TEAMS`·`UCL_EXTRA`·`PICKED`. (서버 4는 예외: 31개 리그 전체)
- **역대 선수** (서버 1~3): 영어 위키백과 선수 정보 상자에서 2012/13 이전 시즌과 옛날 선수를 가져옴 (`scripts/fetch_club_legends.py` → `data-raw/wiki_legends.json`). 시즌별 명단은 그 팀에서 뛴 연도로 만들고, 기록은 그 팀 통산.
  - 2000년(00/01 시즌) 이후에 뛴 선수만 (`FIRST_SEASON`).
  - 시대에 따른 가중치 없음 (시즌·선수 모두 같은 확률).
  - 그 팀 통산 10경기 이하인 선수는 안 나옴 (`MIN_APPS`, `scripts/build_data.py`).
  - 시장가치가 없는 옛날 선수의 OVR 은 A매치·출전·골·팀 수준으로 추정.
- **OVR** (화면에는 안 보이고 경기 결과에만 반영): 그 시즌 시장가치를, 같은 시즌 상위 1% 가치(v99)와 비교한 로그 비율로 계산. 파라미터는 `scripts/build_data.py` 의 `OVR_*` 상수.
- 갱신:
  ```bash
  npm run data:download   # data-raw/ 에 원본 CSV 다운로드 (~180MB)
  python3 scripts/fetch_club_legends.py data-raw public/data   # 서버 1~3 역대 선수 (몇 시간)
  python3 scripts/fetch_world_players.py data-raw              # 서버 4 전 세계·역대 대표 선수 (몇 시간)
  python3 scripts/fetch_missing_internationals.py data-raw     # 위키백과 분류에서 빠진 대표 선수 보충
  npm run data            # public/data/ 재생성
  ```

## 구조

```
scripts/
  build_data.py              원본 CSV → 리그별·나라별 JSON
  download_raw.sh            원본 CSV 다운로드
  fetch_internationals.py    위키백과/위키데이터 성인 A대표 목록
  fetch_intl_stats.py        A매치 출전·골
  nations_ko.py              나라 한글 이름·국기
  make_icons.py              PWA 아이콘
public/data/                 leagues.json, leagues/<ID>.json, nations.json
src/game/
  positions.js               포지션·포메이션
  draft.js                   서버 1 드래프트
  club.js                    서버 2~4 (클럽·올타임·국가대표, 대륙 쿼터)
  sim.js                     경기 엔진
  commentary.js              문자중계 생성
  worldcup.js                조 추첨·일정·순위·토너먼트
  store.js                   localStorage 저장 (서버별)
  data.js                    데이터 불러오기
src/screens/                 서버 선택 / 홈 / 드래프트 / 월드컵 / 역대 기록
src/components/              피치, 릴, 문자중계, 2D 경기장, 경기 상세 등
src/sfx.js, src/pwa.js       효과음·진동, PWA
docs/screenshots/            README 스크린샷 (390×844 모바일 화면)
```
