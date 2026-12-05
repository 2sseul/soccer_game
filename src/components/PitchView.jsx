// 2D 경기장 연출: 결과는 이미 정해져 있고, 중계 시계(분)와 이벤트(골·슈팅)에 맞춰 선수 22명과 공을 움직임
// 좌표: 가로 105 × 세로 68 (홈 = 왼쪽에서 오른쪽으로 공격)
import { useEffect, useMemo, useRef, useState } from 'react';
import { formationById } from '../game/positions.js';
import { W } from '../game/sim.js';
import { photoMap, photoUrl } from '../game/data.js';

const PW = 105;
const PH = 68;
const GOAL_Y = PH / 2;
const DIR = [1, -1]; // 공격 방향

const rand = (a, b) => a + Math.random() * (b - a);
const pickW = (arr, wf) => {
  const ws = arr.map(wf);
  let r = Math.random() * ws.reduce((x, y) => x + y, 0);
  for (let i = 0; i < arr.length; i++) {
    r -= ws[i];
    if (r <= 0) return arr[i];
  }
  return arr[arr.length - 1];
};

// 포메이션 기본 위치 (fx: 0 = 골키퍼, 1 = 최전방)
function basePlayers(team, side) {
  return formationById(team.formation).slots.map((s) => {
    const fx = Math.max(0, Math.min(1, (90 - s.y) / 76));
    const lat = s.x / 100;
    const x0 = 4 + fx * 44;
    const y0 = 4 + lat * 60;
    const p = team.picks[s.id] || {};
    return {
      key: `${side}-${s.id}`, side, pos: s.pos, fx, name: p.name || '',
      img: photoUrl(p.img || photoMap.get(p.pid)),
      label: (p.name || '').trim().split(/\s+/).pop(),
      bx: side === 0 ? x0 : PW - x0,
      by: side === 0 ? y0 : PH - y0,
    };
  });
}

// 팀 전체가 공 위치를 따라 움직임 (공이 앞으로 가면 라인 전체가 올라가고, 공 쪽 측면으로 좁힘)
// 공격 팀은 앞으로 퍼지고, 수비 팀은 공 가까운 선수 둘이 압박
function layout(players, attackSide, ball) {
  const b = ball || [PW / 2, GOAL_Y];
  const out = {};
  for (const side of [0, 1]) {
    const att = side === attackSide;
    const team = players.filter((p) => p.side === side);
    // 공에서 가까운 수비 선수 2명은 압박하러 붙음
    const press = att
      ? []
      : team
          .filter((p) => p.pos !== 'GK')
          .map((p) => [p, Math.hypot(p.bx - b[0], p.by - b[1])])
          .sort((x, y) => x[1] - y[1])
          .slice(0, 2)
          .map(([p]) => p);
    for (const p of team) {
      const k = 0.25 + 0.75 * p.fx; // 골키퍼는 덜 움직임
      let x = p.bx + (b[0] - PW / 2) * 0.55 * k + (att ? 9 : -4) * k * DIR[side];
      let y = p.by + (b[1] - p.by) * (p.pos === 'GK' ? 0.15 : 0.22);
      if (att && p.fx > 0.6) x += rand(0, 6) * DIR[side]; // 공격수 침투
      if (press.includes(p)) {
        x += (b[0] - x) * 0.6;
        y += (b[1] - y) * 0.6;
      }
      if (p.pos === 'GK') x = Math.max(2, Math.min(PW - 2, side === 0 ? Math.min(x, 16) : Math.max(x, PW - 16)));
      out[p.key] = [Math.max(3, Math.min(PW - 3, x + rand(-2, 2))), Math.max(4, Math.min(PH - 5, y + rand(-2, 2)))];
    }
  }
  return out;
}

const goalX = (side) => (side === 0 ? PW : 0); // side 팀이 공격하는 골대

export default function PitchView({ teams, feed, clock, playing, stepMs, kick, kickMs, colors }) {
  const players = useMemo(() => [...basePlayers(teams[0], 0), ...basePlayers(teams[1], 1)], [teams]);
  const byName = (side, name) => players.find((p) => p.side === side && p.name === name);
  const gkOf = (side) => players.find((p) => p.side === side && p.pos === 'GK');
  const kickoff = () => ({ pos: layout(players, 0, null), ball: [PW / 2, GOAL_Y], holder: null, flash: null, att: 0 });
  const [frame, setFrame] = useState(kickoff);
  const st = useRef({ att: 0, holder: null });
  const timers = useRef([]);
  const later = (ms, fn) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const show = (att, holderP, ballXY, flash = null, extraPos = null) => {
    st.current = { att, holder: holderP?.key || null };
    const near = holderP ? (extraPos?.[holderP.key] || [holderP.bx + DIR[att] * 10, holderP.by]) : null;
    const pos = { ...layout(players, att, ballXY || near || [PW / 2, GOAL_Y]), ...(extraPos || {}) };
    if (holderP) {
      const hp = pos[holderP.key];
      st.current.ball = hp;
      setFrame({ pos, ball: ballXY || [hp[0] + DIR[att] * 2.4, hp[1] + 2], holder: holderP.key, flash, att });
    } else setFrame({ pos, ball: ballXY || [PW / 2, GOAL_Y], holder: null, flash, att });
  };

  // 공격 진영 쪽 선수에게 공을 보냄
  const forwardMan = (side, minFx = 0.5) =>
    pickW(players.filter((p) => p.side === side && p.fx >= minFx && p.pos !== 'GK'), (p) => W[p.pos][0] + 0.2);

  // 분이 바뀔 때마다 한 장면
  useEffect(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (!playing) return;
    if (clock === 0 || clock === 46 || clock === 91 || clock === 106) {
      setFrame(kickoff());
      st.current = { att: clock === 46 || clock === 106 ? 1 : 0, holder: null };
      return;
    }
    const now = feed.filter((f) => f.min === clock && (f.kind === 'goal' || f.kind === 'chance'));
    const ev = now.find((f) => f.kind === 'goal') || now[0];
    if (!ev) {
      // 평소: 공을 앞으로 운반하며 패스, 가끔 뺏기거나 백패스
      let { att, ball } = st.current;
      ball = ball || [PW / 2, GOAL_Y];
      const toGoal = (goalX(att) - ball[0]) * DIR[att]; // 상대 골대까지 남은 거리
      let target;
      if (Math.random() < 0.2) {
        att = 1 - att; // 공을 뺏김 (그 자리에서)
        target = [ball[0] + rand(-3, 3), ball[1] + rand(-4, 4)];
      } else if (toGoal < 22 && Math.random() < 0.5) {
        target = [ball[0] - DIR[att] * rand(10, 22), rand(10, PH - 10)]; // 백패스·전환
      } else {
        target = [ball[0] + DIR[att] * rand(4, 14), Math.max(6, Math.min(PH - 6, ball[1] + rand(-16, 16)))];
      }
      target[0] = Math.max(8, Math.min(PW - 8, target[0]));
      const pos = layout(players, att, target);
      // 목표 지점에서 가장 가까운 같은 팀 선수가 받음
      const recv = players
        .filter((p) => p.side === att && p.pos !== 'GK')
        .map((p) => [p, Math.hypot(pos[p.key][0] - target[0], pos[p.key][1] - target[1])])
        .sort((x, y) => x[1] - y[1])[0][0];
      pos[recv.key] = [target[0] - DIR[att] * 1.5, target[1]];
      st.current = { att, holder: recv.key, ball: target };
      setFrame({ pos, ball: [target[0] + DIR[att] * 1, target[1] + 2], holder: recv.key, flash: null, att });
      return;
    }
    const side = ev.side;
    const T = stepMs; // 이 장면에 쓸 시간 (시계가 이만큼 기다려 줌)
    // 세트피스: 키커가 공 놓인 자리에서 시작 (페널티킥 = 페널티 지점, 프리킥 = 아크 근처, 코너킥 = 코너 → 크로스 → 헤더)
    if (ev.set) {
      const gx = goalX(side);
      const takerName = ev.set === 'ck' ? ev.assist : ev.scorer || ev.shooter;
      const taker = byName(side, takerName) || forwardMan(side, 0.5);
      const spot =
        ev.set === 'pk' ? [gx - DIR[side] * 11, GOAL_Y]
          : ev.set === 'fk' ? [gx - DIR[side] * rand(20, 26), GOAL_Y + rand(-12, 12)]
            : [gx - DIR[side] * 1.5, Math.random() < 0.5 ? 2.5 : PH - 2.5];
      show(side, taker, spot, null, { [taker.key]: [spot[0] - DIR[side] * 2, spot[1]] });
      let shotFrom = spot;
      if (ev.set === 'ck') {
        const hName = ev.kind === 'goal' ? ev.scorer : ev.shooter;
        const header = byName(side, hName) || forwardMan(side, 0.6);
        shotFrom = [gx - DIR[side] * rand(5, 9), GOAL_Y + rand(-6, 6)];
        later(T * 0.3, () => show(side, header, shotFrom, null, { [header.key]: shotFrom }));
      }
      later(T * 0.55, () => {
        const gk = gkOf(1 - side);
        setFrame((f) => {
          let ball;
          let holder = null;
          if (ev.kind === 'goal') ball = [gx + DIR[side] * 1.2, GOAL_Y + rand(-2.5, 2.5)];
          else if (ev.out === 'save') [ball, holder] = [f.pos[gk.key], gk.key];
          else if (ev.out === 'block') ball = [shotFrom[0] + DIR[side] * 5, shotFrom[1]];
          else ball = [gx + DIR[side] * 1.5, GOAL_Y + (Math.random() < 0.5 ? -7 : 7)];
          return { ...f, ball, holder, flash: ev.kind === 'goal' ? null : f.flash };
        });
      });
      if (ev.kind === 'goal') {
        later(T * 0.62, () => setFrame((f) => ({ ...f, flash: side })));
        later(T * 0.92, () => {
          st.current = { att: 1 - side, holder: null };
          setFrame({ ...kickoff(), att: 1 - side });
        });
      }
      return;
    }
    if (ev.kind === 'goal') {
      const scorer = byName(side, ev.scorer) || forwardMan(side, 0.7);
      const assist = ev.assist ? byName(side, ev.assist) : forwardMan(side, 0.4);
      show(side, assist);
      later(T * 0.3, () => {
        const sx = goalX(side) - DIR[side] * rand(8, 16);
        const p = { [scorer.key]: [sx, GOAL_Y + rand(-9, 9)] };
        show(side, scorer, null, null, p);
      });
      later(T * 0.55, () => setFrame((f) => ({ ...f, ball: [goalX(side) + DIR[side] * 1.2, GOAL_Y + rand(-2.5, 2.5)], holder: null })));
      later(T * 0.62, () => setFrame((f) => ({ ...f, flash: side })));
      later(T * 0.92, () => {
        st.current = { att: 1 - side, holder: null };
        setFrame({ ...kickoff(), att: 1 - side });
      });
    } else {
      const sh = byName(side, ev.shooter) || forwardMan(side, 0.6);
      const sx = goalX(side) - DIR[side] * rand(10, 20);
      show(side, sh, null, null, { [sh.key]: [sx, GOAL_Y + rand(-12, 12)] });
      later(T * 0.45, () => {
        const gk = gkOf(1 - side);
        setFrame((f) => {
          let target;
          if (ev.out === 'save') target = f.pos[gk.key];
          else if (ev.out === 'post') target = [goalX(side), GOAL_Y + (Math.random() < 0.5 ? -3.6 : 3.6)];
          else if (ev.out === 'block') target = [sx + DIR[side] * 4, f.ball[1]];
          else target = [goalX(side) + DIR[side] * 1.5, GOAL_Y + (Math.random() < 0.5 ? -7 : 7)];
          return { ...f, ball: target, holder: ev.out === 'save' ? gk.key : null };
        });
      });
    }
  }, [clock, playing]); // eslint-disable-line react-hooks/exhaustive-deps

  // 승부차기: 키커가 페널티 지점에, 골키퍼는 골라인에
  useEffect(() => {
    if (!kick) return;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    const side = kick.side;
    const gk = gkOf(1 - side);
    const taker = byName(side, kick.name);
    const spot = [goalX(side) - DIR[side] * 11, GOAL_Y];
    // 키커와 골키퍼만 보여 줌
    const gkX = goalX(side) - DIR[side] * 4;
    const pos = { [gk.key]: [gkX, GOAL_Y] };
    if (taker) pos[taker.key] = [spot[0] - DIR[side] * 3, GOAL_Y];
    setFrame((f) => ({ pos: { ...f.pos, ...pos }, ball: spot, holder: taker?.key || null, flash: null, att: side, only: [gk.key, taker?.key] }));
    later(kickMs * 0.4, () =>
      setFrame((f) => {
        const dy = Math.random() < 0.5 ? -2.5 : 2.5;
        const gkPos = [gkX, GOAL_Y + (kick.ok ? -dy : dy) * 1.6];
        const ball = kick.ok ? [goalX(side) + DIR[side] * 1, GOAL_Y + dy] : gkPos;
        return { ...f, ball, holder: null, pos: { ...f.pos, [gk.key]: gkPos }, flash: kick.ok ? side : null };
      }),
    );
  }, [kick]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = Math.max(120, Math.min(900, stepMs * 0.9));
  const pct = ([x, y]) => ({ left: `${(x / PW) * 100}%`, top: `${(y / PH) * 100}%` });
  return (
    <div className="pitch2d">
      <div className="p2-field">
        <svg viewBox={`0 0 ${PW} ${PH}`} preserveAspectRatio="none">
          <rect x="0" y="0" width={PW} height={PH} className="p2-grass" />
          {[...Array(7)].map((_, i) => (
            <rect key={i} x={i * 15} y="0" width="7.5" height={PH} className="p2-stripe" />
          ))}
          <g className="p2-lines">
            <rect x="0.5" y="0.5" width={PW - 1} height={PH - 1} />
            <line x1={PW / 2} y1="0.5" x2={PW / 2} y2={PH - 0.5} />
            <circle cx={PW / 2} cy={GOAL_Y} r="9.15" />
            <rect x="0.5" y={GOAL_Y - 20.15} width="16.5" height="40.3" />
            <rect x={PW - 17} y={GOAL_Y - 20.15} width="16.5" height="40.3" />
            <rect x="0.5" y={GOAL_Y - 9.15} width="5.5" height="18.3" />
            <rect x={PW - 6} y={GOAL_Y - 9.15} width="5.5" height="18.3" />
          </g>
          <rect x="0" y={GOAL_Y - 3.66} width="1" height="7.32" className="p2-goal" />
          <rect x={PW - 1} y={GOAL_Y - 3.66} width="1" height="7.32" className="p2-goal" />
        </svg>
        {players.filter((p) => !frame.only || frame.only.includes(p.key)).map((p) => (
          <div
            key={p.key}
            className={`p2-man ${frame.holder === p.key ? 'p2-holder' : ''}`}
            style={{ ...pct(frame.pos[p.key] || [p.bx, p.by]), transitionDuration: `${move}ms`, '--tc': p.pos === 'GK' ? colors[p.side].gk : colors[p.side].main }}
          >
            <span className="p2-face">
              {p.img ? <img src={p.img} alt="" referrerPolicy="no-referrer" decoding="async" /> : <i>{p.label.slice(0, 2)}</i>}
            </span>
            <span className="p2-label">{p.label}</span>
          </div>
        ))}
        <div className="p2-ball" style={{ ...pct(frame.ball), transitionDuration: `${Math.max(100, move * 0.7)}ms` }} />
        {frame.flash !== null && <div className="p2-flash" style={{ color: colors[frame.flash].main }}>GOAL!</div>}
      </div>
    </div>
  );
}
