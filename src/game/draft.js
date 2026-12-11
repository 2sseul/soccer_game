import { acceptMask, formationById, FORMATIONS } from './positions.js';
import { seasonLabel } from './data.js';

const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];

export const openSlots = (formation, picks) => formation.slots.filter((s) => !picks[s.id]);
export const openMask = (formation, picks) =>
  openSlots(formation, picks).reduce((m, s) => m | acceptMask(s.pos), 0);
export const usedPids = (picks) => new Set(Object.values(picks).map((p) => p.pid));

export const eligibleSlotsFor = (mask, formation, picks) =>
  openSlots(formation, picks).filter((s) => acceptMask(s.pos) & mask);

// 남은 자리에 넣을 수 있는 (중복 아닌) 선수가 1명 이상 있는 팀-시즌만
export function validTeamSeasons(league, formation, picks) {
  const om = openMask(formation, picks);
  const used = usedPids(picks);
  const out = {};
  for (const [tid, seasons] of Object.entries(league.ts)) {
    const ok = Object.keys(seasons).filter((s) => seasons[s].some((r) => !used.has(r[0]) && r[2] & om));
    if (ok.length) out[tid] = ok;
  }
  return out;
}

// 리그 랜덤(같은 확률). 팀이 몇 개뿐인 리그들(meta.group 이 같은 리그)은 하나로 묶어서 뽑고, 그 안에서는 팀마다 같은 확률
// leagues: [{ meta, teams: [teamId] , ... }] → { league, teamId }
// weight(teamId): 그 팀이 다른 팀보다 몇 배 자주 나올지 (기본 1)
export function pickLeagueTeam(leagues, weight = () => 1) {
  const groups = {};
  for (const l of leagues) for (const teamId of l.teams) (groups[l.meta.group || l.meta.id] ??= []).push({ league: l, teamId });
  const all = Object.values(groups).flatMap((g) => g.map((x) => ({ ...x, w: weight(x.teamId) / g.length })));
  let r = Math.random() * all.reduce((a, x) => a + x.w, 0);
  return all.find((x) => (r -= x.w) < 0) || all[all.length - 1];
}

// 리그 랜덤(pickLeagueTeam) → 그 리그의 팀 랜덤 → 그 팀의 (유효한) 시즌 랜덤
// all: [{ meta, data }] (loadAllLeagues 결과)
export function rollTeamSeason(all, formation, picks) {
  const leagues = all
    .map(({ meta, data }) => ({ meta, data, valid: validTeamSeasons(data, formation, picks) }))
    .map((l) => ({ ...l, teams: Object.keys(l.valid) }))
    .filter((l) => l.teams.length);
  if (!leagues.length) return null;
  const { league: { meta, data: league, valid }, teamId } = pickLeagueTeam(leagues);
  const season = Number(rand(valid[teamId]));
  return {
    league: meta.id,
    leagueName: meta.name,
    flag: meta.flag,
    calendar: !!meta.calendar,
    teamId,
    teamName: league.teams[teamId],
    season,
    seasonLabel: seasonLabel(season, meta.calendar),
  };
}

export function squadOf(league, roll) {
  return (league.ts[roll.teamId]?.[roll.season] || []).map(([pid, ovr, mask, apps, goals, assists]) => ({
    pid, name: league.players[pid] || String(pid), img: league.img?.[pid] || null, ovr, mask, apps, goals, assists,
  }));
}

export const makePick = (player, roll) => ({
  ...player,
  teamName: roll.teamName,
  league: roll.league,
  season: roll.season,
  seasonLabel: roll.seasonLabel,
});

export const teamOvr = (picks) => {
  const v = Object.values(picks);
  return v.length ? Math.round((v.reduce((a, p) => a + p.ovr, 0) / v.length) * 10) / 10 : 0;
};

// 테스트용 자동 드래프트: 같은 규칙으로 뽑되 상위 5명 중 랜덤
export function autoDraft(all, formationId, existingPicks = {}) {
  const formationIdUsed = formationId || rand(FORMATIONS).id;
  const formation = formationById(formationIdUsed);
  const picks = { ...existingPicks };
  let guard = 0;
  while (openSlots(formation, picks).length && guard++ < 200) {
    const roll = rollTeamSeason(all, formation, picks);
    if (!roll) break;
    const league = all.find((l) => l.meta.id === roll.league).data;
    const used = usedPids(picks);
    const cands = squadOf(league, roll).filter(
      (p) => !used.has(p.pid) && eligibleSlotsFor(p.mask, formation, picks).length,
    );
    const p = rand(cands.slice(0, 5));
    const slot = rand(eligibleSlotsFor(p.mask, formation, picks));
    picks[slot.id] = makePick(p, roll);
  }
  return { formation: formationIdUsed, picks };
}
