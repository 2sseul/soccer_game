// 서버2 (원클럽): 팀은 처음 한 번만 랜덤, 이후 라운드마다 그 팀의 시즌만 랜덤
import { acceptMask, formationById, FORMATIONS } from './positions.js';
import { makePick, openSlots, pickLeagueTeam, squadOf, usedPids } from './draft.js';
import { MODERN, seasonLabel } from './data.js';

const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];

// 뽑아 둔 클럽이 지금 데이터에 있는지 (리그·팀 구성이 바뀌면 예전에 뽑은 클럽이 없을 수 있음)
export const clubExists = (all, club) => all.some((l) => l.meta.id === club.league && l.data.ts[club.teamId]);

// 챔피언스리그(옛 유러피언컵 포함) 우승 경험이 있는 클럽: 서버3에서 CHAMP_W 배 더 자주 나옴
const CHAMP_W = 3;
const CHAMPIONS = new Set([
  '418', '131', '5', '46', '506', '27', '16', '41', // 레알, 바르사, 밀란, 인터, 유벤투스, 뮌헨, 도르트문트, 함부르크
  '31', '985', '631', '281', '703', '405', // 리버풀, 맨유, 첼시, 맨시티, 노팅엄, 빌라
  '610', '234', '383', '294', '720', '371', '244', '583', // 아약스, 페예노르트, PSV, 벤피카, 포르투, 셀틱, 마르세유, PSG
]);

// 월드컵 16강(또는 그에 해당하는 단계) 이상에 오른 적이 있는 나라(1930~2026): 서버4에서 WC16_W 배 더 자주 나옴
//   16강전이 없던 대회는 조별리그(1라운드)를 통과한 나라. 전신 포함: 서독·동독, 소련, 체코슬로바키아, 유고슬라비아
const WC16_W = 3;
const WC16 = new Set([
  'Germany', 'Italy', 'France', 'Spain', 'England', 'Netherlands', 'Portugal', 'Belgium', 'Croatia', 'Sweden', 'Denmark', 'Switzerland',
  'Poland', 'Czech Republic', 'Slovakia', 'Russia', 'Ukraine', 'Romania', 'Bulgaria', 'Hungary', 'Austria', 'Serbia', 'Ireland',
  'Northern Ireland', 'Wales', 'Norway', 'Türkiye', 'Greece',
  'Brazil', 'Argentina', 'Uruguay', 'Chile', 'Colombia', 'Paraguay', 'Peru', 'Ecuador',
  'Mexico', 'United States', 'Costa Rica', 'Cuba', 'Canada',
  'Cameroon', 'Nigeria', 'Senegal', 'Ghana', 'Morocco', 'Algeria', 'Egypt',
  'Korea, South', 'Korea, North', 'Japan', 'Australia', 'Saudi Arabia',
]);
// 서버3·4에서 그 팀(나라)이 다른 팀보다 몇 배 자주 나올지
const teamWeight = (tid) => (CHAMPIONS.has(tid) ? CHAMP_W : WC16.has(tid) ? WC16_W : 1);
const weightedRand = (tids) => {
  let r = Math.random() * tids.reduce((a, t) => a + teamWeight(t), 0);
  return tids.find((t) => (r -= teamWeight(t)) < 0) || tids[tids.length - 1];
};

export const clubKey = (c) => `${c.league}:${c.teamId}`;

// 그 클럽에서 뛴 모든 선수: pid → 모든 시즌 포지션 합집합
// legend(서버3): 시즌 합집합 대신 그 클럽 전체 기간의 주 포지션
export function clubPool(league, teamId, legend = false) {
  const pool = new Map();
  for (const rows of Object.values(league.ts[teamId] || {})) {
    for (const [pid, , mask] of rows) pool.set(pid, (pool.get(pid) || 0) | mask);
  }
  if (legend) for (const [pid, , mask] of league.h?.[teamId] || []) pool.set(pid, mask);
  const cm = legend && league.cm?.[teamId];
  if (cm) for (const pid of pool.keys()) if (cm[pid]) pool.set(pid, cm[pid]);
  return pool;
}

// slots 를 서로 다른 선수로 전부 채울 수 있는지 (이분 매칭)
export function canFill(slots, pool, exclude) {
  if (!slots.length) return true;
  const players = [];
  for (const [pid, mask] of pool) if (!exclude.has(pid)) players.push(mask);
  const masks = slots.map((s) => acceptMask(s.pos));
  const owner = new Array(players.length).fill(-1); // 선수 → 슬롯
  const assign = (si, seen) => {
    for (let pi = 0; pi < players.length; pi++) {
      if (!(players[pi] & masks[si]) || seen[pi]) continue;
      seen[pi] = true;
      if (owner[pi] === -1 || assign(owner[pi], seen)) {
        owner[pi] = si;
        return true;
      }
    }
    return false;
  };
  for (let si = 0; si < slots.length; si++) if (!assign(si, new Array(players.length).fill(false))) return false;
  return true;
}

// 이 선수를 넣어도 남은 자리를 끝까지 채울 수 있는 자리들
export function feasibleSlots(player, formation, picks, pool) {
  const used = usedPids(picks);
  if (used.has(player.pid)) return [];
  const open = openSlots(formation, picks);
  const exclude = new Set(used).add(player.pid);
  return open.filter((s) => acceptMask(s.pos) & player.mask && canFill(open.filter((o) => o !== s), pool, exclude));
}

// 고를 수 있는 포메이션: 11명을 다 채울 수 있고,
// 데이터에 minPerPos 가 있으면(국가대표) 포메이션의 모든 포지션에 그 포지션 선수가 minPerPos 명 이상
function formationOk(f, pool, minPerPos) {
  if (minPerPos) {
    for (const pos of new Set(f.slots.map((s) => s.pos))) {
      const m = acceptMask(pos);
      let n = 0;
      for (const mask of pool.values()) if (mask & m) n++;
      if (n < minPerPos) return false;
    }
  }
  return canFill(f.slots, pool, new Set());
}

export const allowedFormations = (league, teamId, legend = false) => {
  const pool = clubPool(league, teamId, legend);
  return FORMATIONS.filter((f) => formationOk(f, pool, league.minPerPos)).map((f) => f.id);
};

// ───────── 서버4: 대륙별 쿼터 ─────────
// 실제 월드컵 비율 (2022년 32개국 기준). 아시아는 데이터상 뽑을 수 있는 나라가 4개라 4
export const CONFED_QUOTA = {
  32: { UEFA: 13, CAF: 5, CONMEBOL: 5, AFC: 4, CONCACAF: 4, OFC: 1 },
  16: { UEFA: 7, CAF: 3, CONMEBOL: 2, AFC: 2, CONCACAF: 2 },
  8: { UEFA: 4, CAF: 1, CONMEBOL: 1, AFC: 1, CONCACAF: 1 },
  4: { UEFA: 2, CAF: 1, CONMEBOL: 1 },
};
export const CONFED_NAME = { UEFA: '유럽', CAF: '아프리카', AFC: '아시아', CONMEBOL: '남미', CONCACAF: '북중미', OFC: '오세아니아' };

// 남은 쿼터: 대회 규모 쿼터 - 이미 만든 나라 (예전에 만든 팀은 confedMap 으로 대륙을 찾음)
export function remainingQuota(size, madeTeams, confedMap = {}) {
  const q = { ...(CONFED_QUOTA[size] || CONFED_QUOTA[32]) };
  for (const t of madeTeams) {
    const c = t.club?.confed || confedMap[t.club?.teamId];
    if (c && q[c] !== undefined) q[c]--;
  }
  return q;
}

// 리그 랜덤(같은 확률, 작은 리그들은 하나로 묶음) → 팀 랜덤. 이미 만든 팀과, 11명을 다 채울 수 없는 팀은 제외
// quota(서버4): 남은 쿼터가 있는 대륙 중 남은 수만큼의 확률로 대륙을 먼저 뽑고 → 그 대륙 나라 중 랜덤
// formation 이 없으면(팀 먼저 → 포메이션은 나중) 어느 포메이션이든 하나라도 채울 수 있으면 OK
export function rollClub(all, formation, excludedKeys, legend = false, quota = null) {
  const fillable = (data, tid) => {
    const pool = clubPool(data, tid, legend);
    return formation
      ? formationOk(formation, pool, data.minPerPos)
      : FORMATIONS.some((f) => formationOk(f, pool, data.minPerPos));
  };
  const leagues = all
    .map(({ meta, data }) => ({
      meta,
      data,
      teams: Object.keys(data.ts).filter((tid) => !excludedKeys.has(`${meta.id}:${tid}`) && fillable(data, tid)),
    }))
    .filter((l) => l.teams.length);
  if (!leagues.length) return null;
  const picked = pickLeagueTeam(leagues, legend ? teamWeight : undefined);
  const { meta, data, teams } = picked.league;
  let { teamId } = picked;
  if (quota && data.confed) {
    const byConf = {};
    for (const tid of teams) {
      const c = data.confed[tid];
      if ((quota[c] || 0) > 0) (byConf[c] ??= []).push(tid);
    }
    const confs = Object.keys(byConf);
    if (confs.length) {
      let r = Math.random() * confs.reduce((a, c) => a + quota[c], 0);
      const conf = confs.find((c) => (r -= quota[c]) <= 0) || confs[confs.length - 1];
      teamId = weightedRand(byConf[conf]);
    }
  }
  return {
    league: meta.id,
    leagueName: meta.name,
    flag: data.flags?.[teamId] || meta.flag,
    calendar: !!meta.calendar,
    teamId,
    teamName: data.teams[teamId],
    ...(data.confed?.[teamId] ? { confed: data.confed[teamId] } : {}),
  };
}

// 그 클럽의 시즌 중, 배치 가능한 선수가 있는 시즌만 랜덤
export function rollClubSeason(league, club, formation, picks) {
  const pool = clubPool(league, club.teamId);
  const seasons = Object.keys(league.ts[club.teamId] || {}).filter((season) =>
    squadOf(league, { teamId: club.teamId, season }).some((p) => feasibleSlots(p, formation, picks, pool).length),
  );
  if (!seasons.length) return null;
  const season = Number(rand(seasons));
  return { ...club, season, seasonLabel: seasonLabel(season, club.calendar) };
}

export const clubSeasonLabels = (league, club) =>
  Object.keys(league.ts[club.teamId] || {})
    .map(Number)
    .sort((a, b) => a - b)
    .map((s) => seasonLabel(s, club.calendar));

// 테스트용 자동 생성
export function autoDraftClub(all, excludedKeys, base) {
  const club = base?.club || rollClub(all, base?.formation ? formationById(base.formation) : null, excludedKeys);
  if (!club) return null;
  const league = all.find((l) => l.meta.id === club.league).data;
  const formation = formationById(base?.formation || rand(allowedFormations(league, club.teamId)));
  const pool = clubPool(league, club.teamId);
  const picks = { ...(base?.picks || {}) };
  let guard = 0;
  while (openSlots(formation, picks).length && guard++ < 100) {
    const roll = rollClubSeason(league, club, formation, picks);
    if (!roll) break;
    const cands = squadOf(league, roll).filter((p) => feasibleSlots(p, formation, picks, pool).length);
    const p = rand(cands.slice(0, 5));
    picks[rand(feasibleSlots(p, formation, picks, pool)).id] = makePick(p, roll);
  }
  return { formation: formation.id, club, picks };
}

// ───────── 서버3 (올타임 슬롯): 시즌 없이 클럽 역대 선수 ─────────

// 클럽 역대 선수: 포지션은 그 클럽 전체 기간의 주 포지션(최대 3개), OVR은 그 클럽에서의 최고 시즌 기준, 기록은 통산
export function legendPlayers(league, teamId) {
  const out = new Map();
  const cm = league.cm?.[teamId] || {};
  for (const [season, rows] of Object.entries(league.ts[teamId] || {})) {
    for (const [pid, ovr, mask, apps, goals, assists] of rows) {
      if (assists === null) continue; // 펼친 역대 선수 행은 아래에서 한 번에
      const cur = out.get(pid);
      if (!cur) {
        out.set(pid, {
          pid, name: league.players[pid] || String(pid), img: league.img?.[pid] || null,
          ovr, mask, apps, goals, assists, season: Number(season),
          club: (league.clubs ? league.clubs[league.club?.[pid]] : league.club?.[pid]) || null, // 국가대표: 최고 시즌의 소속 클럽
          land: league.lands?.[league.clubIn?.[pid]] || null, // 국가대표: 그 클럽 리그의 나라 ("🇪🇸 스페인")
          span: league.span?.[pid] || null, // 옛날 선수: 그 팀에서 뛴 기간 ("1999~2007")
          ...(league.intl ? { intl: league.intl[pid] || null } : {}), // 국가대표: [A매치 출전, 골]
        });
        continue;
      }
      cur.mask |= mask;
      cur.apps += apps;
      cur.goals += goals;
      cur.assists += assists;
      if (ovr > cur.ovr) {
        cur.ovr = ovr;
        cur.season = Number(season);
      }
    }
  }
  // 역대 선수: 그 클럽 통산 기록과 뛴 기간
  for (const [pid, ovr, mask, apps, goals, yrs] of league.h?.[teamId] || []) {
    const cur = out.get(pid);
    const end = yrs[yrs.length - 1] + 1;
    const p = {
      pid, name: league.players[pid] || String(pid), img: league.img?.[pid] || null, ovr, mask, apps, goals, assists: null,
      season: yrs[0], club: null, land: null, span: `${yrs[0]}~${end > 2025 ? '' : end}`,
    };
    if (!cur) out.set(pid, p);
    else if (yrs[0] < MODERN || apps > cur.apps) Object.assign(cur, { apps, goals, assists: null });
  }
  for (const p of out.values()) if (cm[p.pid]) p.mask = cm[p.pid];
  return out;
}

const shuffle = (a) => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

// 빈 자리마다 서로 다른 선수를 랜덤으로 배정 (남은 자리를 모두 채우는 조합만)
// 반환: { slotId: pick } 또는 null
export function rollLegendCandidates(league, club, formation, picks) {
  const players = legendPlayers(league, club.teamId);
  const used = usedPids(picks);
  const cand = shuffle([...players.values()].filter((p) => !used.has(p.pid))); // 모든 선수가 같은 확률
  const open = shuffle(openSlots(formation, picks));
  const masks = open.map((s) => acceptMask(s.pos));
  const owner = new Array(cand.length).fill(-1); // 선수 → 자리
  const slotOf = new Array(open.length).fill(-1); // 자리 → 선수
  const assign = (si, seen) => {
    for (let pi = 0; pi < cand.length; pi++) {
      if (!(cand[pi].mask & masks[si]) || seen[pi]) continue;
      seen[pi] = true;
      if (owner[pi] === -1 || assign(owner[pi], seen)) {
        owner[pi] = si;
        slotOf[si] = pi;
        return true;
      }
    }
    return false;
  };
  for (let si = 0; si < open.length; si++) if (!assign(si, new Array(cand.length).fill(false))) return null;
  const out = {};
  open.forEach((slot, si) => {
    const p = cand[slotOf[si]];
    out[slot.id] = makePick(p, {
      ...club,
      teamName: p.club || club.teamName,
      season: p.season,
      seasonLabel: p.span || seasonLabel(p.season, club.calendar || !!league.cal?.[p.pid]),
    });
  });
  return out;
}

// 테스트용 자동 생성 (서버3)
export function autoDraftLegend(all, excludedKeys, base, quota = null) {
  const club = base?.club || rollClub(all, base?.formation ? formationById(base.formation) : null, excludedKeys, true, quota);
  if (!club) return null;
  const league = all.find((l) => l.meta.id === club.league).data;
  const formation = formationById(base?.formation || rand(allowedFormations(league, club.teamId, true)));
  const picks = { ...(base?.picks || {}) };
  while (openSlots(formation, picks).length) {
    const c = rollLegendCandidates(league, club, formation, picks);
    if (!c) break;
    const best = Object.entries(c).sort((a, b) => b[1].ovr - a[1].ovr)[Math.floor(Math.random() * 2)] || Object.entries(c)[0];
    picks[best[0]] = best[1];
  }
  return { formation: formation.id, club, picks };
}
