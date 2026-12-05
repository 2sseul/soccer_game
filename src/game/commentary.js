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
  pk: { out: 'save', t: (s, gk) => `페널티킥! ${s}의 슈팅… 골키퍼 ${gk}, 막아냅니다!` },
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

// 반환: [{ min, kind, side, text }] (kind: kickoff·goal·chance·flavor·half·ft·et·etft)
export function buildFeed(result, ta, tb) {
  const L = [lineup(ta), lineup(tb)];
  const name = [ta.name, tb.name];
  const gk = (side) => (L[side].find((p) => p.pos === 'GK') || L[side][0]).name;
  const shooter = (side) => weighted(L[side], (p) => W[p.pos][0] ** 1.5 * Math.max(1, p.ovr - 45)).name;
  const mid = (side) => weighted(L[side], (p) => W[p.pos][1] * Math.max(1, p.ovr - 45)).name;
  const end = result.et ? 120 : 90;

  const feed = [{ min: 0, kind: 'kickoff', side: null, text: `킥오프! ${name[0]} 대 ${name[1]}의 경기가 시작됩니다.` }];
  for (const h of result.hot || []) {
    feed.push({ min: 0, kind: 'flavor', side: h.side, order: 0.5, text: `오늘 ${h.name}의 몸놀림이 유난히 가벼워 보입니다.` });
  }
  for (const e of result.events) {
    const text = e.type
      ? pick(GOAL_SET[e.type])(e.scorer, e.assist)
      : e.assist
        ? pick(GOAL_ASSIST)(e.scorer, e.assist)
        : pick(GOAL_SOLO)(e.scorer);
    feed.push({ min: e.min, kind: 'goal', side: e.side, text, scorer: e.scorer, assist: e.assist, set: e.type || null });
  }
  // 골이 아닌 슈팅 = 기회 장면 (슈팅 수에 맞춤)
  [0, 1].forEach((side) => {
    const goals = side === 0 ? result.ga : result.gb;
    const misses = Math.max(0, (result.stats?.shots?.[side] || goals + 3) - goals);
    for (let i = 0; i < misses; i++) {
      // 슈팅 4개 중 1개 정도는 세트피스 장면 (키커는 팀이 정한 선수)
      const T = result.takers?.[side];
      const r = Math.random();
      if (T && r < 0.25) {
        const type = r < 0.02 ? 'pk' : r < 0.12 ? 'fk' : 'ck';
        const m = type === 'pk' ? MISS_SET.pk : pick(MISS_SET[type]);
        const taker = T[type];
        const h = shooter(side);
        feed.push({
          min: randMin(0, end), kind: 'chance', side, text: m.t(taker, gk(1 - side), h),
          shooter: type === 'ck' ? h : taker, assist: type === 'ck' ? taker : null, out: m.out, set: type,
        });
        continue;
      }
      const m = pick(MISS);
      const sh = shooter(side);
      feed.push({ min: randMin(0, end), kind: 'chance', side, text: m.t(sh, gk(1 - side)), shooter: sh, out: m.out });
    }
  });
  // 분위기 문장 몇 개
  for (let i = 0; i < 4 + Math.floor(Math.random() * 3); i++) {
    const side = Math.random() < (result.stats?.poss?.[0] ?? 50) / 100 ? 0 : 1;
    feed.push({ min: randMin(0, end), kind: 'flavor', side, text: pick(FLAVOR)(mid(side)) });
  }
  feed.push({ min: 45, kind: 'half', side: null, text: '전반전 종료 휘슬이 울립니다.', order: 1 });
  feed.push({ min: 90, kind: 'ft', side: null, text: result.et ? '90분 종료! 승부는 연장전으로 갑니다.' : '경기 종료!', order: 1 });
  if (result.et) {
    feed.push({ min: 105, kind: 'half', side: null, text: '연장 전반 종료.', order: 1 });
    feed.push({
      min: 120, kind: 'etft', side: null, order: 1,
      text: result.pending ? '연장전 종료! 승부차기로 승자를 가립니다.' : '연장전 종료!',
    });
  }
  // 같은 분이면 경기 문장 먼저, 휘슬은 그 분의 마지막
  return feed.sort((a, b) => a.min - b.min || (a.order || 0) - (b.order || 0));
}
