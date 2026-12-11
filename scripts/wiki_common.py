"""위키백과·위키데이터에서 축구 선수 정보를 받는 공통 함수"""
import json
import re
import time
import urllib.parse
import urllib.request

UA = {"User-Agent": "ssleague-data-build/0.1"}
WP = "https://en.wikipedia.org/w/api.php"
SPARQL = "https://query.wikidata.org/sparql"


def call(url, params, post=False, tries=8):
    body = urllib.parse.urlencode(params)
    req = urllib.request.Request(url if post else url + "?" + body, data=body.encode() if post else None,
                                 headers={**UA, "Accept": "application/sparql-results+json" if post else "application/json"})
    for i in range(tries):
        time.sleep(1)  # 요청 간격 (너무 빠르면 429)
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            print(f"  retry {i + 1}: {e}", flush=True)
            if i == tries - 1:
                raise
            wait = getattr(e, "headers", None) and e.headers.get("Retry-After")
            time.sleep(max(10 * (i + 1), int(wait) if wait and wait.isdigit() else 0))


def chunks(xs, n):
    for i in range(0, len(xs), n):
        yield xs[i:i + n]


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
        ys = [int(x) for x in re.findall(r"\b(?:18|19|20)\d\d\b", y)]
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


def fetch_boxes(title_of, qids, box, on_save):
    """qids 의 위키백과 정보 상자를 box[q] 에 채움 (없으면 None). title_of[q] = 문서 제목"""
    for n, part in enumerate(chunks(qids, 50)):
        by_title = {title_of[q]: q for q in part}
        base = {"action": "query", "format": "json", "formatversion": 2, "prop": "revisions", "rvprop": "content",
                "rvslots": "main", "rvsection": 0, "redirects": 1, "titles": "|".join(by_title)}
        cont, got = {}, {q: None for q in part}
        while True:
            d = call(WP, {**base, **cont}, post=True)
            back = {r["to"]: r["from"] for k in ("redirects", "normalized") for r in d["query"].get(k, [])}
            for pg in d["query"].get("pages", []):
                t = pg["title"]
                t = t if t in by_title else back.get(t, t)
                t = t if t in by_title else back.get(t, t)
                if t in by_title and pg.get("revisions"):
                    got[by_title[t]] = parse(pg["revisions"][0]["slots"]["main"]["content"])
            cont = d.get("continue")
            if not cont:
                break
        box.update(got)
        if n % 10 == 9:
            on_save()
            print(f"infobox {(n + 1) * 50}/{len(qids)}", flush=True)
    on_save()
