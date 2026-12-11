import Pitch from './Pitch.jsx';
import PlayerPhoto from './PlayerPhoto.jsx';
import { formationById } from '../game/positions.js';

// 팀 상세: 피치 + 선수별 출신(팀/시즌) 목록
export default function TeamView({ team }) {
  const f = formationById(team.formation);
  return (
    <div className="team-view">
      <Pitch formationId={team.formation} picks={team.picks} />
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
                {p.teamName}{p.land && ` (${p.land})`} {p.seasonLabel}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
