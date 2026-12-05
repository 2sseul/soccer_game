#!/usr/bin/env bash
# transfermarkt-datasets (CC0) 원본 CSV 다운로드 → data-raw/
set -euo pipefail
BASE=https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data
mkdir -p data-raw
for t in games game_lineups appearances clubs players player_valuations competitions; do
  echo "downloading $t"
  curl -fL --progress-bar -o "data-raw/$t.csv.gz" "$BASE/$t.csv.gz"
done

# 국가대표 경력(서버4): 위키데이터(CC0)에서 성인 남자 국가대표팀 소속 기록이 있는 선수의 Transfermarkt ID
# (Transfermarkt 데이터의 A매치 수는 2024년 이후 현역 선수만 있어서 은퇴 선수용으로 보충)
echo "downloading wikidata national team members"
Q='SELECT ?tm ?teamLabel WHERE { ?team wdt:P31 wd:Q135408445. ?p wdt:P54 ?team; wdt:P2446 ?tm. SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }'
curl -fsS -m 290 -G 'https://query.wikidata.org/sparql' --data-urlencode "query=$Q" \
  -H 'Accept: text/csv' -A 'ssleague-data-build/0.1' -o data-raw/wikidata_national_team.csv
