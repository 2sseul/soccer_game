// 효과음(Web Audio 로 직접 합성 — 음원 파일 없음) + 진동(안드로이드)

const KEY = 'ss-fx';
let prefs = { sound: true, vibe: true };
try {
  prefs = { ...prefs, ...JSON.parse(localStorage.getItem(KEY)) };
} catch {
  /* 기본값 */
}
const listeners = new Set();
export const getFx = () => prefs;
export function setFx(patch) {
  prefs = { ...prefs, ...patch };
  localStorage.setItem(KEY, JSON.stringify(prefs));
  listeners.forEach((fn) => fn(prefs));
}
export const onFxChange = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

let ctx = null;
function audio() {
  if (!prefs.sound) return null;
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone({ freq, dur = 0.1, type = 'sine', vol = 0.2, delay = 0, slideTo, attack = 0.005 }) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise({ dur = 0.3, vol = 0.15, delay = 0, from = 800, to = 3000 }) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + delay;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t);
}

function vibrate(pattern) {
  if (prefs.vibe && navigator.vibrate) navigator.vibrate(pattern);
}

const arp = (notes, gap, opts) => notes.forEach((freq, i) => tone({ freq, delay: i * gap, ...opts }));

export const sfx = {
  // 버튼을 누른 순간 호출해서 오디오 잠금 해제 (모바일 정책)
  unlock: () => audio(),
  // 돌리기 시작: 휘익
  spin: () => {
    noise({ dur: 0.35, vol: 0.12, from: 400, to: 2500 });
    vibrate(15);
  },
  // 릴이 한 칸 넘어갈 때: 틱
  tick: () => tone({ freq: 1000 + Math.random() * 250, dur: 0.03, type: 'square', vol: 0.035 }),
  // 릴 하나가 멈출 때: 딩
  stop: () => {
    tone({ freq: 660, dur: 0.14, type: 'triangle', vol: 0.22 });
    tone({ freq: 990, dur: 0.22, type: 'triangle', vol: 0.18, delay: 0.06 });
    vibrate(40);
  },
  // 결과 공개: 짜잔
  reveal: () => {
    arp([523, 659, 784, 1047], 0.075, { dur: 0.22, type: 'triangle', vol: 0.18 });
    vibrate([30, 50, 70]);
  },
  // 선수 고르기
  select: () => {
    tone({ freq: 1250, dur: 0.05, vol: 0.1 });
    vibrate(10);
  },
  // 자리에 배치: 뿅
  place: (star) => {
    tone({ freq: 260, slideTo: 620, dur: 0.14, vol: 0.25 });
    if (star) {
      arp([1319, 1568, 2093], 0.06, { dur: 0.25, type: 'triangle', vol: 0.12, delay: 0.1 });
      vibrate([40, 40, 40, 40, 120]);
    } else vibrate(25);
  },
  // 팀 완성 / 우승: 팡파레
  fanfare: () => {
    const n = [523, 523, 523, 659, 784, 659, 784, 1047];
    const d = [0, 0.12, 0.24, 0.36, 0.52, 0.7, 0.82, 1.0];
    n.forEach((freq, i) => tone({ freq, delay: d[i], dur: i === n.length - 1 ? 0.6 : 0.16, type: 'sawtooth', vol: 0.09 }));
    n.forEach((freq, i) => tone({ freq: freq / 2, delay: d[i], dur: 0.16, type: 'triangle', vol: 0.1 }));
    vibrate([60, 60, 60, 60, 200]);
  },
  // 골
  goal: () => {
    noise({ dur: 0.9, vol: 0.18, from: 600, to: 1800 });
    arp([784, 1047], 0.1, { dur: 0.3, type: 'triangle', vol: 0.15 });
    vibrate([50, 30, 50]);
  },
  // 휘슬 (경기 종료)
  whistle: () => {
    tone({ freq: 2100, dur: 0.18, type: 'sine', vol: 0.12 });
    tone({ freq: 2100, dur: 0.45, type: 'sine', vol: 0.12, delay: 0.25 });
  },
};
