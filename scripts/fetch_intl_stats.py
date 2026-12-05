"""
A매치 출전·골 보충 → data-raw/wiki_intl_stats.csv (tm_id, caps, goals)

Transfermarkt players.csv 의 international_caps/goals 가 비어 있는 선수(주로 은퇴 선수)만
영어 위키백과 선수 정보 상자(infobox)의 nationalteam/nationalcaps/nationalgoals 에서 가져옴.
연령별 대표(U-21 등)·올림픽 대표는 빼고, 그 선수의 A대표팀 줄만 씀.

fetch_internationals.py 가 남긴 data-raw/wiki_cache 를 써서 선수 → 위키데이터 QID 를 찾음.
사용법: python3 scripts/fetch_intl_stats.py data-raw
"""
import csv
import glob
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

import pandas as pd

RAW = sys.argv[1]
UA = {"User-Agent": "ssleague-data-build/0.1"}
WP = "https://en.wikipedia.org/w/api.php"
WD = "https://www.wikidata.org/w/api.php"


def get(url, params, tries=8):
    q = url + "?" + urllib.parse.urlencode(params)
    for i in range(tries):
        time.sleep(1)
        try:
            with urllib.request.urlopen(urllib.request.Request(q, headers=UA), timeout=120) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            print(f"  retry {i + 1}: {e}", flush=True)
            if i == tries - 1:
                raise
            time.sleep(10 * (i + 1))


# 선수(TM id) → QID, 그 선수가 들어 있던 A대표 분류 나라 (위키백과 표기)
pid_q = {}
for f in glob.glob(os.path.join(RAW, "wiki_cache", "*.json")):
    with open(f) as fh:
        cat, qids, ids = json.load(fh)
    for q, tms in ids.items():
        for tm in tms:
            if tm.isdigit():
                pid_q[int(tm)] = q

players = pd.read_csv(os.path.join(RAW, "players.csv.gz"))
missing = players[players.international_caps.isna() | (players.international_caps == 0)].player_id
todo = sorted({pid_q[p] for p in missing if p in pid_q})
print(f"to fetch: {len(todo)} players")

CACHE = os.path.join(RAW, "wiki_intl_cache.json")
cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}  # qid -> [caps, goals] or None

# QID → 영어 위키백과 문서 제목
titles = cache.get("_titles", {})
need = [q for q in todo if q not in titles]
for i in range(0, len(need), 50):
    d = get(WD, {"action": "wbgetentities", "format": "json", "ids": "|".join(need[i:i + 50]),
                 "props": "sitelinks", "sitefilter": "enwiki"})
    for q, e in d.get("entities", {}).items():
        titles[q] = e.get("sitelinks", {}).get("enwiki", {}).get("title")
    cache["_titles"] = titles
    json.dump(cache, open(CACHE, "w"))
    print(f"titles {min(i + 50, len(need))}/{len(need)}", flush=True)

YOUTH = re.compile(r"U-?\s?\d\d|under[- ]\d\d|olympic|\bB\b|youth|amateur|reserve", re.I)


def parse(text):
    """infobox 에서 A대표 줄들의 (팀 이름, 출전, 골)"""
    rows = {}
    for key, n, val in re.findall(r"\|\s*national_?(team|caps|goals)(\d+)\s*=\s*([^\n|]*(?:\[\[[^\]]*\]\][^\n|]*)*)", text):
        rows.setdefault(n, {})[key] = val.strip()
    out = []
    for r in rows.values():
        team = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", r.get("team", ""))
        if not team or YOUTH.search(r.get("team", "")):
            continue
        m_c = re.match(r"\s*(\d+)", r.get("caps", ""))
        m_g = re.match(r"\s*\(?\s*(\d+)", r.get("goals", ""))
        if m_c:
            out.append((team, int(m_c.group(1)), int(m_g.group(1)) if m_g else 0))
    return out


qs = [q for q in todo if q not in cache and titles.get(q)]
by_title = {titles[q]: q for q in qs}
tlist = list(by_title)
for i in range(0, len(tlist), 50):
    d = get(WP, {"action": "query", "format": "json", "prop": "revisions", "rvprop": "content", "rvslots": "main",
                 "titles": "|".join(tlist[i:i + 50]), "redirects": 1, "formatversion": 2})
    redir = {r["to"]: r["from"] for r in d["query"].get("redirects", [])}
    norm = {r["to"]: r["from"] for r in d["query"].get("normalized", [])}
    for pg in d["query"].get("pages", []):
        t = pg["title"]
        t = redir.get(t, t)
        t = norm.get(t, t)
        q = by_title.get(t)
        if not q:
            continue
        revs = pg.get("revisions")
        senior = parse(revs[0]["slots"]["main"]["content"]) if revs else []
        # A대표 줄이 여럿이면(대표팀을 바꾼 선수) 출전이 가장 많은 줄
        best = max(senior, key=lambda x: x[1]) if senior else None
        cache[q] = [best[1], best[2]] if best else None
    json.dump(cache, open(CACHE, "w"))
    print(f"pages {min(i + 50, len(tlist))}/{len(tlist)}", flush=True)

rows = []
for p in missing:
    v = cache.get(pid_q.get(p))
    if v:
        rows.append((int(p), v[0], v[1]))
with open(os.path.join(RAW, "wiki_intl_stats.csv"), "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["tm_id", "caps", "goals"])
    w.writerows(sorted(rows))
print(f"wrote {len(rows)} rows")
