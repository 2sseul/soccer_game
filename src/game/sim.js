import { formationById } from './positions.js';

// 포지션별 기여도 [공격, 중원, 수비]
const W = {
  GK: [0, 0, 1.6],
  CB: [0.1, 0.2, 1.0],
  LB: [0.25, 0.3, 0.8], RB: [0.25, 0.3, 0.8],
  LWB: [0.35, 0.45, 0.6], RWB: [0.35, 0.45, 0.6],
  DM: [0.2, 0.9, 0.8],
  CM: [0.4, 1.0, 0.45],
  AM: [0.8, 0.9, 0.2],
  LM: [0.6, 0.7, 0.3], RM: [0.6, 0.7, 0.3],
  LW: [0.9, 0.4, 0.15], RW: [0.9, 0.4, 0.15],
  ST: [1.0, 0.2, 0.1],
};

const BASE_GOALS = 1.25; // 동급 팀끼리 90분 기대득점
const K_ATT_DEF = 0.042; // 공격력-수비력 1 차이당 영향
const K_MID = 0.02; // 중원 1 차이당 영향

export function lineup(team) {
  return formationById(team.formation).slots.map((s) => ({ slot: s.id, pos: s.pos, ...team.picks[s.id] }));
}

export function ratings(team) {
  const L = lineup(team);
  const sum = [0, 0, 0];
  const wsum = [0, 0, 0];
  for (const p of L) {
    for (let k = 0; k < 3; k++) {
      sum[k] += W[p.pos][k] * p.ovr;
      wsum[k] += W[p.pos][k];
    }
  }
  const r = (k) => Math.round((sum[k] / wsum[k]) * 10) / 10;
  const ovr = Math.round((L.reduce((a, p) => a + p.ovr, 0) / L.length) * 10) / 10;
  return { att: r(0), mid: r(1), def: r(2), ovr };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function poisson(l) {
  const L = Math.exp(-l);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > L);
  return k - 1;
}
function weighted(arr, wf) {
  const ws = arr.map(wf);
  let r = Math.random() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < arr.length; i++) {
    r -= ws[i];
    if (r <= 0) return arr[i];
  }
  return arr[arr.length - 1];
}

const expectedGoals = (ra, rb) =>
  clamp(BASE_GOALS * Math.exp(K_ATT_DEF * (ra.att - rb.def) + K_MID * (ra.mid - rb.mid)), 0.15, 5);

function goalEvents(n, side, L, from, to) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const scorer = weighted(L, (p) => W[p.pos][0] ** 1.5 * Math.max(1, p.ovr - 45));
    const assist =
      Math.random() < 0.72
        ? weighted(L.filter((p) => p !== scorer), (p) => (W[p.pos][1] + W[p.pos][0] * 0.6) * Math.max(1, p.ovr - 45))
        : null;
    out.push({ min: from + 1 + Math.floor(Math.random() * (to - from)), side, scorer: scorer.name, assist: assist?.name || null });
  }
  return out;
}

function shootout(La, Lb) {
  const takers = (L) =>
    L.filter((p) => p.pos !== 'GK').sort((a, b) => W[b.pos][0] * b.ovr - W[a.pos][0] * a.ovr);
  const T = [takers(La), takers(Lb)];
  const GKs = [La.find((p) => p.pos === 'GK'), Lb.find((p) => p.pos === 'GK')];
  const seq = [[], []];
  const score = [0, 0];
  const kick = (side, i) => {
    const t = T[side][i % T[side].length];
    const ok = Math.random() < clamp(0.76 + (t.ovr - GKs[1 - side].ovr) * 0.006, 0.55, 0.92);
    seq[side].push({ name: t.name, ok });
    if (ok) score[side]++;
  };
  for (let i = 0; i < 5; i++) {
    for (const side of [0, 1]) {
      kick(side, i);
      const left = [5 - seq[0].length, 5 - seq[1].length];
      if (score[0] + left[0] < score[1] || score[1] + left[1] < score[0]) {
        return { a: score[0], b: score[1], seq, winner: score[0] > score[1] ? 0 : 1 };
      }
    }
  }
  for (let i = 5; score[0] === score[1]; i++) {
    kick(0, i);
    kick(1, i);
  }
  return { a: score[0], b: score[1], seq, winner: score[0] > score[1] ? 0 : 1 };
}

export function playMatch(ta, tb, knockout) {
  const ra = ratings(ta);
  const rb = ratings(tb);
  const La = lineup(ta);
  const Lb = lineup(tb);
  const la = expectedGoals(ra, rb);
  const lb = expectedGoals(rb, ra);

  let ga = poisson(la);
  let gb = poisson(lb);
  const events = [...goalEvents(ga, 0, La, 0, 90), ...goalEvents(gb, 1, Lb, 0, 90)];
  let et = false;
  let pens = null;
  if (knockout && ga === gb) {
    et = true;
    const ea = poisson(la / 3);
    const eb = poisson(lb / 3);
    events.push(...goalEvents(ea, 0, La, 90, 120), ...goalEvents(eb, 1, Lb, 90, 120));
    ga += ea;
    gb += eb;
    if (ga === gb) pens = shootout(La, Lb);
  }
  events.sort((x, y) => x.min - y.min);

  const winner = ga > gb ? 0 : gb > ga ? 1 : pens ? pens.winner : null;
  const mult = et ? 4 / 3 : 1;
  const poss = clamp(Math.round(50 + (ra.mid - rb.mid) * 1.8 + (Math.random() * 8 - 4)), 28, 72);
  const shots = [ga + poisson(la * 4.5 * mult) + 2, gb + poisson(lb * 4.5 * mult) + 2];

  // MOM: 득점/도움 많은 선수, 없으면 이긴 팀(무승부면 랜덤)의 최고 OVR
  const tally = new Map();
  for (const e of events) {
    const k = `${e.side}|${e.scorer}`;
    tally.set(k, (tally.get(k) || 0) + 3);
    if (e.assist) tally.set(`${e.side}|${e.assist}`, (tally.get(`${e.side}|${e.assist}`) || 0) + 1.5);
  }
  let mom;
  const momSide = winner ?? (Math.random() < 0.5 ? 0 : 1);
  const best = [...tally.entries()].filter(([k]) => Number(k.split('|')[0]) === momSide).sort((a, b) => b[1] - a[1])[0];
  if (best) mom = { side: momSide, name: best[0].split('|').slice(1).join('|') };
  else {
    const p = [La, Lb][momSide].slice().sort((a, b) => b.ovr - a.ovr)[0];
    mom = { side: momSide, name: p.name };
  }

  return {
    ga, gb, events, et, pens, winner, mom,
    stats: { poss: [poss, 100 - poss], shots, xg: [Math.round(la * mult * 100) / 100, Math.round(lb * mult * 100) / 100] },
  };
}
