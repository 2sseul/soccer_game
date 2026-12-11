"""
성인 남자 국가대표(A대표) 경력 선수 목록 → data-raw/wiki_internationals.csv (tm_id, country)

출처: 영어 위키백과 분류 "<나라> men's international footballers" (A대표 출전 선수만 들어가는 분류.
      연령별 대표는 "under-21 ..." 처럼 별도 분류) → 위키데이터(CC0)의 Transfermarkt 선수 ID(P2446)로 연결.
country 는 build_data.py 가 쓰는 Transfermarkt 국적 표기.

사용법: python3 scripts/fetch_internationals.py data-raw
"""
import csv
import json
import os
import sys
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(__file__))
from nations_ko import NATIONS  # noqa: E402

RAW = sys.argv[1]
UA = {"User-Agent": "ssleague-data-build/0.1"}
WP = "https://en.wikipedia.org/w/api.php"

# Transfermarkt 표기 → 위키백과 표기 (다른 것만)
WIKI_NAME = {
    "Korea, South": "South Korea", "Türkiye": "Turkey", "Cote d'Ivoire": "Ivory Coast",
    "Ireland": "Republic of Ireland", "Bosnia-Herzegovina": "Bosnia and Herzegovina",
    "The Gambia": "The Gambia", "Curacao": "Curaçao", "Hongkong": "Hong Kong", "Congo": "Republic of the Congo",
    "DR Congo": "Democratic Republic of the Congo", "Georgia": "Georgia (country)",
    "Korea, North": "North Korea", "Brunei Darussalam": "Brunei", "Macao": "Macau", "Southern Sudan": "South Sudan",
    "Sao Tome and Principe": "São Tomé and Príncipe", "St. Kitts & Nevis": "Saint Kitts and Nevis",
    "St. Lucia": "Saint Lucia", "St. Vincent & Grenadinen": "Saint Vincent and the Grenadines",
    "US Virgin Islands": "United States Virgin Islands",
}


def get(url, params, tries=8):
    q = url + "?" + urllib.parse.urlencode(params)
    for i in range(tries):
        time.sleep(1)  # 위키백과 요청 간격 (너무 빠르면 429)
        try:
            with urllib.request.urlopen(urllib.request.Request(q, headers=UA), timeout=120) as r:
                return json.load(r)
        except Exception:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(10 * (i + 1))


def category_for(name):
    """A대표 분류 이름 (footballers / soccer players 둘 다 시도)"""
    for suffix in ("men's international footballers", "men's international soccer players"):
        title = f"{name} {suffix}"
        d = get(WP, {"action": "query", "format": "json", "list": "categorymembers",
                     "cmtitle": f"Category:{title}", "cmlimit": 1})
        if d["query"]["categorymembers"]:
            return title
    return None


def members(cat):
    qids, cont = [], None
    while True:
        p = {"action": "query", "format": "json", "generator": "categorymembers", "gcmtitle": f"Category:{cat}",
             "gcmnamespace": 0, "gcmlimit": 500, "prop": "pageprops", "ppprop": "wikibase_item"}
        if cont:
            p["gcmcontinue"] = cont
        d = get(WP, p)
        for pg in d.get("query", {}).get("pages", {}).values():
            q = pg.get("pageprops", {}).get("wikibase_item")
            if q:
                qids.append(q)
        cont = d.get("continue", {}).get("gcmcontinue")
        if not cont:
            return qids


def tm_ids(qids):
    """위키데이터 QID → Transfermarkt 선수 ID"""
    out = {}
    for i in range(0, len(qids), 300):
        vals = " ".join(f"wd:{q}" for q in qids[i:i + 300])
        query = f"SELECT ?p ?tm WHERE {{ VALUES ?p {{ {vals} }} ?p wdt:P2446 ?tm }}"
        body = urllib.parse.urlencode({"query": query, "format": "json"}).encode()
        req = urllib.request.Request("https://query.wikidata.org/sparql", data=body,
                                     headers={**UA, "Accept": "application/sparql-results+json"})
        for t in range(4):
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    res = json.load(r)
                break
            except Exception:  # noqa: BLE001
                if t == 3:
                    raise
                time.sleep(5 * (t + 1))
        for b in res["results"]["bindings"]:
            out.setdefault(b["p"]["value"].rsplit("/", 1)[1], []).append(b["tm"]["value"])
    return out


# 나라별 결과 캐시 (중간에 끊겨도 이어서 받기)
CACHE = os.path.join(RAW, "wiki_cache")
os.makedirs(CACHE, exist_ok=True)
rows, missing = [], []
for tm_country in sorted(set(NATIONS)):
    if tm_country == "Turkey":  # Türkiye 와 같은 나라
        continue
    cf = os.path.join(CACHE, tm_country.replace("/", "_") + ".json")
    if os.path.exists(cf):
        with open(cf) as f:
            cat, qids, ids = json.load(f)
    else:
        cat = category_for(WIKI_NAME.get(tm_country, tm_country))
        qids = members(cat) if cat else []
        ids = tm_ids(qids) if cat else {}
        with open(cf, "w") as f:
            json.dump([cat, qids, ids], f)
    if not cat:
        missing.append(tm_country)
        continue
    n = 0
    for q in qids:
        for tm in ids.get(q, []):
            if tm.isdigit():
                rows.append((int(tm), tm_country))
                n += 1
    print(f"{tm_country:24} {cat:55} pages={len(qids):5} tm={n}")

with open(os.path.join(RAW, "wiki_internationals.csv"), "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["tm_id", "country"])
    w.writerows(sorted(set(rows)))
print(f"total {len(set(rows))} rows; no category: {missing}")
