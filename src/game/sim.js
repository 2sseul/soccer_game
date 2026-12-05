import { formationById } from './positions.js';

// 포지션별 기여도 [공격, 중원, 수비]
export const W = {
  GK: [0, 0, 1.6],
  CB: [0.1, 0.2, 1.0],
  LB: [0.25, 0.3, 0.8], RB: [0.25, 0.3, 0.8],
  LWB: [0.4, 0.45, 0.8], RWB: [0.4, 0.45, 0.8],
  DM: [0.2, 0.9, 0.8],
  CM: [0.4, 1.0, 0.45],
  AM: [0.8, 0.9, 0.2],
  LM: [0.6, 0.7, 0.3], RM: [0.6, 0.7, 0.3],
  LW: [0.9, 0.4, 0.15], RW: [0.9, 0.4, 0.15],
  ST: [1.0, 0.2, 0.1],
};

// ── 경기 결과 모델 ──
// 공격·수비를 중앙/측면 두 갈래로 나눠 봄 (측면 = 풀백·윙백·측면 미드·윙어)
//   기회의 양 = 그 갈래 공격 인원(가중치 합) ÷ 상대 그 갈래 수비 인원 → 포메이션 상성
//   기회의 질 = 그 갈래 공격수 평균 OVR - 상대 그 갈래 수비수 평균 OVR → 선수 구성
//   중원 = 중원 평균 OVR + 중원 인원 → 점유율과 전체 기회 수
// 경기마다 선수 컨디션(OVR ±)이 조금씩 달라짐
const WIDE = new Set(['LB', 'RB', 'LWB', 'RWB', 'LM', 'RM', 'LW', 'RW']);
const XG_PER_ATT = 0.268; // 공격 인원 1 당 기대득점 (동급 4-3-3 끼리 ≈ 1.25)
const DEF_REF = { C: 5.58, W: 1.65 }; // 평균적인 포메이션의 갈래별 수비 인원
const DEF_POW = 0.8; // 상대 수비 인원이 많을수록 기회가 줄어드는 정도
const K_ATT_DEF = 0.042; // 공격수-수비수 OVR 1 차이당 영향
const K_MID = 0.02; // 중원 1 차이당 영향
const MID_PER_PLAYER = 3; // 중원 인원(가중치 1) 차이를 OVR 몇 점으로 볼지
const FORM_SD = 2.5; // 경기 컨디션 표준편차 (OVR)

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

function profile(L) {
  const r = { C: { pa: 0, sa: 0, pd: 0, sd: 0 }, W: { pa: 0, sa: 0, pd: 0, sd: 0 }, pm: 0, sm: 0 };
  for (const p of L) {
    const w = W[p.pos];
    const c = r[WIDE.has(p.pos) ? 'W' : 'C'];
    c.pa += w[0];
    c.sa += w[0] * p.ovr;
    c.pd += w[2];
    c.sd += w[2] * p.ovr;
    r.pm += w[1];
    r.sm += w[1] * p.ovr;
  }
  return r;
}
// 중원 우위 (+면 내가 우세): 평균 OVR 차 + 인원 차
const midEdge = (T, O) => T.sm / T.pm - O.sm / O.pm + MID_PER_PLAYER * (T.pm - O.pm);

function expectedGoals(T, O) {
  let x = 0;
  for (const ch of ['C', 'W']) {
    const t = T[ch];
    const o = O[ch];
    if (!t.pa) continue;
    const quality = t.sa / t.pa - (o.pd ? o.sd / o.pd : 0);
    x += XG_PER_ATT * t.pa * (Math.max(o.pd, 0.3) / DEF_REF[ch]) ** -DEF_POW * Math.exp(K_ATT_DEF * quality);
  }
  return clamp(x * Math.exp(K_MID * midEdge(T, O)), 0.15, 5);
}

// 정규분포 난수 (컨디션)
function gauss() {
  let u = 0;
  while (!u) u = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
}
const withForm = (L) => L.map((p) => ({ ...p, base: p.ovr, ovr: p.ovr + Math.round(gauss() * FORM_SD) }));

// ── 세트피스 ──
// 코너킥은 자동(키커 OVR 만큼 득점 확률 조금 변화). 페널티킥·프리킥은 "기회"로 만들어 두고
// 그 순간 찰 선수를 정하면(중계에서는 사용자가, 일괄 진행은 추천 선수가) 키커 OVR 로 성공 여부가 정해짐
const OPEN_SHARE = 0.74; // 필드 플레이 몫
const CK_XG = 0.165; // 키커 평균 OVR 78 일 때 코너킥 기대득점
const K_SET = 0.035;
const PK_RATE = 0.13; // 팀당 90분 페널티킥 기회
const FK_RATE = 0.6; // 팀당 90분 직접 프리킥 기회 (골문 근처)
const AERIAL = { ST: 1, CB: 0.9, DM: 0.4, CM: 0.35, AM: 0.3, LB: 0.3, RB: 0.3, LWB: 0.3, RWB: 0.3, LM: 0.25, RM: 0.25, LW: 0.25, RW: 0.25, GK: 0 };

// 성공 확률: 페널티킥 평균 76%, 직접 프리킥 평균 10% (키커 OVR 78 기준)
export function setPieceChance(type, ovr) {
  if (type === 'pk') return clamp(0.76 * Math.exp(0.012 * (ovr - 78)), 0.5, 0.92);
  return clamp(0.1 * Math.exp(0.06 * (ovr - 78)), 0.03, 0.25);
}

// 추천 키커: 프리킥 = 공격·중원 기여 × OVR, 코너킥 = 중원·측면, 페널티킥 = 공격
const takerScore = {
  fk: (p) => (W[p.pos][0] + W[p.pos][1]) * p.ovr,
  ck: (p) => (W[p.pos][1] + (WIDE.has(p.pos) ? 0.5 : 0)) * p.ovr,
  pk: (p) => W[p.pos][0] * p.ovr,
};
export function rankTakers(L, type) {
  return L.filter((p) => p.pos !== 'GK').sort((a, b) => takerScore[type](b) - takerScore[type](a));
}
export function defaultTakers(L) {
  return { fk: rankTakers(L, 'fk')[0]?.name || null, ck: rankTakers(L, 'ck')[0]?.name || null, pk: rankTakers(L, 'pk')[0]?.name || null };
}
export const takersOf = (team, L = lineup(team)) => defaultTakers(L);
function ckXG(T, L) {
  const ovr = L.find((p) => p.name === T.ck)?.ovr ?? 70;
  return CK_XG * Math.exp(K_SET * (ovr - 78));
}
let oppSeq = 0;
function makeOpps(side, from, to, scale) {
  const out = [];
  for (const [type, rate] of [['pk', PK_RATE], ['fk', FK_RATE]]) {
    const n = poisson(rate * scale);
    for (let i = 0; i < n; i++) {
      out.push({ id: `${Date.now().toString(36)}${(oppSeq++).toString(36)}`, side, type, min: from + 1 + Math.floor(Math.random() * (to - from)) });
    }
  }
  return out;
}

// set: { p: 세트피스 골 확률, T: 키커 }
function goalEvents(n, side, L, from, to, set) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const min = from + 1 + Math.floor(Math.random() * (to - from));
    if (set && Math.random() < set.p) {
      const header = weighted(L.filter((p) => p.name !== set.T.ck), (p) => AERIAL[p.pos] * Math.max(1, p.ovr - 45));
      out.push({ min, side, scorer: header.name, assist: set.T.ck, type: 'ck' });
      continue;
    }
    const scorer = weighted(L, (p) => W[p.pos][0] ** 1.5 * Math.max(1, p.ovr - 45));
    const assist =
      Math.random() < 0.72
        ? weighted(L.filter((p) => p !== scorer), (p) => (W[p.pos][1] + W[p.pos][0] * 0.6) * Math.max(1, p.ovr - 45))
        : null;
    out.push({ min, side, scorer: scorer.name, assist: assist?.name || null });
  }
  return out;
}

// 승부차기 추천 순서: 공격 기여도 × OVR 높은 순 (GK 제외)
export const recommendedTakers = (L) =>
  L.filter((p) => p.pos !== 'GK').sort((a, b) => W[b.pos][0] * b.ovr - W[a.pos][0] * a.ovr);

// orders: [[선수 이름 5명], [선수 이름 5명]] (직접 고른 키커 순서, 없으면 추천 순서)
// 서든데스는 고른 5명 다음에 나머지 선수가 추천 순서로 이어서 참
export function shootout(La, Lb, orders) {
  const takers = (L, order) => {
    const rec = recommendedTakers(L);
    if (!order?.length) return rec;
    const chosen = order.map((n) => L.find((p) => p.name === n)).filter(Boolean);
    return [...chosen, ...rec.filter((p) => !chosen.includes(p))];
  };
  const T = [takers(La, orders?.[0]), takers(Lb, orders?.[1])];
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

// MOM: 득점/도움 많은 선수, 없으면 이긴 팀(무승부면 랜덤)의 최고 OVR
function pickMom(events, La, Lb, winner) {
  const tally = new Map();
  for (const e of events) {
    const k = `${e.side}|${e.scorer}`;
    tally.set(k, (tally.get(k) || 0) + 3);
    if (e.assist) tally.set(`${e.side}|${e.assist}`, (tally.get(`${e.side}|${e.assist}`) || 0) + 1.5);
  }
  const momSide = winner ?? (Math.random() < 0.5 ? 0 : 1);
  const best = [...tally.entries()].filter(([k]) => Number(k.split('|')[0]) === momSide).sort((a, b) => b[1] - a[1])[0];
  if (best) return { side: momSide, name: best[0].split('|').slice(1).join('|') };
  const p = [La, Lb][momSide].slice().sort((a, b) => b.ovr - a.ovr)[0];
  return { side: momSide, name: p.name };
}

// 연장까지 비겨서 승부차기만 남은 결과(pending)를 키커 순서로 마무리
export function finishWithPens(result, ta, tb, orders) {
  const La = lineup(ta);
  const Lb = lineup(tb);
  const pens = shootout(La, Lb, orders);
  const { pending, ...rest } = result; // eslint-disable-line no-unused-vars
  return { ...rest, pens, winner: pens.winner, mom: pickMom(result.events, La, Lb, pens.winner) };
}

// ───────── 경기 진행 (단계별) ─────────
// startMatch → (페널티킥·프리킥 기회마다 resolveOpp) → 90분에 동점이고 토너먼트면 addExtraTime → finalizeMatch
// st 는 JSON 으로 저장 가능 (중계 중 앱을 닫아도 이어짐)
export function startMatch(ta, tb, knockout) {
  const L = [withForm(lineup(ta)), withForm(lineup(tb))];
  const P = L.map(profile);
  const T = L.map((x) => takersOf(null, x));
  const lam = [];
  const ckp = [];
  const events = [];
  [0, 1].forEach((side) => {
    const ck = ckXG(T[side], L[side]);
    lam[side] = expectedGoals(P[side], P[1 - side]) * OPEN_SHARE + ck;
    ckp[side] = ck / lam[side];
    events.push(...goalEvents(poisson(lam[side]), side, L[side], 0, 90, { p: ckp[side], T: T[side] }));
  });
  const poss = clamp(Math.round(50 + midEdge(P[0], P[1]) * 1.8 + (Math.random() * 8 - 4)), 28, 72);
  const hot = L.map((x, side) => {
    const p = x.slice().sort((a, b) => b.ovr - b.base - (a.ovr - a.base))[0];
    return p.ovr - p.base >= 4 ? { side, name: p.name } : null;
  }).filter(Boolean);
  return {
    knockout, L, T, lam, ckp, poss, hot, et: false,
    events: events.sort((a, b) => a.min - b.min),
    opps: [...makeOpps(0, 0, 90, 1), ...makeOpps(1, 0, 90, 1)].sort((a, b) => a.min - b.min),
  };
}
export const scoreOf = (st) => [0, 1].map((side) => st.events.filter((e) => e.side === side).length);

// 기회 하나를 키커로 처리 (st 를 직접 바꿈). taker 가 없으면 추천 키커
export function resolveOpp(st, id, taker) {
  const o = st.opps.find((x) => x.id === id);
  if (!o || o.taker) return st;
  const L = st.L[o.side];
  o.taker = (taker && L.some((p) => p.name === taker) && taker) || st.T[o.side][o.type];
  o.ok = Math.random() < setPieceChance(o.type, L.find((p) => p.name === o.taker)?.ovr ?? 70);
  if (o.ok) {
    st.events.push({ min: o.min, side: o.side, scorer: o.taker, assist: null, type: o.type });
    st.events.sort((a, b) => a.min - b.min);
  }
  return st;
}
export function addExtraTime(st) {
  st.et = true;
  [0, 1].forEach((side) => {
    st.events.push(...goalEvents(poisson(st.lam[side] / 3), side, st.L[side], 90, 120, { p: st.ckp[side], T: st.T[side] }));
    st.opps.push(...makeOpps(side, 90, 120, 1 / 3));
  });
  st.events.sort((a, b) => a.min - b.min);
  st.opps.sort((a, b) => a.min - b.min);
  return st;
}
export function finalizeMatch(st, { deferPens = false } = {}) {
  const [ga, gb] = scoreOf(st);
  const [La, Lb] = st.L;
  const pens = st.knockout && ga === gb && !deferPens ? shootout(La, Lb) : null;
  const winner = ga > gb ? 0 : gb > ga ? 1 : pens ? pens.winner : null;
  const pending = st.knockout && winner === null;
  const mult = st.et ? 4 / 3 : 1;
  const missed = (side) => st.opps.filter((o) => o.side === side && o.taker && !o.ok).length;
  const shots = [ga + poisson(st.lam[0] * 4.5 * mult) + 2 + missed(0), gb + poisson(st.lam[1] * 4.5 * mult) + 2 + missed(1)];
  const xg = (side) => st.lam[side] * mult + st.opps.filter((o) => o.side === side).reduce((a, o) => a + (o.type === 'pk' ? 0.76 : 0.1), 0);
  return {
    ga, gb, events: st.events, et: st.et, pens, winner, mom: pickMom(st.events, La, Lb, winner), hot: st.hot,
    takers: st.T, setPieces: st.opps.filter((o) => o.taker),
    ...(pending ? { pending: true } : {}),
    stats: { poss: [st.poss, 100 - st.poss], shots, xg: [Math.round(xg(0) * 100) / 100, Math.round(xg(1) * 100) / 100] },
  };
}

// 한 번에 끝까지 (일괄 진행): 페널티킥·프리킥은 추천 키커
// deferPens: 승부차기까지 가면 차지 않고 pending: true 로 반환
export function playMatch(ta, tb, knockout, { deferPens = false } = {}) {
  const st = startMatch(ta, tb, knockout);
  for (const o of [...st.opps]) resolveOpp(st, o.id);
  const [ga, gb] = scoreOf(st);
  if (knockout && ga === gb) {
    addExtraTime(st);
    for (const o of st.opps.filter((x) => !x.taker)) resolveOpp(st, o.id);
  }
  return finalizeMatch(st, { deferPens });
}
