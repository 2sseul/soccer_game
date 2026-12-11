"""
전 세계 리그의 A대표 선수 정보 → data-raw/wiki_world.json (서버 4)

fetch_internationals.py 가 찾은 A대표 선수(위키백과 분류)마다 영어 위키백과 선수 정보 상자에서
포지션 · 클럽 경력 · A매치 출전/골을 가져온다. 2013년 이후에 뛴 선수만.
클럽이 속한 나라는 위키데이터(P17)에서. 리그 데이터에 없는 선수도 이걸로 게임에 넣는다.

출력: {"players": [{q, tm, country, name, born, pos, clubs:[[시작, 끝|null, 클럽, 출전, 골, 임대]], nat:[[팀, 출전, 골]]}],
       "clubs": {클럽 문서 제목: [이름, 나라(영어)]}}
중간 결과는 data-raw/wiki_world_cache/ 에 남아서 끊겨도 이어 받는다. (처음에는 1시간쯤)

사용법: python3 scripts/fetch_world_players.py data-raw
"""
import glob
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

RAW = sys.argv[1]
UA = {"User-Agent": "ssleague-data-build/0.1"}
WP = "https://en.wikipedia.org/w/api.php"
SPARQL = "https://query.wikidata.org/sparql"
SINCE = 2013         # 이 해 이후에 뛴 선수만
BORN_AFTER = 1973    # 이보다 먼저 태어난 선수는 문서를 받지 않음
CACHE = os.path.join(RAW, "wiki_world_cache")
os.makedirs(CACHE, exist_ok=True)


def call(url, params, post=False, tries=8):
    body = urllib.parse.urlencode(params)
    req = urllib.request.Request(url if post else url + "?" + body, data=body.encode() if post else None,
                                 headers={**UA, "Accept": "application/sparql-results+json" if post else "application/json"})
    for i in range(tries):
        time.sleep(0.5)
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            print(f"  retry {i + 1}: {e}", flush=True)
            if i == tries - 1:
                raise
            time.sleep(10 * (i + 1))


def cached(name):
    f = os.path.join(CACHE, name + ".json")
    return json.load(open(f)) if os.path.exists(f) else {}


def save(name, obj):
    f = os.path.join(CACHE, name + ".json")
    with open(f + ".tmp", "w") as fh:
        json.dump(obj, fh, ensure_ascii=False)
    os.replace(f + ".tmp", f)


def chunks(xs, n):
    for i in range(0, len(xs), n):
        yield xs[i:i + n]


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
todo = [q for q in country if meta.get(q) and (meta[q][0] is None or meta[q][0] > BORN_AFTER)]
print(f"born after {BORN_AFTER}: {len(todo)}", flush=True)


# 3) 선수 정보 상자
def clean(s):
    s = re.sub(r"<ref[^>/]*/>|<ref.*?</ref>|<!--.*?-->", "", s, flags=re.S)
    return s


def fields(text):
    """정보 상자의 '| 이름 = 값' 줄들 (한 줄에 여러 개인 문서도 있음)"""
    out = {}
    for k, v in re.findall(r"\|\s*([a-z_]+\d*)\s*=[ \t]*((?:\[\[[^\]]*\]\]|\{\{[^{}]*\}\}|[^|\n])*)", clean(text)):
        out.setdefault(k.replace("national_", "national").replace("_", ""), v.strip())
    return out


def link(s):
    m = re.search(r"\[\[([^|\]#]+)(?:#[^|\]]*)?(?:\|([^\]]*))?\]\]", s)
    if m:
        return m.group(1).strip(), (m.group(2) or m.group(1)).strip()
    return None, re.sub(r"[\[\]'→{}]|\(loan\)", "", s).strip()


def num(s):
    m = re.search(r"\d+", (s or "").replace(",", ""))
    return int(m.group()) if m else None


def parse(text):
    f = fields(text)
    clubs = []
    for i in range(1, 60):
        c, y = f.get(f"clubs{i}"), f.get(f"years{i}", "")
        if not c:
            continue
        ys = [int(x) for x in re.findall(r"\b(?:19|20)\d\d\b", y)]
        if not ys:
            continue
        open_end = bool(re.search(r"(–|—|-|&ndash;|\{\{ndash\}\}|present)\s*$", y, re.I))
        title, name = link(c)
        clubs.append([ys[0], None if open_end else ys[-1], title, name, num(f.get(f"caps{i}")), num(f.get(f"goals{i}")),
                      "loan" in c.lower() or "→" in c])
    nat = []
    for i in range(1, 12):
        t = f.get(f"nationalteam{i}")
        if t:
            nat.append([link(t)[0] or link(t)[1], num(f.get(f"nationalcaps{i}")), num(f.get(f"nationalgoals{i}")) or 0])
    pos = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", f.get("position", "")).lower()
    return {"pos": pos, "clubs": clubs, "nat": nat}


box = cached("box")
need = [q for q in todo if q not in box]
for n, part in enumerate(chunks(need, 50)):
    by_title = {meta[q][1]: q for q in part}
    base = {"action": "query", "format": "json", "formatversion": 2, "prop": "revisions", "rvprop": "content",
            "rvslots": "main", "rvsection": 0, "redirects": 1, "titles": "|".join(by_title)}
    cont = {}
    for q in part:
        box[q] = None
    while True:
        d = call(WP, {**base, **cont})
        back = {r["to"]: r["from"] for k in ("redirects", "normalized") for r in d["query"].get(k, [])}
        for pg in d["query"].get("pages", []):
            t = pg["title"]
            t = t if t in by_title else back.get(t, t)
            t = t if t in by_title else back.get(t, t)
            if t in by_title and pg.get("revisions"):
                box[by_title[t]] = parse(pg["revisions"][0]["slots"]["main"]["content"])
        cont = d.get("continue")
        if not cont:
            break
    if n % 10 == 9:
        save("box", box)
        print(f"infobox {(n + 1) * 50}/{len(need)}", flush=True)
save("box", box)


def active(b):
    return any((e is None and s >= 2000) or (e or s) >= SINCE for s, e, *_ in b["clubs"])


players = []
for q in todo:
    b = box.get(q)
    if b and b["clubs"] and active(b):
        players.append({"q": q, "tm": tm.get(q), "country": country[q], "name": re.sub(r"\s*\(.*\)$", "", meta[q][1]),
                        "born": meta[q][0], **b})
print(f"active since {SINCE}: {len(players)}", flush=True)

# 4) 클럽 문서 → 나라
titles = sorted({c[2] for p in players for c in p["clubs"] if c[2] and (c[1] is None or c[1] >= SINCE)})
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
