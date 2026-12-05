// 경기 문자중계: 미리 계산된 결과(wc.live)를 분 단위로 공개
// 페널티킥·프리킥 기회가 오면 시계를 멈추고 찰 선수를 고름 → 그 선수 OVR 로 성공 여부가 정해짐
// 승부차기까지 가면 양 팀 키커 5명을 고르고, 한 명씩 차는 장면을 보여 줌
import { useEffect, useMemo, useRef, useState } from 'react';
import { Ovr } from './ui.jsx';
import PlayerPhoto from './PlayerPhoto.jsx';
import PitchView from './PitchView.jsx';
import { lineup, rankTakers, recommendedTakers, setPieceChance } from '../game/sim.js';
import { sfx } from '../sfx.js';

const SPEEDS = [1, 2, 4];
const MS_PER_MIN = 260; // 1배속: 90분 ≈ 23초
const MS_PER_KICK = 1300;
// 경기장 연출을 위해 골·슈팅이 있는 분에는 시계가 조금 더 기다림
const EXTRA_GOAL = 1900;
const EXTRA_CHANCE = 800;
const COLORS = [
  { main: '#3b82f6', gk: '#a5f3fc' },
  { main: '#ef4444', gk: '#fde047' },
];

export default function LiveMatch({ match, live, teams, stageLabel, onPens, onSetPiece, onSegmentEnd, onFinish, onHide }) {
  const A = teams[match.a];
  const B = teams[match.b];
  const r = live.result; // 경기가 끝나야 생김 (예전 버전에서 시작한 중계는 처음부터 있음)
  const end = live.end ?? (r?.et ? 120 : 90);
  const [speed, setSpeed] = useState(1);
  const [clock, setClock] = useState(0);
  const [kicks, setKicks] = useState(0); // 공개한 승부차기 킥 수
  const [pickSide, setPickSide] = useState(0);
  const [orders, setOrders] = useState([[], []]);
  const [showPitch, setShowPitch] = useState(true);
  const seenGoals = useRef(0);

  const opps = live.st?.opps || [];
  // 다음 분에 키커를 정해야 하는 페널티킥·프리킥이 있으면 시계를 멈춤
  const oppNow = clock < end ? opps.find((o) => !o.taker && o.min <= clock + 1) : null;
  const inMatch = clock < end || !r;
  const playing = inMatch && !oppNow;
  const needPick = !inMatch && r.pending && !live.orders;
  const kickSeq = useMemo(() => {
    if (!r?.pens?.seq) return [];
    const out = [];
    const [a, b] = r.pens.seq;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (a[i]) out.push({ side: 0, n: i + 1, ...a[i] });
      if (b[i]) out.push({ side: 1, n: i + 1, ...b[i] });
    }
    return out;
  }, [r?.pens]);
  const pensRunning = !inMatch && !needPick && kicks < kickSeq.length;
  const done = !inMatch && !needPick && !pensRunning;

  // 시계 (이번 분에 골·슈팅 장면이 있으면 그만큼 더 기다림)
  const stepMs = useMemo(() => {
    if (!showPitch) return MS_PER_MIN / speed;
    const now = live.feed.filter((f) => f.min === clock);
    const extra = now.some((f) => f.kind === 'goal') ? EXTRA_GOAL : now.some((f) => f.kind === 'chance') ? EXTRA_CHANCE : 0;
    return (MS_PER_MIN + extra) / speed;
  }, [clock, speed, live.feed, showPitch]);
  useEffect(() => {
    if (!playing || clock >= end) return undefined;
    const t = setTimeout(() => setClock((c) => Math.min(end, c + 1)), stepMs);
    return () => clearTimeout(t);
  }, [clock, playing, stepMs, end]);
  // 90분·120분: 연장전으로 갈지, 결과 확정할지 (한 구간에 한 번만)
  const segDone = useRef(0);
  useEffect(() => {
    if (clock >= end && !r && segDone.current !== end) {
      segDone.current = end;
      onSegmentEnd();
    }
  }, [clock, end, r, onSegmentEnd]);
  useEffect(() => {
    if (oppNow) sfx.whistle();
  }, [oppNow?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // 승부차기 한 명씩
  useEffect(() => {
    if (!pensRunning) return undefined;
    const t = setTimeout(() => setKicks((k) => k + 1), (kicks === 0 ? 700 : MS_PER_KICK) / speed);
    return () => clearTimeout(t);
  }, [kicks, pensRunning, speed]);

  const visible = live.feed.filter((f) => f.min <= clock);
  const score = [0, 1].map((side) => visible.filter((f) => f.kind === 'goal' && f.side === side).length);

  // 효과음: 골, 휘슬
  const goalsNow = score[0] + score[1];
  useEffect(() => {
    if (goalsNow > seenGoals.current) sfx.goal();
    seenGoals.current = goalsNow;
  }, [goalsNow]);
  useEffect(() => {
    if (clock === 45 || clock === end) sfx.whistle();
  }, [clock, end]);
  useEffect(() => {
    if (kicks === 0) return;
    const k = kickSeq[kicks - 1];
    if (k.ok) sfx.place(false);
    else sfx.stop();
  }, [kicks, kickSeq]);
  useEffect(() => {
    if (done && r?.pens) sfx.fanfare();
  }, [done, r?.pens]);

  // 건너뛰기: 다음 페널티킥·프리킥 직전까지, 없으면 이 구간 끝까지
  const nextOpp = opps.find((o) => !o.taker && o.min > clock);
  const skip = () => {
    sfx.unlock();
    if (inMatch) setClock(nextOpp ? Math.max(clock, nextOpp.min - 1) : end);
    else if (pensRunning) setKicks(kickSeq.length);
  };

  const shownKicks = kickSeq.slice(0, kicks);
  const pensScore = [0, 1].map((side) => shownKicks.filter((k) => k.side === side && k.ok).length);
  const feedLines = [
    ...visible.map((f) => ({ ...f, key: `f${f.min}-${f.kind}-${f.text}` })),
    ...shownKicks.map((k, i) => ({
      key: `k${i}`, kind: k.ok ? 'pen-ok' : 'pen-no', side: k.side, min: null,
      text: `${k.side === 0 ? A.name : B.name} ${k.n}번 키커 ${k.name} — ${k.ok ? '성공!' : '실축!'}`,
    })),
  ].reverse();

  const winnerName = r?.winner === 0 ? A.name : r?.winner === 1 ? B.name : null;

  return (
    <div className="modal-bg live-bg">
      <div className="modal live">
        <div className="modal-head">
          <h3>📻 {stageLabel}</h3>
          <button className="icon-btn" onClick={onHide} aria-label="닫기">
            ✕
          </button>
        </div>
        <div className="live-board">
          <div className={`lb-team ${done && r?.winner === 0 ? 'win' : ''}`}>
            <i className="lb-dot" style={{ background: COLORS[0].main }} /> {A.name}
          </div>
          <div className="lb-score">
            {score[0]} : {score[1]}
            {r?.pens && !inMatch && !needPick && (
              <small>
                PK {pensScore[0]} : {pensScore[1]}
              </small>
            )}
          </div>
          <div className={`lb-team ${done && r?.winner === 1 ? 'win' : ''}`}>
            <i className="lb-dot" style={{ background: COLORS[1].main }} /> {B.name}
          </div>
          <div className="lb-clock">
            {oppNow
              ? `${oppNow.min}' ${oppNow.type === 'pk' ? '페널티킥' : '프리킥'} 키커 선택`
              : inMatch
                ? `${clock}'`
                : needPick
                  ? '승부차기 키커 선택'
                  : pensRunning
                    ? '승부차기'
                    : '종료'}
          </div>
        </div>

        {showPitch && !needPick && (
          <PitchView
            teams={[A, B]}
            feed={live.feed}
            clock={clock}
            playing={inMatch}
            stepMs={stepMs}
            kick={pensRunning ? kickSeq[kicks] : null}
            kickMs={MS_PER_KICK / speed}
            colors={COLORS}
          />
        )}
        {oppNow ? (
          <SetPiecePicker
            key={oppNow.id}
            opp={oppNow}
            team={oppNow.side === 0 ? A : B}
            players={live.st.L[oppNow.side]}
            onPick={(name) => {
              sfx.select();
              onSetPiece(oppNow.id, name);
            }}
          />
        ) : needPick ? (
          <PenaltyPicker
            key={pickSide}
            team={pickSide === 0 ? A : B}
            sideLabel={`${pickSide + 1}/2`}
            value={orders[pickSide]}
            onChange={(o) => setOrders((cur) => cur.map((x, i) => (i === pickSide ? o : x)))}
            onConfirm={() => {
              sfx.select();
              if (pickSide === 0) setPickSide(1);
              else onPens(orders);
            }}
          />
        ) : (
          <>
            <ul className="live-feed">
              {feedLines.map((f) => (
                <li key={f.key} className={`lf-${f.kind} ${f.side === 0 ? 'lf-a' : f.side === 1 ? 'lf-b' : ''}`}>
                  {f.min !== null && <span className="lf-min">{f.min}'</span>}
                  <span className="lf-text">
                    {f.kind === 'goal' && <b>⚽ 골! </b>}
                    {f.side !== null && f.kind !== 'goal' && f.kind.startsWith('pen') === false && (
                      <span className="lf-team">{f.side === 0 ? A.name : B.name} · </span>
                    )}
                    {f.text}
                  </span>
                </li>
              ))}
            </ul>
            <div className="live-controls">
              {done ? (
                <button className="btn btn-gold btn-block" onClick={onFinish}>
                  {winnerName ? `🏁 ${winnerName} 승리 · 결과 보기` : '🏁 결과 보기'}
                </button>
              ) : (
                <>
                  <div className="speed">
                    {SPEEDS.map((s) => (
                      <button key={s} className={`btn btn-sm ${speed === s ? 'btn-blue' : 'btn-ghost'}`} onClick={() => setSpeed(s)}>
                        {s}배속
                      </button>
                    ))}
                  </div>
                  <button className="btn btn-ghost btn-sm" onClick={() => setShowPitch((v) => !v)}>
                    {showPitch ? '📝 중계만' : '🏟 경기장'}
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={skip}>
                    ⏭ {inMatch ? (nextOpp ? '다음 세트피스까지' : end === 120 ? '연장 끝까지' : '90분까지') : '승부차기 끝까지'}
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// 키커 5명 순서 고르기: 누른 순서대로 1~5번
function PenaltyPicker({ team, sideLabel, value, onChange, onConfirm }) {
  const L = useMemo(() => lineup(team), [team]);
  const rec = useMemo(() => recommendedTakers(L).map((p) => p.name), [L]);
  // 추천 순서대로, 추천에 없는 골키퍼는 맨 아래
  const rank = (n) => (rec.includes(n) ? rec.indexOf(n) : 99);
  const sorted = useMemo(() => [...L].sort((a, b) => rank(a.name) - rank(b.name)), [L, rec]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (name) => {
    sfx.select();
    if (value.includes(name)) onChange(value.filter((n) => n !== name));
    else if (value.length < 5) onChange([...value, name]);
  };
  return (
    <div className="pen-pick">
      <p className="hint center">
        <b>{team.name}</b> 키커 5명을 차는 순서대로 누르세요 ({sideLabel})
        <br />
        <small className="muted">5명이 다 차고도 같으면 나머지 선수가 추천 순서로 이어서 차요.</small>
      </p>
      <ul className="player-list">
        {sorted.map((p) => {
          const n = value.indexOf(p.name);
          return (
            <li key={p.slot}>
              <button className={`player-row ${n >= 0 ? 'selected' : ''}`} onClick={() => toggle(p.name)}>
                <span className="pen-no">{n >= 0 ? n + 1 : ''}</span>
                <span className="cand-slot">{p.pos}</span>
                <PlayerPhoto player={p} size={36} ring={false} />
                <div className="pr-main">
                  <div className="pr-name">{p.name}</div>
                </div>
                <Ovr value={p.ovr} />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="live-controls">
        <button className="btn btn-ghost" onClick={() => onChange(rec.slice(0, 5))}>
          추천 순서로
        </button>
        <button className="btn btn-gold" disabled={value.length < 5} onClick={onConfirm}>
          {value.length < 5 ? `${value.length}/5 선택` : '확정'}
        </button>
      </div>
    </div>
  );
}

// 페널티킥·프리킥 키커 고르기: 누르면 바로 차요. 성공 확률은 오늘 컨디션이 반영된 OVR 기준
function SetPiecePicker({ opp, team, players, onPick }) {
  const ranked = useMemo(() => rankTakers(players, opp.type), [players, opp.type]);
  const label = opp.type === 'pk' ? '페널티킥' : '프리킥';
  return (
    <div className="pen-pick sp-pick">
      <p className="hint center">
        <b>
          {opp.min}' {team.name} {label}!
        </b>
        <br />
        <small className="muted">찰 선수를 고르세요. 오른쪽 숫자는 성공 확률이에요.</small>
      </p>
      <ul className="player-list">
        {ranked.map((p, i) => (
          <li key={p.slot}>
            <button className={`player-row ${i === 0 ? 'selected' : ''}`} onClick={() => onPick(p.name)}>
              <span className="cand-slot">{p.pos}</span>
              <PlayerPhoto player={p} size={36} ring={false} />
              <div className="pr-main">
                <div className="pr-name">{p.name}</div>
                <div className="pr-meta">{i === 0 ? '추천 · ' : ''}오늘 OVR {p.ovr}</div>
              </div>
              <b className="sp-pct">{Math.round(setPieceChance(opp.type, p.ovr) * 100)}%</b>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
