import { GROUP_NAMES, koStages, playerStats, STAGE_NAME, standings } from '../game/worldcup.js';
import PlayerPhoto from './PlayerPhoto.jsx';

export function GroupsView({ wc, onOpen }) {
  return (
    <div className="groups">
      {wc.groups.map((_, g) => {
        const st = standings(wc, g);
        const ms = wc.matches.filter((m) => m.stage === 'group' && m.group === g);
        return (
          <div key={g} className="group-card">
            <div className="group-title">{GROUP_NAMES[g]}조</div>
            <table className="table">
              <thead>
                <tr>
                  <th />
                  <th className="l">팀</th>
                  <th>경기</th>
                  <th>승</th>
                  <th>무</th>
                  <th>패</th>
                  <th>득실</th>
                  <th>승점</th>
                </tr>
              </thead>
              <tbody>
                {st.map((r, i) => (
                  <tr key={r.t} className={i < 2 && r.p === 3 ? 'qual' : ''}>
                    <td>{i + 1}</td>
                    <td className="l ellipsis">{wc.teams[r.t].name}</td>
                    <td>{r.p}</td>
                    <td>{r.w}</td>
                    <td>{r.d}</td>
                    <td>{r.l}</td>
                    <td>{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                    <td>
                      <b>{r.pts}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="mini-matches">
              {ms.map((m) => (
                <MatchLine key={m.id} m={m} wc={wc} onOpen={onOpen} />
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function MatchLine({ m, wc, onOpen }) {
  const r = m.result;
  return (
    <li>
      <button className="match-line" disabled={!r} onClick={() => onOpen(m)}>
        <span className={`ml-team r ${r?.winner === 0 || (r && r.ga > r.gb) ? 'win' : ''}`}>{wc.teams[m.a].name}</span>
        <span className="ml-score">{r ? `${r.ga}:${r.gb}` : 'vs'}</span>
        <span className={`ml-team ${r && r.gb > r.ga ? 'win' : ''}`}>{wc.teams[m.b].name}</span>
      </button>
    </li>
  );
}

export function BracketView({ wc, onOpen }) {
  return (
    <div className="bracket">
      {koStages(wc).map(([stage, n]) => {
        const ms = wc.matches.filter((m) => m.stage === stage);
        return (
          <div key={stage} className={`b-col b-${stage}`}>
            <div className="b-title">{STAGE_NAME[stage]}</div>
            <div className="b-list">
            {Array.from({ length: n }, (_, i) => {
              const m = ms[i];
              if (!m) {
                return (
                  <div key={i} className="b-match b-empty">
                    <div className="b-row">미정</div>
                    <div className="b-row">미정</div>
                  </div>
                );
              }
              const r = m.result;
              return (
                <button key={m.id} className="b-match" disabled={!r} onClick={() => onOpen(m)}>
                  {[0, 1].map((side) => (
                    <div key={side} className={`b-row ${r && r.winner === side ? 'win' : ''} ${r && r.winner !== side ? 'lose' : ''}`}>
                      <span className="ellipsis">{wc.teams[side === 0 ? m.a : m.b].name}</span>
                      <span className="b-score">
                        {r ? (side === 0 ? r.ga : r.gb) : ''}
                        {r?.pens ? <small> ({side === 0 ? r.pens.a : r.pens.b})</small> : null}
                      </span>
                    </div>
                  ))}
                </button>
              );
            })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const LEADER_KINDS = [
  ['goals', '득점왕', '골', '⚽'],
  ['assists', '도움왕', '도움', '🅰️'],
  ['mom', 'MOM 최다', '회', '⭐'],
];

// 우승 화면용: 부문별 1위 카드
export function Leaders({ wc }) {
  const st = playerStats(wc);
  return (
    <div className="leaders">
      {LEADER_KINDS.map(([k, title, unit, icon]) => {
        const top = st[k][0];
        return (
          <div key={k} className="leader-card">
            <div className="leader-title">
              {icon} {title}
            </div>
            {top ? (
              <>
                <PlayerPhoto player={top.player} size={52} />
                <div className="leader-name">{top.name}</div>
                <div className="leader-team">{wc.teams[top.t].name}</div>
                <div className="leader-val">
                  {top[k]}
                  {unit}
                </div>
              </>
            ) : (
              <div className="muted">기록 없음</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// 개인 기록 탭: 부문별 순위표
export function StatsView({ wc }) {
  const st = playerStats(wc);
  const played = wc.matches.some((m) => m.result);
  if (!played) return <p className="muted center pad">경기가 시작되면 개인 기록이 쌓여요.</p>;
  return (
    <div className="stats-view">
      {LEADER_KINDS.map(([k, title, unit, icon]) => (
        <div key={k} className="stat-board">
          <div className="group-title">
            {icon} {title}
          </div>
          <ol className="stat-list">
            {st[k].slice(0, 10).map((r, i) => (
              <li key={`${r.t}|${r.name}`} className={i === 0 ? 'first' : ''}>
                <span className="sl-rank">{i + 1}</span>
                <PlayerPhoto player={r.player} size={34} ring={false} />
                <span className="sl-main">
                  <b className="ellipsis">{r.name}</b>
                  <small className="muted ellipsis">{wc.teams[r.t].name}</small>
                </span>
                <span className="sl-val">
                  {r[k]}
                  <small>{unit}</small>
                </span>
              </li>
            ))}
            {!st[k].length && <li className="muted">기록 없음</li>}
          </ol>
        </div>
      ))}
    </div>
  );
}
