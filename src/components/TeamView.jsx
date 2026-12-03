import Pitch from './Pitch.jsx';
import { Ovr } from './ui.jsx';
import PlayerPhoto from './PlayerPhoto.jsx';
import { formationById } from '../game/positions.js';
import { ratings } from '../game/sim.js';

// 팀 상세: 피치 + 선수별 출신(팀/시즌) 목록
export default function TeamView({ team }) {
  const f = formationById(team.formation);
  const r = ratings(team);
  return (
    <div className="team-view">
      <Pitch formationId={team.formation} picks={team.picks} />
      <div className="rating-row">
        <span>OVR <Ovr value={r.ovr} /></span>
        <span>공격 <b>{r.att}</b></span>
        <span>중원 <b>{r.mid}</b></span>
        <span>수비 <b>{r.def}</b></span>
      </div>
      <ul className="roster">
        {f.slots.map((s) => {
          const p = team.picks[s.id];
          if (!p) return null;
          return (
            <li key={s.id}>
              <span className="roster-pos">{s.pos}</span>
              <PlayerPhoto player={p} size={36} ring={false} />
              <span className="roster-name">{p.name}</span>
              <span className="roster-from">
                {p.teamName} {p.seasonLabel}
              </span>
              <Ovr value={p.ovr} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
