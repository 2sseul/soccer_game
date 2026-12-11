"""
전 세계 리그의 A대표 선수 정보 → data-raw/wiki_world.json (서버 4)

fetch_internationals.py 가 찾은 A대표 선수(위키백과 분류)마다 영어 위키백과 선수 정보 상자에서
포지션 · 클럽 경력 · A매치 출전/골을 가져온다.
역대 선수 전부.
클럽이 속한 나라는 위키데이터(P17)에서. 리그 데이터에 없는 선수도 이걸로 게임에 넣는다.

출력: {"players": [{q, tm, country, name, born, pos, clubs:[[시작, 끝|null, 클럽, 출전, 골, 임대]], nat:[[팀, 출전, 골]]}],
       "clubs": {클럽 문서 제목: [이름, 나라(영어)]}}
중간 결과는 data-raw/wiki_world_cache/ 에 남아서 끊겨도 이어 받는다. (처음에는 몇 시간)

사용법: python3 scripts/fetch_world_players.py data-raw
"""
import glob
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
from wiki_common import SPARQL, WP, call, chunks, fetch_boxes  # noqa: E402

RAW = sys.argv[1]
CACHE = os.path.join(RAW, "wiki_world_cache")
os.makedirs(CACHE, exist_ok=True)


def cached(name):
    f = os.path.join(CACHE, name + ".json")
    return json.load(open(f)) if os.path.exists(f) else {}


def save(name, obj):
    f = os.path.join(CACHE, name + ".json")
    with open(f + ".tmp", "w") as fh:
        json.dump(obj, fh, ensure_ascii=False)
    os.replace(f + ".tmp", f)


# 1) 선수(QID) → A대표 나라들, Transfermarkt ID
country, tm = {}, {}
for f in sorted(glob.glob(os.path.join(RAW, "wiki_cache", "*.json"))):
    cname = os.path.basename(f)[:-5]
    with open(f) as fh:
        _, qids, ids = json.load(fh)
    for q in qids:
        country.setdefault(q, []).append(cname)
    for q, v in ids.items():
        v = [x for x in v if x.isdigit()]
        if v:
            tm[q] = int(v[0])
print(f"players in categories: {len(country)}", flush=True)

# 2) QID → [출생연도, 영어 위키백과 제목]
meta = cached("meta")
for part in chunks([q for q in country if q not in meta], 300):
    vals = " ".join(f"wd:{q}" for q in part)
    d = call(SPARQL, {"format": "json", "query":
             f"SELECT ?p ?b ?t WHERE {{ VALUES ?p {{ {vals} }} OPTIONAL {{ ?p wdt:P569 ?b }} "
             f"?a schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t }}"}, post=True)
    for q in part:
        meta[q] = None
    for b in d["results"]["bindings"]:
        q = b["p"]["value"].rsplit("/", 1)[1]
        m = re.match(r"(\d{4})", b.get("b", {}).get("value", ""))
        meta[q] = [int(m.group(1)) if m else None, b["t"]["value"]]
    save("meta", meta)
print(f"meta: {len(meta)}", flush=True)
# 게임에는 2000년 이후에 뛴 선수만 나오므로 그 전에 은퇴했을 나이의 선수는 받지 않음
todo = [q for q in country if meta.get(q) and (meta[q][0] is None or meta[q][0] >= 1960)]
print(f"with article: {len(todo)}", flush=True)


# 3) 선수 정보 상자
box = cached("box")
lf = os.path.join(RAW, "wiki_legends_cache", "box.json")  # fetch_club_legends.py 가 이미 받은 것
if os.path.exists(lf):
    for q, v in json.load(open(lf)).items():
        if v and q in country:
            box[q] = v
fetch_boxes({q: meta[q][1] for q in todo}, [q for q in todo if q not in box], box, lambda: save("box", box))


players = []
for q in todo:
    b = box.get(q)
    if b and b["clubs"]:
        players.append({"q": q, "tm": tm.get(q), "country": country[q], "name": re.sub(r"\s*\(.*\)$", "", meta[q][1]),
                        "born": meta[q][0], **b})
print(f"players: {len(players)}", flush=True)

# 4) 클럽 문서 → 나라
#    게임 카드에 나올 수 있는 팀만: 2000년 이후 팀 중 가장 많이 뛴 팀과 지금 팀 (전부 받으면 너무 오래 걸림)
titles = set()
for p in players:
    cl = [c for c in p["clubs"] if c[2] and (c[1] is None or c[1] > 2000)]
    if cl:
        titles.add(max(cl, key=lambda c: c[4] or 0)[2])
        now = [c for c in cl if c[1] is None and c[0] >= 2015]
        if now:
            titles.add(max(now, key=lambda c: c[4] or 0)[2])
titles = sorted(titles)
clubq = cached("clubq")  # 문서 제목 → QID
for part in chunks([t for t in titles if t not in clubq], 50):
    d = call(WP, {"action": "query", "format": "json", "formatversion": 2, "prop": "pageprops",
                  "ppprop": "wikibase_item", "redirects": 1, "titles": "|".join(part)})
    to = {r["from"]: r["to"] for k in ("normalized", "redirects") for r in d["query"].get(k, [])}
    qid = {pg["title"]: pg.get("pageprops", {}).get("wikibase_item") for pg in d["query"].get("pages", [])}
    for t in part:
        u = to.get(t, t)
        clubq[t] = qid.get(to.get(u, u))
    save("clubq", clubq)
print(f"clubs: {len(titles)}", flush=True)
clubc = cached("clubc")  # QID → [나라, 리그]
for part in chunks(sorted({clubq[t] for t in titles if clubq.get(t)} - set(clubc)), 200):
    vals = " ".join(f"wd:{q}" for q in part)
    d = call(SPARQL, {"format": "json", "query":
             f"SELECT ?c ?n ?l WHERE {{ VALUES ?c {{ {vals} }} "
             f"OPTIONAL {{ ?c wdt:P17 ?x . ?x rdfs:label ?n FILTER(lang(?n)='en') }} "
             f"OPTIONAL {{ ?c wdt:P118 ?y . ?y rdfs:label ?l FILTER(lang(?l)='en') }} }}"}, post=True)
    for q in part:
        clubc[q] = [None, None]
    for b in d["results"]["bindings"]:
        cur = clubc[b["c"]["value"].rsplit("/", 1)[1]]
        cur[0] = cur[0] or b.get("n", {}).get("value")
        cur[1] = cur[1] or b.get("l", {}).get("value")
    save("clubc", clubc)

clubs = {t: clubc.get(clubq.get(t)) for t in titles if clubc.get(clubq.get(t))}
with open(os.path.join(RAW, "wiki_world.json"), "w", encoding="utf-8") as f:
    json.dump({"players": players, "clubs": clubs}, f, ensure_ascii=False)
print(f"wrote {len(players)} players, {len(clubs)} clubs")
