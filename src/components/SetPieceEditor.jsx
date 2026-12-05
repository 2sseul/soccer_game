// 세트피스 키커 정하기 (프리킥 · 코너킥 · 페널티킥). 안 고르면 자동(추천 선수)
import { Modal } from './ui.jsx';
import { defaultTakers, lineup } from '../game/sim.js';

const KINDS = [
  ['fk', '프리킥'],
  ['ck', '코너킥'],
  ['pk', '페널티킥'],
];

export default function SetPieceEditor({ entries, onChange, onClose }) {
  return (
    <Modal title="🎯 세트피스 키커" onClose={onClose}>
      <div className="sp-editor">
        <p className="hint">
          키커의 OVR이 높을수록 세트피스 득점이 늘어나요. 정한 키커는 이 대회 동안 계속 유지돼요.
        </p>
        {entries.map(({ idx, team }) => {
          const L = lineup(team);
          const rec = defaultTakers(L);
          const sp = team.setPieces || {};
          const players = L.filter((p) => p.pos !== 'GK').sort((a, b) => b.ovr - a.ovr);
          return (
            <div key={idx} className="sp-team">
              <div className="group-title">{team.name}</div>
              {KINDS.map(([k, label]) => (
                <label key={k} className="sp-row">
                  <span>{label}</span>
                  <select value={sp[k] || ''} onChange={(e) => onChange(idx, { ...sp, [k]: e.target.value || undefined })}>
                    <option value="">자동 (추천: {rec[k]})</option>
                    {players.map((p) => (
                      <option key={p.slot} value={p.name}>
                        {p.name} · {p.pos} · {p.ovr}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          );
        })}
        <button className="btn btn-gold btn-block" onClick={onClose}>
          완료
        </button>
      </div>
    </Modal>
  );
}
