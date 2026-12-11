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
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(__file__))
from nations_ko import ALIASES, CONFED, NATIONS  # noqa: E402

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
    seasons = sorted({int(s) for t in ts.values() for s in t})
    with open(os.path.join(OUT, "leagues", f"{lid}.json"), "w", encoding="utf-8") as f:
        json.dump({"teams": teams, "players": players, "img": imgs, "ts": ts, "cm": cm}, f, ensure_ascii=False, separators=(",", ":"))
    league_index.append({"id": lid, "name": kname, "country": country, "flag": flag,
                         "teams": len(ts), "seasons": [seasons[0], seasons[-1]], "calendar": lid in CALENDAR,
                         **({"group": "etc"} if lid in PICKED else {})})
    print(f"{lid:5} {kname:16} teams={len(ts):3} seasons={seasons[0]}-{seasons[-1]}")

with open(os.path.join(OUT, "leagues.json"), "w", encoding="utf-8") as f:
    json.dump(league_index, f, ensure_ascii=False, indent=1)

# 7) 국가대표(서버4): 31개 리그 전체 선수를 국적으로 묶음. 선수당 한 줄
#    [pid, 최고 OVR, 경력 주 포지션, 클럽 통산 출전, 골, 도움] 을 최고 시즌 키 아래에 둠
#    → 프론트의 서버3(올타임) 로직을 그대로 씀 (팀 = 나라)
allm = membership[["club_id", "season"]].drop_duplicates()
# 단일 연도 시즌 리그(K리그 등)에서 뛴 클럽-시즌: 시즌 표기를 "2025" 처럼
cal_cs = set(map(tuple, membership[membership.competition_id.isin(CALENDAR)][["club_id", "season"]].values.tolist()))
cp = ps.merge(allm, on=["club_id", "season"])
cp = cp[cp.player_id.isin(career_mask.index)]
cit = _pinfo.set_index("player_id").country_of_citizenship.dropna().map(lambda c: ALIASES.get(c, c))
cp = cp[cp.player_id.isin(cit.index)]
# 성인 A대표 경력이 있는 선수만 (연령별 대표만 뛴 선수는 제외)
#   1) 영어 위키백과 "<나라> men's international footballers" 분류 (scripts/fetch_internationals.py)
#      → 나라도 이걸로 정함 (실제로 뛴 대표팀. 두 나라 이상이면 국적과 같은 쪽)
#   2) 2024~26 성인 대표팀 대회(월드컵·아시안컵 등) 출전 명단 → 나라는 국적
#   Transfermarkt 의 A매치 수(international_caps)는 연령별 대표 경기 수가 섞여 있어서 쓰지 않음
_wi = pd.read_csv(os.path.join(RAW, "wiki_internationals.csv"))
_wi = _wi.assign(country=_wi.country.map(lambda c: ALIASES.get(c, c)))
nt_country = {}
for pid, grp in _wi.groupby("tm_id"):
    cs = list(grp.country)
    nt_country[int(pid)] = cit.get(pid) if cit.get(pid) in cs else sorted(cs)[0]
_ntg = set(rd("games", ["game_id", "competition_id"]).query("competition_id in @NT_COMPS").game_id)
_ntl = rd("game_lineups", ["game_id", "player_id"])
for pid in set(_ntl[_ntl.game_id.isin(_ntg)].player_id):
    if int(pid) not in nt_country and pid in cit.index:
        nt_country[int(pid)] = cit[pid]
cit = pd.Series(nt_country)
cp = cp[cp.player_id.isin(cit.index)]
best = cp.sort_values(["ovr", "season"], ascending=[False, False]).drop_duplicates("player_id").set_index("player_id")
tot = cp.groupby("player_id")[["apps", "goals", "assists"]].sum()
nts, nteams, nflags, nplayers, nimgs, nbest, ncal, nw = {}, {}, {}, {}, {}, {}, {}, {}
# 상위 리그 가중치: 최고 시즌을 보낸 리그 기준으로 후보에 더 자주 나옴 (5대 리그 4배, 그다음 4개 리그 2배)
TIER_W = {"GB1": 4, "ES1": 4, "L1": 4, "IT1": 4, "FR1": 4, "NL1": 2, "PO1": 2, "BE1": 2, "TR1": 2}
cs_league = {(int(c), int(se)): comp for comp, se, c in membership[["competition_id", "season", "club_id"]].values}
for pid, b in best.iterrows():
    country = cit[pid]
    t = tot.loc[pid]
    row = [int(pid), int(b.ovr), int(career_mask[pid]), int(t.apps), int(t.goals), int(t.assists)]
    nts.setdefault(country, {}).setdefault(str(int(b.season)), []).append(row)
    nplayers[str(int(pid))] = names.get(pid, str(pid))
    nbest[str(int(pid))] = club_names.get(b.club_id, "")
    if (int(b.club_id), int(b.season)) in cal_cs:
        ncal[str(int(pid))] = 1
    w = TIER_W.get(cs_league.get((int(b.club_id), int(b.season))), 1)
    if w != 1:
        nw[str(int(pid))] = w
    if int(pid) in images:
        nimgs[str(int(pid))] = images[int(pid)]
# 선수가 11명 미만인 나라는 뺌. 포지션별 인원 조건은 게임에서 포메이션마다 확인
#   (포메이션의 어떤 포지션이든 그 포지션 선수가 MIN_PER_POS 명 미만이면 그 포메이션은 못 고름)
MIN_PER_POS = 3
for country in [c for c, ss in nts.items() if sum(len(v) for v in ss.values()) < 11]:
    del nts[country]
for country in nts:
    kname, flag = NATIONS.get(country, (country, "🏳️"))
    nteams[country], nflags[country] = kname, flag
keep = {str(r[0]) for ss in nts.values() for rows in ss.values() for r in rows}
# A매치 출전·골: Transfermarkt 값, 없으면(주로 은퇴 선수) 위키백과 infobox 의 A대표 줄 (fetch_intl_stats.py)
# 도움은 공개 데이터에 없음
nintl = {}
_pl = rd("players", ["player_id", "international_caps", "international_goals"]).dropna(subset=["international_caps"])
for pid, c, g in _pl.values:
    if c > 0:
        nintl[str(int(pid))] = [int(c), int(g or 0)]
_ws = os.path.join(RAW, "wiki_intl_stats.csv")
if os.path.exists(_ws):
    for pid, c, g in pd.read_csv(_ws).values:
        nintl.setdefault(str(int(pid)), [int(c), int(g)])
print(f"nations: A-match stats for {sum(k in nintl for k in keep)}/{len(keep)} players")
with open(os.path.join(OUT, "nations.json"), "w", encoding="utf-8") as f:
    json.dump({"minPerPos": MIN_PER_POS, "teams": nteams, "flags": nflags,
               "confed": {c: CONFED[c] for c in nts if c in CONFED}, "club": {k: v for k, v in nbest.items() if k in keep},
               "cal": {k: v for k, v in ncal.items() if k in keep},
               "w": {k: v for k, v in nw.items() if k in keep},
               "intl": {k: v for k, v in nintl.items() if k in keep},
               "players": {k: v for k, v in nplayers.items() if k in keep},
               "img": {k: v for k, v in nimgs.items() if k in keep}, "ts": nts},
              f, ensure_ascii=False, separators=(",", ":"))
print(f"nations: {len(nts)} countries, {len(keep)} players, unmapped: {[c for c in nts if c not in NATIONS]}")

# 검증용 샘플
chk = ps.assign(name=ps.player_id.map(names))
for n, s in [("Lionel Messi", 2014), ("Joshua Kimmich", 2020), ("Kevin De Bruyne", 2019),
             ("Virgil van Dijk", 2019), ("Harry Kane", 2017), ("Jordan Henderson", 2015),
             ("Kylian Mbappé", 2023), ("Erling Haaland", 2023), ("Kim Min-jae", 2023),
             ("Heung-min Son", 2021), ("Jamie Vardy", 2015), ("Ashley Young", 2014)]:
    r = chk[(chk.name == n) & (chk.season == s)]
    print(n, s, r[["value", "ovr"]].values.tolist())
