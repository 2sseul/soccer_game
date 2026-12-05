#!/usr/bin/env bash
# transfermarkt-datasets (CC0) 원본 CSV 다운로드 → data-raw/
set -euo pipefail
BASE=https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data
mkdir -p data-raw
for t in games game_lineups appearances clubs players player_valuations competitions; do
  echo "downloading $t"
  curl -fL --progress-bar -o "data-raw/$t.csv.gz" "$BASE/$t.csv.gz"
done

# 성인 A대표 경력(서버4): 영어 위키백과 국가대표 분류 → 위키데이터 Transfermarkt ID (몇 분 걸림, 중간 결과는 data-raw/wiki_cache)
python3 scripts/fetch_internationals.py data-raw
python3 scripts/fetch_intl_stats.py data-raw
