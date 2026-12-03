import { Modal, Ovr } from './ui.jsx';
import { STAGE_NAME, GROUP_NAMES } from '../game/worldcup.js';
import { ratings } from '../game/sim.js';

export function scoreText(r) {
  if (!r) return 'vs';
  let s = `${r.ga} : ${r.gb}`;
  if (r.pens) s += ` (PK ${r.pens.a}:${r.pens.b})`;
  else if (r.et) s += ' (연장)';
  return s;
}

export default function MatchDetail({ match, teams, onClose }) {
  const A = teams[match.a];
  const B = teams[match.b];
  const r = match.result;
  const stage = match.stage === 'group' ? `${GROUP_NAMES[match.group]}조 ${match.md}차전` : STAGE_NAME[match.stage];
  const ra = ratings(A);
  const rb = ratings(B);
  return (
    <Modal title={stage} onClose={onClose}>
      <div className="md-score">
        <div className={`md-team ${r.winner === 0 ? 'win' : ''}`}>
          <div className="md-name">{A.name}</div>
          <Ovr value={ra.ovr} />
        </div>
        <div className="md-result">
          <div className="md-goals">
            {r.ga} : {r.gb}
          </div>
          {r.pens && (
            <div className="md-sub">
              승부차기 {r.pens.a} : {r.pens.b}
            </div>
          )}
          {!r.pens && r.et && <div className="md-sub">연장 승부</div>}
        </div>
        <div className={`md-team ${r.winner === 1 ? 'win' : ''}`}>
          <div className="md-name">{B.name}</div>
          <Ovr value={rb.ovr} />
        </div>
      </div>

      <ul className="md-events">
        {r.events.length === 0 && <li className="muted center">득점 없음</li>}
        {r.events.map((e, i) => (
          <li key={i} className={e.side === 0 ? 'left' : 'right'}>
            <span className="md-min">{e.min}'</span>
            <span>
              ⚽ <b>{e.scorer}</b>
              {e.assist && <span className="muted"> (도움 {e.assist})</span>}
            </span>
          </li>
        ))}
      </ul>

      {r.pens?.seq && (
        <div className="md-pens">
          {[0, 1].map((side) => (
            <div key={side} className="md-pen-row">
              <span className="md-pen-team">{side === 0 ? A.name : B.name}</span>
              {r.pens.seq[side].map((k, i) => (
                <span key={i} title={k.name} className={`pen ${k.ok ? 'ok' : 'no'}`}>
                  {k.ok ? '●' : '✕'}
                </span>
              ))}
            </div>
          ))}
        </div>
      )}

      {r.stats && (
        <div className="md-stats">
          <StatBar label="점유율" a={r.stats.poss[0]} b={r.stats.poss[1]} suffix="%" />
          <StatBar label="슈팅" a={r.stats.shots[0]} b={r.stats.shots[1]} />
          <StatBar label="기대득점(xG)" a={r.stats.xg[0]} b={r.stats.xg[1]} />
          <StatBar label="공격력" a={ra.att} b={rb.att} />
          <StatBar label="중원" a={ra.mid} b={rb.mid} />
          <StatBar label="수비력" a={ra.def} b={rb.def} />
        </div>
      )}
      {r.mom && (
        <div className="md-mom">
          ⭐ MOM: <b>{r.mom.name}</b> <span className="muted">({r.mom.side === 0 ? A.name : B.name})</span>
        </div>
      )}
    </Modal>
  );
}

function StatBar({ label, a, b, suffix = '' }) {
  const total = a + b || 1;
  return (
    <div className="statbar">
      <div className="statbar-top">
        <span>
          {a}
          {suffix}
        </span>
        <span className="muted">{label}</span>
        <span>
          {b}
          {suffix}
        </span>
      </div>
      <div className="statbar-track">
        <span className="sb-a" style={{ width: `${(a / total) * 100}%` }} />
        <span className="sb-b" style={{ width: `${(b / total) * 100}%` }} />
      </div>
    </div>
  );
}
