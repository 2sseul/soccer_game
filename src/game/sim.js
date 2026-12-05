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
// 기대득점의 일부는 세트피스(페널티킥·프리킥·코너킥)에서 나오고, 그 양은 키커 OVR 에 따라 달라짐
const OPEN_SHARE = 0.74; // 필드 플레이 몫
const SET_XG = 0.33; // 키커 평균 OVR 78 일 때 세트피스 기대득점
const K_SET = 0.035; // 키커 OVR 1 차이당 영향
const SET_MIX = [['pk', 0.35], ['fk', 0.15], ['ck', 0.5]]; // 세트피스 골의 종류 비율
const AERIAL = { ST: 1, CB: 0.9, DM: 0.4, CM: 0.35, AM: 0.3, LB: 0.3, RB: 0.3, LWB: 0.3, RWB: 0.3, LM: 0.25, RM: 0.25, LW: 0.25, RW: 0.25, GK: 0 };

// 팀별 기본 키커 (사용자가 안 고르면): 프리킥 = 공격·중원 기여 × OVR, 코너킥 = 중원·측면, 페널티킥 = 공격
export function defaultTakers(L) {
  const best = (f) => L.filter((p) => p.pos !== 'GK').sort((a, b) => f(b) - f(a))[0]?.name || null;
  return {
    fk: best((p) => (W[p.pos][0] + W[p.pos][1]) * p.ovr),
    ck: best((p) => (W[p.pos][1] + (WIDE.has(p.pos) ? 0.5 : 0)) * p.ovr),
    pk: best((p) => W[p.pos][0] * p.ovr),
  };
}
// 사용자가 고른 키커(team.setPieces) 우선, 없거나 라인업에 없으면 기본값
export function takersOf(team, L = lineup(team)) {
  const d = defaultTakers(L);
  const sp = team.setPieces || {};
  const ok = (n) => n && L.some((p) => p.name === n);
  return { fk: ok(sp.fk) ? sp.fk : d.fk, ck: ok(sp.ck) ? sp.ck : d.ck, pk: ok(sp.pk) ? sp.pk : d.pk };
}
function setPieceXG(T, L) {
  const ovr = (n) => L.find((p) => p.name === n)?.ovr ?? 70;
  const q = 0.4 * ovr(T.pk) + 0.25 * ovr(T.fk) + 0.35 * ovr(T.ck);
  return SET_XG * Math.exp(K_SET * (q - 78));
}

// set: { p: 세트피스 골 확률, T: 키커 }
function goalEvents(n, side, L, from, to, set) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const min = from + 1 + Math.floor(Math.random() * (to - from));
    if (set && Math.random() < set.p) {
      let r = Math.random();
      const type = SET_MIX.find(([, w]) => (r -= w) <= 0)?.[0] || 'ck';
      if (type === 'ck') {
        const header = weighted(L.filter((p) => p.name !== set.T.ck), (p) => AERIAL[p.pos] * Math.max(1, p.ovr - 45));
        out.push({ min, side, scorer: header.name, assist: set.T.ck, type });
      } else out.push({ min, side, scorer: type === 'pk' ? set.T.pk : set.T.fk, assist: null, type });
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

// deferPens: 승부차기까지 가면 차지 않고 pending: true 로 반환 (키커를 직접 고르는 경기)
export function playMatch(ta, tb, knockout, { deferPens = false } = {}) {
  const La = withForm(lineup(ta));
  const Lb = withForm(lineup(tb));
  const Pa = profile(La);
  const Pb = profile(Lb);
  const Ta = takersOf(ta, La);
  const Tb = takersOf(tb, Lb);
  const sa = setPieceXG(Ta, La);
  const sb = setPieceXG(Tb, Lb);
  const oa = expectedGoals(Pa, Pb) * OPEN_SHARE;
  const ob = expectedGoals(Pb, Pa) * OPEN_SHARE;
  const la = oa + sa;
  const lb = ob + sb;
  const setA = { p: sa / la, T: Ta };
  const setB = { p: sb / lb, T: Tb };

  let ga = poisson(la);
  let gb = poisson(lb);
  const events = [...goalEvents(ga, 0, La, 0, 90, setA), ...goalEvents(gb, 1, Lb, 0, 90, setB)];
  let et = false;
  let pens = null;
  if (knockout && ga === gb) {
    et = true;
    const ea = poisson(la / 3);
    const eb = poisson(lb / 3);
    events.push(...goalEvents(ea, 0, La, 90, 120, setA), ...goalEvents(eb, 1, Lb, 90, 120, setB));
    ga += ea;
    gb += eb;
    if (ga === gb && !deferPens) pens = shootout(La, Lb);
  }
  events.sort((x, y) => x.min - y.min);

  const winner = ga > gb ? 0 : gb > ga ? 1 : pens ? pens.winner : null;
  const pending = knockout && winner === null;
  const mult = et ? 4 / 3 : 1;
  const poss = clamp(Math.round(50 + midEdge(Pa, Pb) * 1.8 + (Math.random() * 8 - 4)), 28, 72);
  // 컨디션이 특히 좋은 선수 (중계용)
  const hot = [La, Lb]
    .map((L, side) => {
      const p = L.slice().sort((x, y) => y.ovr - y.base - (x.ovr - x.base))[0];
      return p.ovr - p.base >= 4 ? { side, name: p.name } : null;
    })
    .filter(Boolean);
  const shots = [ga + poisson(la * 4.5 * mult) + 2, gb + poisson(lb * 4.5 * mult) + 2];

  const mom = pickMom(events, La, Lb, winner);

  return {
    ga, gb, events, et, pens, winner, mom, hot, takers: [Ta, Tb],
    ...(pending ? { pending: true } : {}),
    stats: { poss: [poss, 100 - poss], shots, xg: [Math.round(la * mult * 100) / 100, Math.round(lb * mult * 100) / 100] },
  };
}
