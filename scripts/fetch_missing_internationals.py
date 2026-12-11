"""
위키백과 "international footballers" 분류에서 빠져 있는 대표 선수 보충 → data-raw/wiki_extra.json (서버 4)

예: 로날드 아라우호처럼 문서에 A매치 기록은 있는데 분류가 안 달린 선수.
리그 데이터 선수 중 Transfermarkt 대표 출전 기록이 있거나 대표 대회 명단에 있는데 wiki_world.json 에 없는 선수의
정보 상자를 받는다. fetch_world_players.py 다음에 실행. 형식은 wiki_world.json 의 players 와 같다.

사용법: python3 scripts/fetch_missing_internationals.py data-raw
"""
import json
import os
import re
import sys

import pandas as pd

sys.path.insert(0, os.path.dirname(__file__))
from nations_ko import ALIASES  # noqa: E402
from wiki_common import SPARQL, call, chunks, fetch_boxes  # noqa: E402

RAW = sys.argv[1]
CF = os.path.join(RAW, "wiki_extra_cache.json")
cache = json.load(open(CF)) if os.path.exists(CF) else {"people": {}, "box": {}, "asked": []}


def save():
    with open(CF, "w") as f:
        json.dump(cache, f, ensure_ascii=False)


have = {p["tm"] for p in json.load(open(os.path.join(RAW, "wiki_world.json")))["players"] if p["tm"]}
pl = pd.read_csv(os.path.join(RAW, "players.csv.gz"), usecols=["player_id", "international_caps", "country_of_citizenship"])
comps = pd.read_csv(os.path.join(RAW, "competitions.csv.gz"), usecols=["competition_id", "type"])
nt = set(comps[comps.type == "national_team_competition"].competition_id)
g = pd.read_csv(os.path.join(RAW, "games.csv.gz"), usecols=["game_id", "competition_id"])
ng = set(g[g.competition_id.isin(nt)].game_id)
lu = pd.read_csv(os.path.join(RAW, "game_lineups.csv.gz"), usecols=["game_id", "player_id"])
ids = (set(pl[pl.international_caps >= 10].player_id) | set(lu[lu.game_id.isin(ng)].player_id)) - have
cit = pl.set_index("player_id").country_of_citizenship.dropna().to_dict()
ids = {int(i) for i in ids if i in cit}
print(f"candidates: {len(ids)}", flush=True)

for part in chunks(sorted(ids - set(cache["asked"])), 300):
    vals = " ".join(f'"{i}"' for i in part)
    d = call(SPARQL, {"format": "json", "query":
             f"SELECT ?p ?tm ?t ?b WHERE {{ VALUES ?tm {{ {vals} }} ?p wdt:P2446 ?tm . "
             f"?a schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t OPTIONAL {{ ?p wdt:P569 ?b }} }}"}, post=True)
    for b in d["results"]["bindings"]:
        m = re.match(r"(\d{4})", b.get("b", {}).get("value", ""))
        cache["people"][b["p"]["value"].rsplit("/", 1)[1]] = [int(m.group(1)) if m else None, b["t"]["value"], int(b["tm"]["value"])]
    cache["asked"] += part
    save()
ppl = cache["people"]
print(f"with article: {len(ppl)}", flush=True)
fetch_boxes({q: v[1] for q, v in ppl.items()}, [q for q in ppl if q not in cache["box"]], cache["box"], save)

out = []
for q, (born, title, tm) in ppl.items():
    b = cache["box"].get(q)
    if b and b["clubs"] and tm in ids:
        out.append({"q": q, "tm": tm, "country": [ALIASES.get(cit[tm], cit[tm])], "name": re.sub(r"\s*\(.*\)$", "", title), "born": born, **b})
with open(os.path.join(RAW, "wiki_extra.json"), "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False)
print(f"wrote {len(out)} players")
