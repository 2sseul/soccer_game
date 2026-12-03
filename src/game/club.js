// 서버2 (원클럽): 팀은 처음 한 번만 랜덤, 이후 라운드마다 그 팀의 시즌만 랜덤
import { acceptMask, formationById, FORMATIONS } from './positions.js';
import { makePick, openSlots, squadOf, usedPids } from './draft.js';
import { seasonLabel } from './data.js';

const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];

export const clubKey = (c) => `${c.league}:${c.teamId}`;

// 그 클럽에서 뛴 모든 선수: pid → 모든 시즌 포지션 합집합
export function clubPool(league, teamId) {
  const pool = new Map();
  for (const rows of Object.values(league.ts[teamId] || {})) {
    for (const [pid, , mask] of rows) pool.set(pid, (pool.get(pid) || 0) | mask);
  }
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

// 리그 랜덤(같은 확률) → 팀 랜덤. 이미 만든 팀과, 11명을 다 채울 수 없는 팀은 제외
export function rollClub(all, formation, excludedKeys) {
  const leagues = all
    .map(({ meta, data }) => ({
      meta,
      data,
      teams: Object.keys(data.ts).filter(
        (tid) => !excludedKeys.has(`${meta.id}:${tid}`) && canFill(formation.slots, clubPool(data, tid), new Set()),
      ),
    }))
    .filter((l) => l.teams.length);
  if (!leagues.length) return null;
  const { meta, data, teams } = rand(leagues);
  const teamId = rand(teams);
  return {
    league: meta.id,
    leagueName: meta.name,
    flag: meta.flag,
    calendar: !!meta.calendar,
    teamId,
    teamName: data.teams[teamId],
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
  const formation = formationById(base?.formation || rand(FORMATIONS).id);
  const club = base?.club || rollClub(all, formation, excludedKeys);
  if (!club) return null;
  const league = all.find((l) => l.meta.id === club.league).data;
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
