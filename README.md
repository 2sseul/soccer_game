# SS리그

리그를 고르면 팀·시즌이 랜덤으로 나오고, 그 팀에서 선수 한 명을 골라 베스트 11을 채우는 게임.
32팀을 만들면 월드컵(8개 조 조별리그 → 16강 토너먼트, 승부차기 포함)을 진행한다.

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
- 선수는 **그 시즌에 실제로 뛴 포지션** 자리에만 넣을 수 있다 (1경기만 뛰어도 인정).
  - 윙백(LWB/RWB)은 원본 데이터에 없어서 LB·LM / RB·RM 을 인정.
- 같은 선수는 시즌이 달라도 한 팀에 중복 불가. 다시 돌리기 불가.
- 32팀을 만들면 월드컵(8개 조 조별리그 → 16강 토너먼트). 끝나면 기록을 저장하고 팀 1부터 다시.

서버 1 · 랜덤 올스타
- 라운드마다(11번) 리그 랜덤(5개 리그 같은 확률) → 그 리그의 팀 랜덤 → 그 팀의 시즌 랜덤.
- 남은 자리에 넣을 수 있는 선수가 있는 팀·시즌만 뽑힌다. 팀 이름은 "팀 N".

서버 2 · 원클럽 레전드 (`src/game/club.js`)
- 팀은 처음 한 번만 랜덤(리그 같은 확률 → 팀), 이후 라운드마다 그 팀의 시즌만 랜덤.
- 11명 전원이 그 팀에서 뛰었던 선수. 팀 이름은 그 클럽 이름.
- 이번 32팀 사이클에서 이미 만든 클럽은 다시 나오지 않는다.
- 막힘 방지: 11명을 다 채울 수 있는 클럽만 뽑히고, 넣으면 남은 자리를 다 채울 수 없게 되는 배치는 막는다 (이분 매칭으로 검사).

## 데이터

- 출처: [transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets) (CC0)
- 범위: 2013/14 ~ 2025/26, 5대 리그 (잉글랜드·스페인·독일·이탈리아·프랑스). 리그 목록은 `scripts/build_data.py` 의 `ENABLED`
- 갱신:
  ```bash
  npm run data:download   # data-raw/ 에 원본 CSV 다운로드 (~180MB)
  npm run data            # public/data/ 재생성
  ```
- **OVR**: 그 시즌 시장가치를, 같은 시즌 상위 1% 가치(v99)와 비교한 로그 비율로 계산.
  파라미터는 `scripts/build_data.py` 의 `OVR_*` 상수.
- **경기 시뮬레이션** (`src/game/sim.js`): 포지션별 가중치로 공격/중원/수비 능력치를 구하고,
  상대 수비·중원과 비교한 기대득점으로 포아송 분포 스코어를 뽑는다. 토너먼트는 연장(30분) → 승부차기.

## 구조

```
scripts/build_data.py   원본 CSV → 리그별 JSON
public/data/            게임 데이터 (leagues.json, leagues/<ID>.json)
src/game/               규칙 로직 (positions, draft, sim, worldcup, store)
src/screens/            홈 / 드래프트 / 월드컵 / 역대 기록
src/components/         피치, 릴, 경기 상세 등
```
