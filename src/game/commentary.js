// 경기 문자중계: 이미 계산된 경기 결과(득점·슈팅 수)에 맞춰 분 단위 중계 문장을 만듦
// 결과는 바꾸지 않고 연출만 담당
import { lineup, W } from './sim.js';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function weighted(arr, wf) {
  const ws = arr.map(wf);
  let r = Math.random() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < arr.length; i++) {
    r -= ws[i];
    if (r <= 0) return arr[i];
  }
  return arr[arr.length - 1];
}
const randMin = (from, to) => from + 1 + Math.floor(Math.random() * (to - from));

// 선수 이름이 영문이라 받침에 따라 달라지는 조사(이/가, 은/는)는 쓰지 않음
const GOAL_ASSIST = [
  (s, a) => `${a}의 패스를 받은 ${s}, 그대로 마무리합니다!`,
  (s, a) => `${a}의 크로스! ${s}의 헤더가 골망을 흔듭니다!`,
  (s, a) => `${a}의 스루패스, ${s} 침착하게 밀어 넣습니다!`,
  (s, a) => `${a}·${s}의 원투 패스! ${s}, 골키퍼까지 제치고 득점!`,
];
const GOAL_SOLO = [
  (s) => `${s}의 중거리 슈팅! 골대 구석에 꽂힙니다!`,
  (s) => `${s}, 수비 두 명을 제치고 직접 해결합니다!`,
  (s) => `세컨드 볼을 잡은 ${s}, 지체 없이 때려 넣습니다!`,
  (s) => `${s}, 골키퍼와 1대1 찬스에서 침착하게 마무리!`,
];
const GOAL_SET = {
  pk: [(s) => `페널티킥! 키커 ${s}, 골키퍼를 속이고 성공시킵니다!`, (s) => `페널티킥! ${s}의 강한 슈팅이 골문 구석으로!`],
  fk: [(s) => `${s}의 직접 프리킥! 벽을 넘어 골문 구석에 꽂힙니다!`, (s) => `프리킥 키커 ${s}, 감아 찬 공이 그대로 골!`],
  ck: [(s, a) => `${a}의 코너킥! ${s}의 헤더가 골망을 흔듭니다!`, (s, a) => `${a}의 코너킥, 문전 혼전 끝에 ${s} 마무리!`],
};
const MISS_SET = {
  pk: [
    { out: 'save', t: (s, gk) => `페널티킥! ${s}의 슈팅… 골키퍼 ${gk}, 막아냅니다!` },
    { out: 'wide', t: (s) => `페널티킥! ${s}의 슈팅이 골문을 벗어납니다! 실축!` },
    { out: 'post', t: (s) => `페널티킥! ${s}의 슈팅, 골대를 맞고 나옵니다!` },
  ],
  fk: [
    { out: 'block', t: (s) => `${s}의 프리킥, 수비벽에 막힙니다.` },
    { out: 'save', t: (s, gk) => `${s}의 날카로운 프리킥! 골키퍼 ${gk} 선방!` },
    { out: 'wide', t: (s) => `${s}의 프리킥, 크로스바를 살짝 넘어갑니다.` },
  ],
  ck: [
    { out: 'wide', t: (s, gk, h) => `${s}의 코너킥, ${h}의 헤더가 빗나갑니다.` },
    { out: 'save', t: (s, gk) => `${s}의 코너킥, 골키퍼 ${gk}, 펀칭으로 걷어냅니다.` },
  ],
};
// out: 경기장 연출용 결과 (save 선방 · wide 빗나감 · post 골대 · block 수비 맞고)
const MISS = [
  { out: 'save', t: (s, gk) => `${s}의 슈팅! 골키퍼 ${gk}, 몸을 날려 막아냅니다.` },
  { out: 'save', t: (s, gk) => `${s}의 강한 슈팅, 골키퍼 ${gk} 정면입니다.` },
  { out: 'wide', t: (s) => `${s}의 슈팅, 골문을 살짝 벗어납니다.` },
  { out: 'post', t: (s) => `${s}의 슈팅이 골대를 때립니다! 아까운 장면!` },
  { out: 'block', t: (s) => `${s}의 슈팅, 수비수 몸에 맞고 굴절됩니다.` },
  { out: 'wide', t: (s) => `${s}의 헤더, 크로스바를 넘어갑니다.` },
];
const FLAVOR = [
  (p) => `${p}, 중원에서 볼을 돌리며 템포를 조절합니다.`,
  (p) => `${p}의 날카로운 태클! 공격 흐름을 끊어냅니다.`,
  (p) => `${p}, 측면을 파고들어 보지만 막힙니다.`,
  (p) => `${p}의 롱패스, 전방을 노립니다.`,
];

const ctx = (ta, tb) => {
  const L = [lineup(ta), lineup(tb)];
  return {
    L,
    name: [ta.name, tb.name],
    gk: (side) => (L[side].find((p) => p.pos === 'GK') || L[side][0]).name,
    shooter: (side) => weighted(L[side], (p) => W[p.pos][0] ** 1.5 * Math.max(1, p.ovr - 45)).name,
    mid: (side) => weighted(L[side], (p) => W[p.pos][1] * Math.max(1, p.ovr - 45)).name,
  };
};

// 경기 한 구간(0~90분 또는 90~120분)의 중계 문장: 필드 골·코너킥 골, 놓친 슈팅, 분위기
// 페널티킥·프리킥은 키커를 정한 뒤 oppLine 으로 따로 붙음
// 반환: [{ min, kind, side, text }] (kind: kickoff·goal·chance·flavor·half·ft·et·etft)
export function segmentFeed(st, ta, tb, from, to) {
  const c = ctx(ta, tb);
  const len = (to - from) / 90;
  const feed = [];
  if (from === 0) {
    feed.push({ min: 0, kind: 'kickoff', side: null, text: `킥오프! ${c.name[0]} 대 ${c.name[1]}의 경기가 시작됩니다.` });
    for (const h of st.hot || []) {
      feed.push({ min: 0, kind: 'flavor', side: h.side, order: 0.5, text: `오늘 ${h.name}의 몸놀림이 유난히 가벼워 보입니다.` });
    }
  }
  for (const e of st.events) {
    if (e.min <= from || e.min > to || e.type === 'pk' || e.type === 'fk') continue;
    const text = e.type
      ? pick(GOAL_SET[e.type])(e.scorer, e.assist)
      : e.assist
        ? pick(GOAL_ASSIST)(e.scorer, e.assist)
        : pick(GOAL_SOLO)(e.scorer);
    feed.push({ min: e.min, kind: 'goal', side: e.side, text, scorer: e.scorer, assist: e.assist, set: e.type || null });
  }
  [0, 1].forEach((side) => {
    const misses = poissonN(st.lam[side] * 4.5 * len) + (from === 0 ? 2 : 0);
    for (let i = 0; i < misses; i++) {
      const min = randMin(from, to);
      if (Math.random() < 0.15) {
        const m = pick(MISS_SET.ck);
        const taker = st.T[side].ck;
        const h = c.shooter(side);
        feed.push({ min, kind: 'chance', side, text: m.t(taker, c.gk(1 - side), h), shooter: h, assist: taker, out: m.out, set: 'ck' });
        continue;
      }
      const m = pick(MISS);
      const sh = c.shooter(side);
      feed.push({ min, kind: 'chance', side, text: m.t(sh, c.gk(1 - side)), shooter: sh, out: m.out });
    }
  });
  for (let i = 0; i < Math.round((4 + Math.random() * 3) * len); i++) {
    const side = Math.random() < st.poss / 100 ? 0 : 1;
    feed.push({ min: randMin(from, to), kind: 'flavor', side, text: pick(FLAVOR)(c.mid(side)) });
  }
  if (from === 0) feed.push({ min: 45, kind: 'half', side: null, text: '전반전 종료 휘슬이 울립니다.', order: 1 });
  else feed.push({ min: 105, kind: 'half', side: null, text: '연장 전반 종료.', order: 1 });
  return feed;
}

// 키커를 정한 페널티킥·프리킥 결과 문장
export function oppLine(st, o, ta, tb) {
  const c = ctx(ta, tb);
  if (o.ok) {
    return { min: o.min, kind: 'goal', side: o.side, order: 0.7, text: pick(GOAL_SET[o.type])(o.taker), scorer: o.taker, assist: null, set: o.type };
  }
  const m = pick(MISS_SET[o.type]);
  return { min: o.min, kind: 'chance', side: o.side, order: 0.7, text: m.t(o.taker, c.gk(1 - o.side)), shooter: o.taker, out: m.out, set: o.type };
}

export const sortFeed = (feed) => feed.sort((a, b) => a.min - b.min || (a.order || 0) - (b.order || 0));

function poissonN(l) {
  const L = Math.exp(-l);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > L);
  return k - 1;
}
