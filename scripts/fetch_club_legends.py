"""
서버 1~3 클럽의 역대 모든 선수 → data-raw/wiki_legends.json

클럽(위키데이터 P7223 = Transfermarkt 팀 ID) → 그 클럽에서 뛴 선수(P54) → 영어 위키백과 선수 정보 상자의
클럽별 연도 · 리그 출전 · 골, 포지션, A매치 기록. 먼저 build_data.py 로 public/data/leagues 가 만들어져 있어야 한다.

출력: [{q, tm, name, born, pos, nat, spells: {TM 팀 ID: [[시작, 끝|null, 출전, 골, 임대]]}}]
중간 결과는 data-raw/wiki_legends_cache/ (끊겨도 이어 받음)

사용법: python3 scripts/fetch_club_legends.py data-raw public/data
"""
import glob
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
from wiki_common import SPARQL, WP, call, chunks, fetch_boxes  # noqa: E402

RAW, OUT = sys.argv[1], sys.argv[2]
CACHE = os.path.join(RAW, "wiki_legends_cache")
os.makedirs(CACHE, exist_ok=True)


def cached(name):
    f = os.path.join(CACHE, name + ".json")
    return json.load(open(f)) if os.path.exists(f) else {}


def save(name, obj):
    f = os.path.join(CACHE, name + ".json")
    with open(f + ".tmp", "w") as fh:
        json.dump(obj, fh, ensure_ascii=False)
    os.replace(f + ".tmp", f)


def qid(b):
    return b["value"].rsplit("/", 1)[1]


def sparql(q):
    return call(SPARQL, {"format": "json", "query": q}, post=True)["results"]["bindings"]


team_ids = sorted({t for f in glob.glob(os.path.join(OUT, "leagues", "*.json")) for t in json.load(open(f))["teams"]}, key=int)

# 1) 클럽: TM ID → [QID, 영어 위키백과 제목, 그 문서로 넘어오는 제목들]
clubs = cached("clubs")
for t in [t for t in team_ids if t not in clubs]:
    b = sparql(f'SELECT ?c ?n WHERE {{ ?c wdt:P7223 "{t}" . ?a schema:about ?c; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?n }}')
    if not b:
        print("no club", t)
        continue
    title = b[0]["n"]["value"]
    names, cont = {title}, {}
    while True:
        d = call(WP, {"action": "query", "format": "json", "formatversion": 2, "prop": "redirects", "rdlimit": 500,
                      "rdnamespace": 0, "titles": title, **cont})
        for pg in d["query"]["pages"]:
            names |= {r["title"] for r in pg.get("redirects", [])}
        cont = d.get("continue")
        if not cont:
            break
    clubs[t] = [qid(b[0]["c"]), title, sorted(names)]
    save("clubs", clubs)
print(f"clubs: {len(clubs)}", flush=True)

# 2) 클럽마다 선수: QID → [출생연도, 제목, TM ID]
people = cached("people")
done = set(people.get("_done", []))
for t in [t for t in clubs if t not in done]:
    for b in sparql(f"SELECT ?p ?t ?b ?tm WHERE {{ ?p wdt:P54 wd:{clubs[t][0]} . "
                    f"?a schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t "
                    f"OPTIONAL {{ ?p wdt:P569 ?b }} OPTIONAL {{ ?p wdt:P2446 ?tm }} }}"):
        m = re.match(r"(\d{4})", b.get("b", {}).get("value", ""))
        tm = b.get("tm", {}).get("value", "")
        people[qid(b["p"])] = [int(m.group(1)) if m else None, b["t"]["value"], int(tm) if tm.isdigit() else None]
    done.add(t)
    people["_done"] = sorted(done)
    save("people", people)
people.pop("_done", None)
print(f"players: {len(people)}", flush=True)

# 3) 정보 상자 (서버 4용으로 받아 둔 것이 있으면 그대로 씀)
box = cached("box")
wf = os.path.join(RAW, "wiki_world_cache", "box.json")
if os.path.exists(wf):
    for q, v in json.load(open(wf)).items():
        if q in people and v:
            box.setdefault(q, v)
fetch_boxes({q: v[1] for q, v in people.items()}, [q for q in people if q not in box], box, lambda: save("box", box))

# 4) 정리
of_title = {n: t for t, (_, _, names) in clubs.items() for n in names}
out = []
for q, (born, title, tm) in people.items():
    b = box.get(q)
    if not b:
        continue
    spells = {}
    for s, e, ct, cn, caps, goals, loan in b["clubs"]:
        t = of_title.get(ct) if ct else of_title.get(cn)
        if t:
            spells.setdefault(t, []).append([s, e, caps, goals, loan])
    if spells:
        out.append({"q": q, "tm": tm, "name": re.sub(r"\s*\(.*\)$", "", title), "born": born,
                    "pos": b["pos"], "nat": b["nat"], "spells": spells})
with open(os.path.join(RAW, "wiki_legends.json"), "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False)
print(f"wrote {len(out)} players, {sum(len(p['spells']) for p in out)} club spells")
