import { playMatch } from './sim.js';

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

export function createWorldCup(teams) {
  const order = shuffle(teams.map((_, i) => i));
  const groups = Array.from({ length: 8 }, (_, g) => order.slice(g * 4, g * 4 + 4));
  const matches = [];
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
    wc.matches.push(...ko('r16', [
      [W(0), R(1)], [W(2), R(3)], [W(4), R(5)], [W(6), R(7)],
      [W(1), R(0)], [W(3), R(2)], [W(5), R(4)], [W(7), R(6)],
    ]));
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
      result: { ga: result.ga, gb: result.gb, et: result.et, pens: result.pens && { a: result.pens.a, b: result.pens.b }, winner: result.winner, events: result.events },
    })),
  };
}
