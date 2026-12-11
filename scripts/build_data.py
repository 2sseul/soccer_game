"""
Transfermarkt 데이터셋(dcaribou/transfermarkt-datasets, CC0) → 게임용 JSON 변환.

사용법:
  python3 scripts/build_data.py <raw_dir> <out_dir>
  raw_dir: games / game_lineups / appearances / clubs / players / player_valuations .csv.gz
  out_dir: public/data

출력:
  leagues.json                 리그 목록
  leagues/<LEAGUE_ID>.json     {teams:{clubId:name}, players:{pid:name},
                                ts:{clubId:{season:[[pid,ovr,posMask,apps,goals,assists],...]}}}
"""
import json
import os
import re
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(__file__))
import history as H  # noqa: E402
from nations_ko import ALIASES, CONFED, LANDS, NATIONS, OUT_OF_TOP100, WORLD_CUP  # noqa: E402

RAW, OUT = sys.argv[1], sys.argv[2]

# 게임 포지션 비트 (프론트엔드 src/positions.js 와 동일해야 함)
POS = ["GK", "CB", "LB", "RB", "DM", "CM", "AM", "LM", "RM", "LW", "RW", "ST"]
TM_TO_POS = {
    "Goalkeeper": "GK",
    "Centre-Back": "CB", "Sweeper": "CB",
    "Left-Back": "LB", "Right-Back": "RB",
    "Defensive Midfield": "DM", "Central Midfield": "CM", "Attacking Midfield": "AM",
    "Left Midfield": "LM", "Right Midfield": "RM",
    "Left Winger": "LW", "Right Winger": "RW",
    "Centre-Forward": "ST", "Second Striker": "ST",
}

LEAGUES = {
    "GB1": ("프리미어리그", "잉글랜드", "🏴󠁧󠁢󠁥󠁮󠁧󠁿"),
    "ES1": ("라리가", "스페인", "🇪🇸"),
    "IT1": ("세리에 A", "이탈리아", "🇮🇹"),
    "L1": ("분데스리가", "독일", "🇩🇪"),
    "FR1": ("리그 1", "프랑스", "🇫🇷"),
    "PO1": ("리가 포르투갈", "포르투갈", "🇵🇹"),
    "NL1": ("에레디비시", "네덜란드", "🇳🇱"),
    "BE1": ("주필러 프로리그", "벨기에", "🇧🇪"),
    "TR1": ("쉬페르리그", "튀르키예", "🇹🇷"),
    "SC1": ("스코티시 프리미어십", "스코틀랜드", "🏴󠁧󠁢󠁳󠁣󠁴󠁿"),
    "RU1": ("러시아 프리미어리그", "러시아", "🇷🇺"),
    "UKR1": ("우크라이나 프리미어리그", "우크라이나", "🇺🇦"),
    "GR1": ("수페르리가 엘라다", "그리스", "🇬🇷"),
    "DK1": ("수페르리가", "덴마크", "🇩🇰"),
    "A1": ("오스트리아 분데스리가", "오스트리아", "🇦🇹"),
    "C1": ("스위스 슈퍼리그", "스위스", "🇨🇭"),
    "SE1": ("알스벤스칸", "스웨덴", "🇸🇪"),
    "NO1": ("엘리테세리엔", "노르웨이", "🇳🇴"),
    "PL1": ("엑스트라클라사", "폴란드", "🇵🇱"),
    "TS1": ("체코 1부리그", "체코", "🇨🇿"),
    "RO1": ("루마니아 1부리그", "루마니아", "🇷🇴"),
    "SER1": ("세르비아 수페르리가", "세르비아", "🇷🇸"),
    "KR1": ("크로아티아 HNL", "크로아티아", "🇭🇷"),
    "BRA1": ("브라질 세리에 A", "브라질", "🇧🇷"),
    "ARG1": ("아르헨티나 프리메라", "아르헨티나", "🇦🇷"),
    "MEX1": ("리가 MX", "멕시코", "🇲🇽"),
    "MLS1": ("MLS", "미국", "🇺🇸"),
    "SA1": ("사우디 프로리그", "사우디아라비아", "🇸🇦"),
    "JAP1": ("J1리그", "일본", "🇯🇵"),
    "RSK1": ("K리그1", "대한민국", "🇰🇷"),
    "AUS1": ("A리그", "호주", "🇦🇺"),
}
# 게임에 실제로 나오는 리그 (OVR 계산 기준 분포는 CORE 전체로 유지)
ENABLED = ["GB1", "ES1", "IT1", "L1", "FR1", "PO1", "NL1", "BE1", "TR1", "SC1", "GR1", "UKR1", "A1"]
# 리그별로 나오는 팀
#   GB1: 전체 / ES1·IT1·L1: 챔피언스리그 본선에 한 번이라도 나간 팀 (예선·플레이오프 탈락만 있는 팀은 제외)
#   그 외 리그: 아래 PICKED 의 팀만
ALL_TEAMS = {"GB1"}
# 데이터(2012/13~2025/26)에는 없지만 챔피언스리그 본선에 나간 적이 있는 팀
UCL_EXTRA = {
    150, 237, 897, 940,       # 레알 베티스(05/06), 마요르카(01/02), 데포르티보(00~05), 셀타(03/04)
    130, 410, 430, 1047,      # 파르마(97/98), 우디네세(05/06), 피오렌티나(99/00·08~10), 코모(26/27)
    41, 44, 86,               # 함부르크(00/01·06/07), 헤르타(99/00), 브레멘(93/94·04~11)
}
PICKED = {
    "FR1": {583, 162, 1082, 244, 1041},   # PSG, 모나코, 릴, 마르세유, 리옹
    "PO1": {336, 294, 720},               # 스포르팅, 벤피카, 포르투
    "NL1": {610, 383, 234},               # 아약스, PSV, 페예노르트
    "BE1": {58, 2282},                    # 안더레흐트, 클럽 브뤼헤
    "TR1": {141, 36, 114},                # 갈라타사라이, 페네르바체, 베식타스
    "SC1": {371, 124},                    # 셀틱, 레인저스
    "GR1": {683}, "UKR1": {660}, "A1": {409},  # 올림피아코스, 샤흐타르, 잘츠부르크
}

# 단일 연도 시즌 리그: 데이터의 season N = 실제 N+1 년 시즌 (화면에 "2025" 처럼 표시)
CALENDAR = {"ARG1", "BRA1", "JAP1", "MLS1", "NO1", "RSK1", "SE1", "MEX1"}
# 2012~2025 전 시즌이 있는 리그: OVR 기준 분포로 사용 (시즌마다 리그 구성이 바뀌어 분포가 흔들리지 않도록)
CORE = ["GB1", "ES1", "IT1", "L1", "FR1", "PO1", "NL1", "BE1", "TR1", "SC1", "RU1", "UKR1", "GR1", "DK1"]

# OVR 공식 파라미터 (5단계 참고)
OVR_AT_V99 = 84
OVR_PER_DECADE = 13        # v99 미만
OVR_PER_DECADE_TOP = 20    # v99 초과 (슈퍼스타 구간을 더 넓게)
OVR_MIN, OVR_MAX = 45, 97


def rd(name, cols):
    return pd.read_csv(os.path.join(RAW, f"{name}.csv.gz"), usecols=cols)


print("loading...")
games = rd("games", ["game_id", "competition_id", "season", "home_club_id", "away_club_id"])
comps = rd("competitions", ["competition_id", "type"])
# 국가대표 대회 경기(월드컵·유로 등)는 클럽 기록이 아니므로 포지션·기록 계산에서 뺌
NT_COMPS = set(comps[comps.type == "national_team_competition"].competition_id)
games = games[~games.competition_id.isin(NT_COMPS)]
lineups = rd("game_lineups", ["game_id", "player_id", "club_id", "player_name", "type", "position"])
apps = rd("appearances", ["game_id", "player_id", "player_club_id", "goals", "assists", "minutes_played"])
clubs = rd("clubs", ["club_id", "name"])
# 선수 사진: Transfermarkt CDN 주소 (게임에서 화면에 보일 때 불러옴). 기본 실루엣은 제외
IMG_PREFIX = "https://img.a.transfermarkt.technology/portrait/header/"
_pinfo = rd("players", ["player_id", "image_url", "country_of_citizenship"])
_tmpos = rd("players", ["player_id", "sub_position"])
_pimg = _pinfo[["player_id", "image_url"]].dropna()
_pimg = _pimg[~_pimg.image_url.str.contains("default")]
images = {int(pid): (u[len(IMG_PREFIX):] if u.startswith(IMG_PREFIX) else u)
          for pid, u in zip(_pimg.player_id, _pimg.image_url)}
vals = rd("player_valuations", ["player_id", "date", "market_value_in_eur"])

# 1) 리그 소속: (club, season) 이 그 시즌 리그 경기를 치렀으면 해당 리그 팀
lg = games[games.competition_id.isin(LEAGUES)]
ucl = games[games.competition_id == "CL"]
ucl_clubs = set(ucl.home_club_id) | set(ucl.away_club_id)
print(f"UCL clubs: {len(ucl_clubs)}")
membership = pd.concat([
    lg[["competition_id", "season", "home_club_id"]].rename(columns={"home_club_id": "club_id"}),
    lg[["competition_id", "season", "away_club_id"]].rename(columns={"away_club_id": "club_id"}),
]).drop_duplicates()

# 2) 실제로 뛴 포지션: 선발 출전 + 교체로 실제 출전(분>0)한 경기의 라인업 포지션 (모든 대회 포함)
lineups["pos"] = lineups.position.map(TM_TO_POS)
lineups = lineups.dropna(subset=["pos"])
lineups = lineups.merge(games[["game_id", "season"]], on="game_id")
played = apps[apps.minutes_played > 0][["game_id", "player_id"]].assign(played=True)
lineups = lineups.merge(played, on=["game_id", "player_id"], how="left")
lineups = lineups[(lineups.type == "starting_lineup") | (lineups.played == True)]  # noqa: E712
lineups["bit"] = lineups.pos.map({p: 1 << i for i, p in enumerate(POS)})
# 주 포지션: 그 포지션으로 뛴 경기 수가 많은 순서로 최대 MAX_POS 개 (동률이면 POS 순서)
#   가장 많이 뛴 포지션은 항상 인정, 나머지는 전체 출전의 MIN_SHARE 이상 뛰었을 때만 인정
#   (예: 알라바처럼 여러 자리를 고루 뛴 선수는 여러 개, 김민재처럼 CB만 뛴 선수는 CB 하나)
MAX_POS = 3
MIN_SHARE = 0.2
POS_ORDER = {p: i for i, p in enumerate(POS)}


def top_mask(df, keys):
    cnt = df.groupby(keys + ["pos", "bit"]).size().rename("n").reset_index()
    cnt["ord"] = cnt.pos.map(POS_ORDER)
    cnt = cnt.sort_values(keys + ["n", "ord"], ascending=[True] * len(keys) + [False, True])
    cnt["rank"] = cnt.groupby(keys).cumcount()
    cnt["share"] = cnt.n / cnt.groupby(keys).n.transform("sum")
    cnt = cnt[(cnt["rank"] < MAX_POS) & ((cnt["rank"] == 0) | (cnt.share >= MIN_SHARE))]
    return cnt.groupby(keys).bit.sum().rename("mask").reset_index()


pos_mask = top_mask(lineups, ["club_id", "season", "player_id"])
# 서버3(올타임)용: 그 클럽에서 뛴 전체 시즌 기준 주 포지션
club_mask = top_mask(lineups, ["club_id", "player_id"])
club_mask = {(int(c), int(p)): int(m) for c, p, m in zip(club_mask.club_id, club_mask.player_id, club_mask["mask"])}
# 서버4(국가대표)용: 모든 클럽 경력 기준 주 포지션
career_mask = top_mask(lineups, ["player_id"]).set_index("player_id")["mask"]
names = lineups.drop_duplicates("player_id", keep="last").set_index("player_id").player_name

# 3) 시즌 기록: 출전/골/도움 (해당 클럽, 모든 대회)
a = apps.merge(games[["game_id", "season"]], on="game_id")
stats = (a.groupby(["player_club_id", "season", "player_id"])
         .agg(apps=("game_id", "size"), goals=("goals", "sum"), assists=("assists", "sum"))
         .reset_index().rename(columns={"player_club_id": "club_id"}))

ps = pos_mask.merge(stats, on=["club_id", "season", "player_id"], how="left").fillna(0)

# 4) 시즌 시장가치: 시즌 기간(7/1~6/30) 최고값, 없으면 시즌 종료 전 마지막 값
vals["date"] = pd.to_datetime(vals.date)
vals = vals.sort_values("date")
vals["vseason"] = np.where(vals.date.dt.month >= 7, vals.date.dt.year, vals.date.dt.year - 1).astype("int64")
in_season = vals.groupby(["player_id", "vseason"]).market_value_in_eur.max()
ps["value"] = [in_season.get((p, s), np.nan) for p, s in zip(ps.player_id, ps.season)]
missing = ps.value.isna()
if missing.any():
    vs = vals[["player_id", "vseason", "market_value_in_eur"]].sort_values("vseason")
    m = ps[missing][["player_id", "season"]].astype("int64").reset_index().sort_values("season")
    m = pd.merge_asof(m, vs.rename(columns={"vseason": "season"}), on="season", by="player_id",
                      direction="backward", tolerance=2)
    ps.loc[m["index"], "value"] = m.market_value_in_eur.values
ps["value"] = ps.value.fillna(25_000)

# 5) OVR: 시즌별 핵심 리그 선수 분포에서의 백분위 → 앵커 매핑
core_keys = membership[membership.competition_id.isin(CORE)][["club_id", "season"]]
core = ps.merge(core_keys, on=["club_id", "season"])
# 시즌마다 시장 인플레이션이 다르므로 "그 시즌 상위 1% 가치(v99)" 대비 로그 비율로 계산
#   v99 → OVR_AT_V99, 10배 차이마다 OVR_PER_DECADE 만큼 증감
ps["ovr"] = 50
for s, grp in ps.groupby("season"):
    ref = core[core.season == s].value.values
    v99 = np.quantile(ref, 0.99)
    lr = np.log10(grp.value.values / v99)
    ovr = OVR_AT_V99 + np.where(lr > 0, OVR_PER_DECADE_TOP, OVR_PER_DECADE) * lr
    ps.loc[grp.index, "ovr"] = np.clip(np.round(ovr), OVR_MIN, OVR_MAX).astype(int)
    print(f"season {s}: v99={v99/1e6:.1f}M")

# 6) 리그별 출력
os.makedirs(os.path.join(OUT, "leagues"), exist_ok=True)
for fn in os.listdir(os.path.join(OUT, "leagues")):  # 비활성 리그 파일 정리
    if fn.endswith(".json") and fn[:-5] not in ENABLED:
        os.remove(os.path.join(OUT, "leagues", fn))
club_names = clubs.set_index("club_id").name

# 6-1) 역대 선수 (scripts/fetch_club_legends.py): 2013년 이전 시즌과 옛날 선수
FIRST_SEASON = 2000   # 이 시즌(00/01) 이후에 뛴 선수만 (프론트 src/game/data.js 의 FIRST_SEASON 과 같게)
MIN_APPS = 10   # 그 팀에서 통산 이 경기 수 이하로 뛴 선수는 안 나옴 (데이터의 모든 대회 출전, 위키백과 리그 출전 중 큰 값)
legends = json.load(open(os.path.join(RAW, "wiki_legends.json")))
tot_club = stats[stats.season >= 2013].groupby(["club_id", "player_id"])[["apps", "goals"]].sum()
tot_club = {(int(c), int(p)): (int(a_), int(g_)) for (c, p), (a_, g_) in zip(tot_club.index, tot_club.values)}
best_club = {(int(c), int(p)): int(o) for (c, p), o in ps.groupby(["club_id", "player_id"]).ovr.max().items()}
club_avg = ps[ps.apps > MIN_APPS].groupby("club_id").ovr.mean().to_dict()
# 데이터에 있는 선수와 같은 사람인지: Transfermarkt ID, 없으면 같은 팀·같은 이름
name_at = {(c, H.norm(names.get(p, ""))): p for (c, p) in best_club}
caps_of = {}   # (club, pid) → (리그 출전, 골)
hist = {}      # club → [(pid, 이름, 포지션 마스크, [(시작, 끝)], 출전, 골, A매치)]
for L in legends:
    natcaps = max([x[1] or 0 for x in H.senior(L["nat"])], default=0)
    for t, spells in L["spells"].items():
        t = int(t)
        pid = L["tm"] or 10**9 + int(L["q"][1:])
        if not L["tm"]:
            pid = name_at.get((t, H.norm(L["name"])), pid) if any((e or 2026) >= 2012 for _, e, *_ in spells) else pid
        if (t, pid) in caps_of:  # 이름만 같은 다른 사람
            continue
        ap, go = sum(s[2] or 0 for s in spells), sum(s[3] or 0 for s in spells)
        caps_of[(t, pid)] = (ap, go)
        rng = [H.seasons_of(s, H.spell_end(s, e, L["born"])) for s, e, *_ in spells]
        hist.setdefault(t, []).append((pid, L["name"], H.pos_mask(L["pos"]), rng, ap, go, natcaps))


def club_total(cid, pid):
    a_, g_ = tot_club.get((cid, pid), (0, 0))
    b_, c_ = caps_of.get((cid, pid), (0, 0))
    return max(a_, b_), max(g_, c_)


# 옛날 선수 OVR(시장가치 없음): 데이터에 있는 선수들로 (A매치 수, 그 팀 출전·골, 팀 수준) → OVR 회귀
def leg_x(cid, mask, ap, go, natcaps):
    gk, df, at = mask & 1, bool(mask & 0b1110), bool(mask & 0b111000000000)
    return [np.log1p(natcaps), np.log1p(ap), min(go / (ap + 20), 0.45) if at else 0, min(go / (ap + 20), 0.3) if not at and not gk else 0,
            club_avg.get(cid, 65), int(bool(gk)), int(df and not at), int(at)]


_tr = [(leg_x(c, mk, ap, go, nc), best_club[(c, pid)]) for c, rows in hist.items()
       for pid, _, mk, _, ap, go, nc in rows if (c, pid) in best_club and ap > MIN_APPS]
leg_ovr = H.fit([x for x, _ in _tr], [y for _, y in _tr])
league_index = []
for lid in ENABLED:
    kname, country, flag = LEAGUES[lid]
    mem = membership[membership.competition_id == lid]
    if lid in PICKED:
        # 리그 데이터가 최근 시즌뿐인 팀(잘츠부르크 등)도 유럽 대항전 기록이 있는 시즌까지 전부
        mem = ps[ps.club_id.isin(PICKED[lid]) & (ps.season >= 2013)][["club_id", "season"]].drop_duplicates()
    elif lid not in ALL_TEAMS:
        mem = mem[mem.club_id.isin(ucl_clubs | UCL_EXTRA)]
    sub = ps.merge(mem[["club_id", "season"]], on=["club_id", "season"])
    if sub.empty:
        continue
    ts, teams, players, imgs, cm = {}, {}, {}, {}, {}
    for (cid, season), grp in sub.groupby(["club_id", "season"]):
        grp = grp[[club_total(int(cid), int(p))[0] > MIN_APPS for p in grp.player_id]]
        has_gk = (grp["mask"] & 1).any()
        if len(grp) < 11 or not has_gk:  # 데이터가 부실한 팀-시즌 제외
            continue
        rows = []
        for r in grp.sort_values("ovr", ascending=False).itertuples():
            rows.append([int(r.player_id), int(r.ovr), int(r.mask), int(r.apps), int(r.goals), int(r.assists)])
            players[str(int(r.player_id))] = names.get(r.player_id, str(r.player_id))
            cm.setdefault(str(int(cid)), {})[str(int(r.player_id))] = club_mask[(int(cid), int(r.player_id))]
            if int(r.player_id) in images:
                imgs[str(int(r.player_id))] = images[int(r.player_id)]
        ts.setdefault(str(int(cid)), {})[str(int(season))] = rows
        teams[str(int(cid))] = club_names.get(cid, str(cid))
    if not ts:
        continue
    # 역대 선수: h[팀] = [[pid, ovr, 포지션, 출전, 골, [시작, 끝, 시작, 끝…]], …] (프론트에서 시즌별로 펼침)
    h = {}
    for cid in teams:
        for pid, name, mk, rng, *_rest in hist.get(int(cid), []):
            ap, go = club_total(int(cid), pid)
            dmask = club_mask.get((int(cid), pid))
            mk = dmask or mk
            if ap <= MIN_APPS or not mk or max(y for r in rng for y in r) < FIRST_SEASON:
                continue
            o = best_club.get((int(cid), pid))
            if o is None:
                o = int(np.clip(round(leg_ovr(leg_x(int(cid), mk, _rest[0], _rest[1], _rest[2]))), 55, 93))
            h.setdefault(cid, []).append([pid, o, mk, ap, go, [y for r in sorted(rng) for y in r]])
            players.setdefault(str(pid), name)
            if pid in images:
                imgs[str(pid)] = images[pid]
    seasons = sorted({int(s) for t in ts.values() for s in t})
    with open(os.path.join(OUT, "leagues", f"{lid}.json"), "w", encoding="utf-8") as f:
        json.dump({"teams": teams, "players": players, "img": imgs, "ts": ts, "cm": cm, "h": h}, f, ensure_ascii=False, separators=(",", ":"))
    league_index.append({"id": lid, "name": kname, "country": country, "flag": flag,
                         "teams": len(ts), "seasons": [seasons[0], seasons[-1]], "calendar": lid in CALENDAR,
                         **({"group": "etc"} if lid in PICKED else {})})
    print(f"{lid:5} {kname:16} teams={len(ts):3} legends={sum(map(len, h.values()))} seasons={seasons[0]}-{seasons[-1]}")

with open(os.path.join(OUT, "leagues.json"), "w", encoding="utf-8") as f:
    json.dump(league_index, f, ensure_ascii=False, indent=1)

# 7) 국가대표(서버4): 성인 A매치 경력이 있는 역대 선수를 나라로 묶음. 선수당 한 줄
#    [pid, 최고 OVR, 주 포지션, 클럽 통산 출전, 골, 도움] 을 시즌 키 아래에 둠 → 프론트의 서버3(올타임) 로직을 그대로 씀 (팀 = 나라)
#    1) 리그 데이터(31개 리그, 2013~)의 선수  2) 위키백과의 전 세계·역대 선수 (scripts/fetch_world_players.py)
allm = membership[["club_id", "season"]].drop_duplicates()
cal_cs = set(map(tuple, membership[membership.competition_id.isin(CALENDAR)][["club_id", "season"]].values.tolist()))
cs_league = {(int(c), int(se)): comp for comp, se, c in membership[["competition_id", "season", "club_id"]].values}
cp = ps.merge(allm, on=["club_id", "season"])
cp = cp[cp.player_id.isin(career_mask.index)]
best = cp.sort_values(["ovr", "season"], ascending=[False, False]).drop_duplicates("player_id").set_index("player_id")
tot = cp.groupby("player_id")[["apps", "goals", "assists"]].sum()
cit = _pinfo.set_index("player_id").country_of_citizenship.dropna().map(lambda c: ALIASES.get(c, c)).to_dict()
world = json.load(open(os.path.join(RAW, "wiki_world.json")))
wclubs = world["clubs"]   # 문서 제목 → [나라, 리그]
# 다른 표기·옛 이름까지 맞춰 보기 위한 나라 이름들
WIKI_NAME = {"Korea, South": "South Korea", "Korea, North": "North Korea", "Türkiye": "Turkey", "Cote d'Ivoire": "Ivory Coast",
             "Ireland": "Republic of Ireland", "Bosnia-Herzegovina": "Bosnia and Herzegovina", "Curacao": "Curaçao",
             "Hongkong": "Hong Kong", "The Gambia": "Gambia", "Macao": "Macau", "Southern Sudan": "South Sudan",
             "Brunei Darussalam": "Brunei"}


NAT_LOWER = {WIKI_NAME.get(c, c).lower() for c in NATIONS}


def nat_line(p, country, strict=False):
    """이 나라 A대표 줄 [출전|None, 골] (없으면 None)"""
    w = WIKI_NAME.get(country, country).lower()
    sr = [[re.sub(r"(?i)^(congo dr|democratic republic of (the )?congo)\b", "DR Congo", x[0]), *x[1:]] for x in H.senior(p["nat"])]
    # 이름이 그 나라로 시작하는 줄 먼저 (Niger ↔ Nigeria, Guinea ↔ Equatorial Guinea 구분)
    rows = [x for x in sr if (x[0].lower() + " ").startswith(w + " ")] or [x for x in sr if w in x[0].lower()]
    if country == "Germany" and rows:
        rows = [x for x in rows if "east germany" not in x[0].lower()]
    if not rows and len(p["country"]) == 1 and not strict:
        # "Turkish national football team", "Congo DR …" 처럼 표기가 다른 경우: 다른 나라 이름으로 시작하지 않는 A대표 줄
        rows = [x for x in sr if not any((x[0].lower() + " ").startswith(n + " ") for n in NAT_LOWER if n != w)]
    if not rows:
        return None
    r = max(rows, key=lambda x: x[1] or 0)
    return [r[1], r[2] or 0]


def pick_country(p):
    """실제로 뛴 A대표팀 나라와 [출전, 골]. A매치 출전이 0 이면 None"""
    cand = []
    for c in p["country"]:
        c = ALIASES.get(c, c)
        ln = nat_line(p, c)
        if ln and ln[0] == 0:
            continue
        cand.append((c, ln))
    if not cand:
        return None
    return max(cand, key=lambda x: ((x[1] or [0])[0] or 0, cit.get(p["tm"]) == x[0], x[0]))


def land_of(title):
    """클럽 → 리그가 속한 나라 (한글 표기)"""
    v = wclubs.get(title)
    if not v or not v[0]:
        return None
    c, lg_ = v
    if c == "United Kingdom":
        x = lg_ or ""
        c = ("Scotland" if re.search("Scot|Highland|Lowland", x) else "Wales" if re.search("Cymru|Wales|Welsh", x)
             else "Northern Ireland" if re.search("NIFL|Northern Ireland|Irish", x) else "England")
    return LANDS.get(c) or NATIONS.get(ALIASES.get(c, c)) or unknown_land.append(c)


unknown_land = []
sub_pos = {int(p): TM_TO_POS.get(s_) for p, s_ in zip(_tmpos.player_id, _tmpos.sub_position)}
# 클럽 수준: 데이터에 있는 선수들이 거쳐 간 클럽·그 나라의 평균 OVR (옛날·하위 리그 선수 OVR 추정용)
_by = {}
for p in world["players"]:
    if p["tm"] in best.index:
        for c in p["clubs"]:
            if c[2]:
                _by.setdefault(c[2], []).append(int(best.ovr[p["tm"]]))
_land = {}
for t_, v in _by.items():
    if wclubs.get(t_):
        _land.setdefault(wclubs[t_][0], []).extend(v)
_all = float(best.ovr.mean())
land_lv = {k: (sum(v) + _all * 5) / (len(v) + 5) for k, v in _land.items()}


def club_lv(t_):
    base = land_lv.get((wclubs.get(t_) or [None])[0], _all - 8)
    v = _by.get(t_, [])
    return (sum(v) + base * 4) / (len(v) + 4)


def world_x(p, caps, goals):
    cl = [(c[4] or 0, club_lv(c[2])) for c in p["clubs"] if c[2]] or [(0, _all - 8)]
    top = max(v for _, v in cl)
    wsum = sum(a_ + 5 for a_, _ in cl)
    return [np.log1p(caps), goals / (caps + 10), top, sum((a_ + 5) * v for a_, v in cl) / wsum, np.log1p(sum(a_ for a_, _ in cl))]


# 위키백과 분류에서 빠진 대표 선수 보충 (scripts/fetch_missing_internationals.py): 정보 상자의 A대표 줄로 나라를 정함
_xf = os.path.join(RAW, "wiki_extra.json")
for p in json.load(open(_xf)) if os.path.exists(_xf) else []:
    cs = [(ln[0] or 0, c) for c in NATIONS for ln in [nat_line({**p, "country": [c]}, c, strict=True)]
          if ln and any((x[0].lower() + " ").startswith(WIKI_NAME.get(c, c).lower() + " ") for x in H.senior(p["nat"]))]
    if cs:
        world["players"].append({**p, "country": [max(cs)[1]]})

picked = [(p, *pc) for p in world["players"] for pc in [pick_country(p)] if pc]
_tr = [(world_x(p, (ln or [0, 0])[0] or 0, (ln or [0, 0])[1]), int(best.ovr[p["tm"]])) for p, _, ln in picked if p["tm"] in best.index]
world_ovr = H.fit([x for x, _ in _tr], [y for _, y in _tr])

# 대표 대회(월드컵·네이션스컵 등)에 실제로 출전한 선수 (위키백과 문서가 없는 선수 보충)
_ntg = set(rd("games", ["game_id", "competition_id"]).query("competition_id in @NT_COMPS").game_id)
_ntl = rd("game_lineups", ["game_id", "player_id", "type"])
nt_played = set(_ntl[_ntl.game_id.isin(_ntg) & (_ntl.type == "starting_lineup")].player_id)
nt_played |= set(apps[apps.game_id.isin(_ntg) & (apps.minutes_played > 0)].player_id)

entries = {}   # pid → dict
for p, country, ln in picked:
    tm_ = p["tm"]
    pid = tm_ or 10**9 + int(p["q"][1:])
    if pid in entries:
        continue
    cl = [c for c in p["clubs"] if c[3]]
    if not cl:
        continue
    ends = [H.spell_end(c[0], c[1], p["born"]) for c in cl]
    if max(ends) <= FIRST_SEASON:
        continue
    e_ = {"c": country, "name": p["name"], "intl": ln if ln and ln[0] else None, "modern": max(ends) >= 2014}
    if tm_ in best.index:
        e_["tm"] = tm_
    else:
        mk = (1 << POS.index(sub_pos[tm_])) if sub_pos.get(tm_) else H.pos_mask(p["pos"])
        if not mk:
            continue
        # 카드에 보여줄 팀: 가장 많이 뛴 팀 (아직 뛰는 선수면 지금 팀)
        i_ = max(range(len(cl)), key=lambda k: (ends[k] > FIRST_SEASON, (cl[k][1] is None and cl[k][0] >= 2015), cl[k][4] or 0))
        main = cl[i_]
        e_.update(ovr=int(np.clip(round(world_ovr(world_x(p, (ln or [0, 0])[0] or 0, (ln or [0, 0])[1]))), 45, 92)), mask=mk,
                  apps=sum(c[4] or 0 for c in cl), goals=sum(c[5] or 0 for c in cl), season=main[0],
                  club=main[3], land=land_of(main[2]), span=f"{main[0]}~{'' if main[1] is None and main[0] >= 2008 else ends[i_]}")
    entries[pid] = e_
wiki_tm = {p["tm"] for p in world["players"] if p["tm"]}
for pid in nt_played:
    if pid not in entries and pid not in wiki_tm and pid in best.index and pid in cit:
        entries[int(pid)] = {"c": cit[pid], "name": names.get(pid, str(pid)), "intl": None, "modern": True, "tm": int(pid)}

nts, nteams, nflags, nplayers, nimgs, nclub, ncal, nintl, nspan, nland = {}, {}, {}, {}, {}, {}, {}, {}, {}, {}
lands, clubidx = {}, {}
modern = set()
MIN_CAPS = 10   # A매치 출전이 이 수 이상인 선수만 (횟수를 모르는 선수도 뺌)
for pid, e_ in entries.items():
    if not e_["intl"] or e_["intl"][0] < MIN_CAPS:
        continue
    k = str(pid)
    if "tm" in e_:
        b, t = best.loc[pid], tot.loc[pid]
        comp = cs_league.get((int(b.club_id), int(b.season)))
        row = [pid, int(b.ovr), int(career_mask[pid]), int(t.apps), int(t.goals), int(t.assists)]
        season, cname = int(b.season), club_names.get(b.club_id, "")
        ld = (LEAGUES[comp][1], LEAGUES[comp][2]) if comp else None
        e_["name"] = names.get(pid, e_["name"])
        if (int(b.club_id), int(b.season)) in cal_cs:
            ncal[k] = 1
    else:
        row = [pid, e_["ovr"], e_["mask"], e_["apps"], e_["goals"], 0]
        season, cname, ld = e_["season"], e_["club"], e_["land"]
        a_, b_ = e_["span"].split("~")
        nspan[k] = a_ if a_ == b_ else e_["span"]
    nts.setdefault(e_["c"], {}).setdefault(str(season), []).append(row)
    nplayers[k] = e_["name"]
    nclub[k] = clubidx.setdefault(cname, len(clubidx))
    if ld:
        nland[k] = lands.setdefault(f"{ld[1]} {ld[0]}".strip(), len(lands))
    if e_["modern"]:
        modern.add(k)
    if e_["intl"]:
        nintl[k] = e_["intl"]
    if pid in images:
        nimgs[k] = images[pid]
# 월드컵 본선에 나간 적이 없거나 FIFA 랭킹 100위 밖이거나 선수가 11명 미만인 나라는 뺌. 11명을 채울 수 있는 포메이션이 하나라도 있는지는 게임에서 확인
for country in [c for c, ss in nts.items() if sum(len(v) for v in ss.values()) < 11 or c not in WORLD_CUP - OUT_OF_TOP100]:
    del nts[country]
for country in nts:
    nteams[country], nflags[country] = NATIONS[country]
keep = {str(r[0]) for ss in nts.values() for rows in ss.values() for r in rows}


def kp(d):
    return {k: v for k, v in d.items() if k in keep}


with open(os.path.join(OUT, "nations.json"), "w", encoding="utf-8") as f:
    json.dump({"teams": nteams, "flags": nflags, "confed": {c: CONFED[c] for c in nts if c in CONFED},
               "clubs": list(clubidx), "club": kp(nclub), "lands": list(lands), "clubIn": kp(nland), "span": kp(nspan),
               "cal": kp(ncal), "intl": kp(nintl), "players": kp(nplayers), "img": kp(nimgs), "ts": nts},
              f, ensure_ascii=False, separators=(",", ":"))
print(f"nations: {len(nts)} countries, {len(keep)} players, modern {len(modern & keep)}, with land {len(kp(nland))}, caps known {len(kp(nintl))}")
print("unknown lands:", pd.Series(unknown_land).value_counts().head(60).to_dict())

# 검증용 샘플
chk = ps.assign(name=ps.player_id.map(names))
for n, s in [("Lionel Messi", 2014), ("Joshua Kimmich", 2020), ("Kevin De Bruyne", 2019),
             ("Virgil van Dijk", 2019), ("Harry Kane", 2017), ("Jordan Henderson", 2015),
             ("Kylian Mbappé", 2023), ("Erling Haaland", 2023), ("Kim Min-jae", 2023),
             ("Heung-min Son", 2021), ("Jamie Vardy", 2015), ("Ashley Young", 2014)]:
    r = chk[(chk.name == n) & (chk.season == s)]
    print(n, s, r[["value", "ovr"]].values.tolist())
