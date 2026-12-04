import { formationById } from '../game/positions.js';
import { shortName } from '../game/data.js';
import { ovrClass } from './ui.jsx';
import PlayerPhoto from './PlayerPhoto.jsx';

function Shirt({ state }) {
  return (
    <svg viewBox="0 0 64 56" className={`shirt shirt-${state}`} aria-hidden="true">
      <path d="M20 4 L8 10 L1 24 L11 29 L14 23 L14 54 L50 54 L50 23 L53 29 L63 24 L56 10 L44 4 Q32 14 20 4 Z" />
    </svg>
  );
}

/**
 * highlight: 강조할 슬롯 id Set (선수 배치 선택 중) — 그 외 빈 슬롯은 흐리게
 * glowOpen: 빈 슬롯 전부 강조 (드래프트 중)
 */
export default function Pitch({ formationId, picks = {}, highlight, glowOpen, onSlotClick, compact, candIds, selectedId }) {
  const f = formationById(formationId);
  if (!f) return null;
  return (
    <div className={`pitch ${compact ? 'pitch-compact' : ''}`}>
      <div className="pitch-lines">
        <div className="pl-half" />
        <div className="pl-circle" />
        <div className="pl-box pl-box-top" />
        <div className="pl-box pl-box-bottom" />
        <div className="pl-small pl-small-top" />
        <div className="pl-small pl-small-bottom" />
      </div>
      {f.slots.map((s) => {
        const p = picks[s.id];
        const hl = highlight?.has(s.id);
        const dim = highlight && !hl;
        const state = p ? 'filled' : hl || (glowOpen && !highlight) ? 'glow' : 'empty';
        const cand = candIds?.has(s.id);
        const clickable = !!onSlotClick && (candIds ? cand : highlight ? hl : true);
        // 누를 수 없는 자리는 버튼이 아닌 div 로: 비활성 버튼은 터치를 먹어서
        // 포메이션 카드처럼 피치를 감싼 버튼이 눌리지 않는 문제가 생김
        const Tag = clickable ? 'button' : 'div';
        return (
          <Tag
            key={s.id}
            {...(clickable && { type: 'button', onClick: () => onSlotClick(s) })}
            className={`slot ${dim ? 'slot-dim' : ''} ${clickable ? 'slot-click' : 'slot-static'} ${cand ? 'slot-cand' : ''} ${selectedId === s.id ? 'slot-sel' : ''}`}
            style={{ left: `${s.x}%`, top: `${s.y}%` }}
          >
            {p && !compact ? (
              <span className="slot-photo">
                <PlayerPhoto player={p} size="100%" />
                <span className={`slot-ovr ${ovrClass(p.ovr)}`}>{p.ovr}</span>
                <span className="slot-pos-tag">{s.pos}</span>
              </span>
            ) : (
              <span className="slot-shirt">
                <Shirt state={state} />
                <span className="slot-pos">{s.pos}</span>
              </span>
            )}
            <span className="slot-name">{p ? shortName(p.name) : hl ? '여기에 배치' : ''}</span>
          </Tag>
        );
      })}
    </div>
  );
}
