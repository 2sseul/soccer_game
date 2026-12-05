# SS리그

리그를 고르면 팀·시즌이 랜덤으로 나오고, 그 팀에서 선수 한 명을 골라 베스트 11을 채우는 게임.
처음에 대회 규모(4·8·16·32팀)를 고르고, 팀을 다 만들면 월드컵(조별리그 → 토너먼트, 승부차기 포함)을 진행한다. 끝나면 득점왕·도움왕·MOM 등 개인 기록을 보여준다.

## 실행

```bash
npm install
npm run dev        # http://localhost:5173 (같은 와이파이의 휴대폰에서도 접속 가능)
npm run build      # dist/ 에 정적 파일 생성 → 아무 정적 호스팅에 올리면 됨
```

진행 상황은 브라우저 localStorage 에 저장된다 (서버 없음). 브라우저를 꺼도 유지되지만, 기기·브라우저마다 따로다.

### 홈 화면 앱 (PWA)
- `public/manifest.webmanifest`, `public/icons/` (아이콘 재생성: `python3 scripts/make_icons.py`), `public/sw.js`
- 서비스 워커는 빌드(배포) 버전에서만 등록된다. 페이지는 네트워크 우선, JS·데이터는 캐시 후 갱신.
- 저장 공간 영구 보관 요청(`navigator.storage.persist`)과 설치 안내는 `src/pwa.js`, `src/components/InstallGuide.jsx`.
- 아이폰은 Safari 와 홈 화면 앱의 저장이 분리되어 있으니, 홈 화면에 추가한 뒤 그 아이콘으로만 플레이할 것.

## 배포

`main` 브랜치에 push 하면 GitHub Actions(`.github/workflows/deploy.yml`)가 빌드해서 GitHub Pages 에 올린다.
→ https://2sseul.github.io/soccer_game/

## 게임 규칙

처음 들어가면 서버를 고른다. 서버마다 팀·월드컵·역대 기록이 따로 저장된다.

공통
- 팀을 만들 때 포메이션을 고른다 (8종). 팀 이름은 따로 정하지 않는다.
- 선수는 **그 시즌의 주 포지션** 자리에만 넣을 수 있다 (그 시즌 가장 많이 뛴 포지션은 항상, 나머지는 출전의 20% 이상 뛴 포지션만, 최대 3개).
  - 윙백(LWB/RWB)은 원본 데이터에 없어서 LB·LM / RB·RM 을 인정.
- 같은 선수는 시즌이 달라도 한 팀에 중복 불가. 다시 돌리기 불가.
- 대회 규모: 4팀(바로 4강) · 8팀(조 2개 → 4강) · 16팀(조 4개 → 8강) · 32팀(조 8개 → 16강). 끝나면 기록을 저장하고 팀 1부터 다시.

서버 1 · 랜덤 올스타
- 라운드마다(11번) 리그 랜덤(5개 리그 같은 확률) → 그 리그의 팀 랜덤 → 그 팀의 시즌 랜덤.
- 남은 자리에 넣을 수 있는 선수가 있는 팀·시즌만 뽑힌다. 팀 이름은 "팀 N".

서버 2 · 원클럽 레전드 (`src/game/club.js`)
- 팀은 처음 한 번만 랜덤(리그 같은 확률 → 팀), 이후 라운드마다 그 팀의 시즌만 랜덤.
- 11명 전원이 그 팀에서 뛰었던 선수. 팀 이름은 그 클럽 이름.
- 팀을 먼저 뽑고, 그 클럽 선수로 채울 수 있는 포메이션 중에서 고른다.
- 이번 대회 사이클에서 이미 만든 클럽은 다시 나오지 않는다.

### 서버 3 · 올타임 슬롯
- 팀은 한 번만 랜덤 → 포메이션 선택. 시즌은 없다.
- 빈 자리마다 그 클럽 역대 선수가 1명씩 랜덤으로 나온다(OVR은 그 클럽 최고 시즌 기준).
- 한 명을 고정하면 나머지 빈 자리만 다시 랜덤. 11명을 고정하면 완성.
- 막힘 방지: 11명을 다 채울 수 있는 클럽만 뽑히고, 넣으면 남은 자리를 다 채울 수 없게 되는 배치는 막는다 (이분 매칭으로 검사).

### 서버 4 · 국가대표
- 서버 3과 같은 규칙인데 팀 대신 나라를 한 번 랜덤으로 뽑는다. 이미 만든 나라는 다시 안 나온다.
- 선수 풀: 데이터의 31개 리그 전체(2013~)에서 뛴 선수를 국적(`country_of_citizenship`, 하나만)으로 묶음. 실제 A매치 명단은 데이터에 거의 없어서 쓰지 않는다.
- 성인 A대표 경력이 있는 선수만: 영어 위키백과 "<나라> men's international footballers" 분류(연령별 대표는 별도 분류라 제외)를 위키데이터의 Transfermarkt ID로 연결 (`scripts/fetch_internationals.py` → `data-raw/wiki_internationals.csv`, `npm run data:download` 가 받음) + 2024~26 성인 대표 대회 출전 명단. 나라는 실제로 뛴 대표팀 기준(두 곳 이상이면 국적과 같은 쪽).
- Transfermarkt 의 A매치 수는 연령별 대표 경기가 섞여 있어서 쓰지 않는다.
- 포메이션: 그 포메이션의 어떤 포지션이든 그 나라에 해당 포지션 선수가 2명 이하면 고를 수 없다 (`nations.json` 의 `minPerPos`). 고를 수 있는 포메이션이 하나도 없는 나라는 안 나온다 (71개국).
- OVR = 클럽 경력 최고 시즌, 포지션 = 클럽 경력 전체의 주 포지션, 기록 = 클럽 통산.
- 데이터: `public/data/nations.json` (나라 이름·국기는 `scripts/nations_ko.py`).

## 월드컵 경기
- "경기 시작(문자중계)": 결과를 미리 계산해 `wc.live` 에 저장하고 분 단위 중계로 공개 (`src/game/commentary.js`, `src/components/LiveMatch.jsx`). 중간에 닫거나 앱을 꺼도 같은 결과로 이어 본다.
- 토너먼트에서 연장까지 비기면 양 팀 승부차기 키커 5명을 순서대로 직접 고른다 (서든데스는 나머지 선수가 추천 순서로). "모두 진행/끝까지"는 기존처럼 자동.

## 데이터

- 출처: [transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets) (CC0)
- 범위: 2013/14 ~ 2025/26, 9개 리그 (잉글랜드·스페인·독일·이탈리아·프랑스·네덜란드·포르투갈·벨기에·튀르키예) 중 챔피언스리그 본선(2012/13~)에 나갔던 클럽만. 리그 목록은 `scripts/build_data.py` 의 `ENABLED`
- 갱신:
  ```bash
  npm run data:download   # data-raw/ 에 원본 CSV 다운로드 (~180MB)
  npm run data            # public/data/ 재생성
  ```
- **OVR**: 그 시즌 시장가치를, 같은 시즌 상위 1% 가치(v99)와 비교한 로그 비율로 계산.
  파라미터는 `scripts/build_data.py` 의 `OVR_*` 상수.
- **경기 시뮬레이션** (`src/game/sim.js`): 공격·수비를 중앙/측면 두 갈래로 나눠, 갈래마다 (내 공격 인원 ÷ 상대 수비 인원) × (공격수 평균 OVR − 상대 수비수 평균 OVR) 로 기대득점을 구하고 중원(평균 OVR + 인원)으로 보정 → 포아송으로 골 수. 포메이션 상성(예: 3백은 측면이 약함)과 선수 배치가 결과에 반영되고, 경기마다 선수 컨디션(OVR ±2.5)이 달라진다.
  토너먼트는 연장(30분) → 승부차기.

## 구조

```
scripts/build_data.py   원본 CSV → 리그별 JSON
public/data/            게임 데이터 (leagues.json, leagues/<ID>.json)
src/game/               규칙 로직 (positions, draft, sim, worldcup, store)
src/screens/            홈 / 드래프트 / 월드컵 / 역대 기록
src/components/         피치, 릴, 경기 상세 등
```
