import { addExtraTime, finalizeMatch, finishWithPens, playMatch, resolveOpp, scoreOf, startMatch } from './sim.js';
import { oppLine, segmentFeed, sortFeed } from './commentary.js';

export const GROUP_NAMES = 'ABCDEFGH';
export const STAGE_NAME = { group: '조별리그', r16: '16강', qf: '8강', sf: '4강', third: '3·4위전', final: '결승' };

const shuffle = (a) => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

// 조별 3경기 대진 (조 내 인덱스)
const MD = [
  [[0, 1], [2, 3]],
  [[0, 2], [3, 1]],
  [[3, 0], [1, 2]],
];

// 참가 팀 수 → 조 개수 (4팀은 조별리그 없이 바로 4강)
export const SIZES = [4, 8, 16, 32];
export const groupCount = (size) => (size >= 8 ? size / 4 : 0);
const KO_BY_TEAMS = { 16: 'r16', 8: 'qf', 4: 'sf', 2: 'final' };
// 이 대회에서 치르는 토너먼트 라운드 (대진표용)
export function koStages(wc) {
  const n = wc.groups.length ? wc.groups.length * 2 : wc.teams.length;
  const all = [['r16', 8], ['qf', 4], ['sf', 2], ['final', 1], ['third', 1]];
  const first = all.findIndex(([st]) => st === KO_BY_TEAMS[n]);
  return all.slice(first);
}

// 조 편성: 대륙 정보가 있으면(서버4) 실제 월드컵처럼 한 조에 유럽은 최대 2팀, 다른 대륙은 1팀
const CONF_CAP = (c) => (c === 'UEFA' ? 2 : 1);
function drawGroups(teams, G) {
  const order = shuffle(teams.map((_, i) => i));
  const conf = (t) => teams[t].club?.confed;
  if (!teams.some((t) => t.club?.confed)) return Array.from({ length: G }, (_, g) => order.slice(g * 4, g * 4 + 4));
  // 제약이 센 팀(유럽 → 다른 대륙 → 대륙 정보 없음) 먼저 배치, 막히면 되돌아감
  const rank = (t) => (conf(t) === 'UEFA' ? 0 : conf(t) ? 1 : 2);
  const seq = order.slice().sort((a, b) => rank(a) - rank(b));
  const groups = Array.from({ length: G }, () => []);
  const place = (i) => {
    if (i === seq.length) return true;
    const t = seq[i];
    const c = conf(t);
    for (const g of shuffle(groups.map((_, k) => k))) {
      const grp = groups[g];
      if (grp.length >= 4) continue;
      if (c && grp.filter((x) => conf(x) === c).length >= CONF_CAP(c)) continue;
      grp.push(t);
      if (place(i + 1)) return true;
      grp.pop();
    }
    return false;
  };
  if (place(0)) return groups.map((g) => shuffle(g));
  return Array.from({ length: G }, (_, g) => order.slice(g * 4, g * 4 + 4)); // 조건을 맞출 수 없으면 그냥 랜덤
}

export function createWorldCup(teams) {
  const order = shuffle(teams.map((_, i) => i));
  const G = groupCount(teams.length);
  const groups = drawGroups(teams, G);
  const matches = [];
  if (!G) matches.push(...ko('sf', [[order[0], order[1]], [order[2], order[3]]]));
  MD.forEach((pairs, md) => {
    groups.forEach((grp, g) => {
      pairs.forEach(([x, y], k) => {
        matches.push({ id: `g${g}-${md}-${k}`, stage: 'group', group: g, md: md + 1, a: grp[x], b: grp[y], result: null });
      });
    });
  });
  return { createdAt: new Date().toISOString(), teams: structuredClone(teams), groups, matches, done: false };
}

export function standings(wc, g) {
  const rows = new Map(wc.groups[g].map((t) => [t, { t, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }]));
  for (const m of wc.matches) {
    if (m.stage !== 'group' || m.group !== g || !m.result) continue;
    const A = rows.get(m.a);
    const B = rows.get(m.b);
    const { ga, gb } = m.result;
    A.p++; B.p++;
    A.gf += ga; A.ga += gb; B.gf += gb; B.ga += ga;
    if (ga > gb) { A.w++; B.l++; A.pts += 3; } else if (gb > ga) { B.w++; A.l++; B.pts += 3; } else { A.d++; B.d++; A.pts++; B.pts++; }
  }
  const ovr = (t) => wc.teams[t].ovr;
  return [...rows.values()]
    .map((r) => ({ ...r, gd: r.gf - r.ga }))
    .sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || ovr(y.t) - ovr(x.t));
}

export const winnerOf = (m) => (m.result.winner === 0 ? m.a : m.b);
export const loserOf = (m) => (m.result.winner === 0 ? m.b : m.a);
export const nextMatch = (wc) => wc.matches.find((m) => !m.result) || null;
export const currentStage = (wc) => nextMatch(wc)?.stage || 'final';

function ko(stage, pairs) {
  return pairs.map(([a, b], i) => ({ id: `${stage}${i}`, stage, a, b, result: null }));
}

function advance(wc) {
  if (wc.matches.some((m) => !m.result)) return;
  const last = wc.matches[wc.matches.length - 1].stage;
  const byStage = (s) => wc.matches.filter((m) => m.stage === s);
  const pairUp = (ms) => {
    const w = ms.map(winnerOf);
    return Array.from({ length: w.length / 2 }, (_, i) => [w[2 * i], w[2 * i + 1]]);
  };
  if (last === 'group') {
    const st = wc.groups.map((_, g) => standings(wc, g));
    const W = (g) => st[g][0].t;
    const R = (g) => st[g][1].t;
    // A1-B2, C1-D2, … 다음 반쪽은 B1-A2, D1-C2, … (같은 조 팀은 결승 전까지 안 만남)
    const G = wc.groups.length;
    const pairs = [];
    for (let g = 0; g < G; g += 2) pairs.push([W(g), R(g + 1)]);
    for (let g = 0; g < G; g += 2) pairs.push([W(g + 1), R(g)]);
    wc.matches.push(...ko(KO_BY_TEAMS[G * 2], pairs));
  } else if (last === 'r16') {
    wc.matches.push(...ko('qf', pairUp(byStage('r16'))));
  } else if (last === 'qf') {
    wc.matches.push(...ko('sf', pairUp(byStage('qf'))));
  } else if (last === 'sf') {
    const sf = byStage('sf');
    wc.matches.push(...ko('third', [[loserOf(sf[0]), loserOf(sf[1])]]));
    wc.matches.push(...ko('final', [[winnerOf(sf[0]), winnerOf(sf[1])]]));
  } else if (last === 'final') {
    const f = byStage('final')[0];
    const t = byStage('third')[0];
    wc.done = true;
    wc.champion = winnerOf(f);
    wc.runnerUp = loserOf(f);
    wc.third = winnerOf(t);
  }
}

// 모두 새 객체를 반환 (랜덤은 React 상태 업데이트 밖에서 실행할 것)
export function playNext(wc) {
  const next = structuredClone(wc);
  const m = nextMatch(next);
  if (!m) return next;
  m.result = playMatch(next.teams[m.a], next.teams[m.b], m.stage !== 'group');
  advance(next);
  return next;
}

// 문자중계로 보는 다음 경기: 결과를 미리 계산해 wc.live 에 저장 (앱을 껐다 켜도 같은 결과)
// 승부차기까지 가면 결과는 pending 으로 두고, 키커를 고른 뒤 finishLive 에서 마무리
// 중계 경기: 단계별로 진행 (live.st = 경기 상태, live.feed = 지금까지 정해진 중계 문장, live.end = 90 또는 120)
// 페널티킥·프리킥 기회마다 resolveLive 로 키커를 정하고, 시계가 끝에 닿으면 endLiveSegment
export function startLive(wc) {
  const m = nextMatch(wc);
  if (!m) return wc;
  const ta = wc.teams[m.a];
  const tb = wc.teams[m.b];
  const st = startMatch(ta, tb, m.stage !== 'group');
  return { ...wc, live: { id: m.id, st, feed: sortFeed(segmentFeed(st, ta, tb, 0, 90)), end: 90 } };
}
const liveTeams = (wc) => {
  const m = wc.matches.find((x) => x.id === wc.live.id);
  return [wc.teams[m.a], wc.teams[m.b]];
};
export function resolveLive(wc, oppId, taker) {
  const live = structuredClone(wc.live);
  resolveOpp(live.st, oppId, taker);
  const o = live.st.opps.find((x) => x.id === oppId);
  live.feed = sortFeed([...live.feed, oppLine(live.st, o, ...liveTeams(wc))]);
  return { ...wc, live };
}
// 90분 또는 120분 종료: 토너먼트 동점이면 연장전 추가, 아니면 결과 확정 (승부차기는 키커를 고른 뒤)
export function endLiveSegment(wc) {
  const live = structuredClone(wc.live);
  const [ta, tb] = liveTeams(wc);
  for (const o of live.st.opps.filter((x) => !x.taker && x.min <= live.end)) {
    resolveOpp(live.st, o.id);
    live.feed.push(oppLine(live.st, o, ta, tb));
  }
  const [ga, gb] = scoreOf(live.st);
  if (live.end === 90 && live.st.knockout && ga === gb) {
    addExtraTime(live.st);
    live.feed.push({ min: 90, kind: 'ft', side: null, order: 1, text: '90분 종료! 승부는 연장전으로 갑니다.' });
    live.feed.push(...segmentFeed(live.st, ta, tb, 90, 120));
    live.end = 120;
  } else {
    live.result = finalizeMatch(live.st, { deferPens: true });
    live.feed.push(
      live.end === 90
        ? { min: 90, kind: 'ft', side: null, order: 1, text: '경기 종료!' }
        : { min: 120, kind: 'etft', side: null, order: 1, text: live.result.pending ? '연장전 종료! 승부차기로 승자를 가립니다.' : '연장전 종료!' },
    );
  }
  live.feed = sortFeed(live.feed);
  return { ...wc, live };
}

// 승부차기 키커 순서 확정 → 승부차기 결과를 live 에 저장 (차는 장면은 화면에서 하나씩 공개)
export function setLivePens(wc, orders) {
  const m = wc.matches.find((x) => x.id === wc.live.id);
  const result = finishWithPens(wc.live.result, wc.teams[m.a], wc.teams[m.b], orders);
  return { ...wc, live: { ...wc.live, result, orders } };
}

// 중계 끝: 결과를 경기에 기록하고 다음 라운드로
export function finishLive(wc) {
  const next = structuredClone(wc);
  const m = next.matches.find((x) => x.id === next.live.id);
  m.result = next.live.result;
  delete next.live;
  advance(next);
  return next;
}

export function playStage(wc) {
  const stage = currentStage(wc);
  let cur = wc;
  while (nextMatch(cur) && nextMatch(cur).stage === stage) cur = playNext(cur);
  return cur;
}

export function playAll(wc) {
  let cur = wc;
  while (nextMatch(cur)) cur = playNext(cur);
  return cur;
}

export function archive(wc, no) {
  const name = (t) => wc.teams[t].name;
  return {
    id: Date.now(),
    no,
    date: new Date().toISOString(),
    champion: wc.teams[wc.champion],
    runnerUp: name(wc.runnerUp),
    third: name(wc.third),
    teams: wc.teams,
    groups: wc.groups,
    matches: wc.matches.map(({ id, stage, group, md, a, b, result }) => ({
      id, stage, group, md, a, b,
      result: { ga: result.ga, gb: result.gb, et: result.et, pens: result.pens && { a: result.pens.a, b: result.pens.b }, winner: result.winner, events: result.events, mom: result.mom },
    })),
  };
}

// 개인 기록: 득점 · 도움 · MOM (같은 선수가 여러 팀에 있을 수 있어 팀+이름으로 구분)
export function playerStats(wc) {
  const map = new Map();
  const row = (t, name) => {
    const k = `${t}|${name}`;
    if (!map.has(k)) {
      const p = Object.values(wc.teams[t].picks).find((x) => x.name === name) || { name };
      map.set(k, { t, name, player: p, goals: 0, assists: 0, mom: 0 });
    }
    return map.get(k);
  };
  for (const m of wc.matches) {
    const r = m.result;
    if (!r) continue;
    const team = (side) => (side === 0 ? m.a : m.b);
    for (const e of r.events) {
      row(team(e.side), e.scorer).goals++;
      if (e.assist) row(team(e.side), e.assist).assists++;
    }
    if (r.mom) row(team(r.mom.side), r.mom.name).mom++;
  }
  const rows = [...map.values()];
  const top = (k, k2) => rows.filter((x) => x[k] > 0).sort((a, b) => b[k] - a[k] || b[k2] - a[k2] || (b.player.ovr || 0) - (a.player.ovr || 0));
  return { goals: top('goals', 'assists'), assists: top('assists', 'goals'), mom: top('mom', 'goals') };
}
