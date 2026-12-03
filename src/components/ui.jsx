import { useEffect } from 'react';
import { bit, posOf } from '../game/positions.js';

export function ovrClass(ovr) {
  if (ovr >= 90) return 'ovr-s';
  if (ovr >= 85) return 'ovr-a';
  if (ovr >= 80) return 'ovr-b';
  if (ovr >= 72) return 'ovr-c';
  return 'ovr-d';
}

export const Ovr = ({ value, big }) => (
  <span className={`ovr ${ovrClass(value)} ${big ? 'ovr-big' : ''}`}>{Math.round(value)}</span>
);

export function PosChips({ mask, highlight = 0 }) {
  return (
    <span className="chips">
      {posOf(mask).map((p) => (
        <span key={p} className={`chip ${highlight & bit(p) ? 'chip-on' : ''}`}>
          {p}
        </span>
      ))}
    </span>
  );
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          {onClose && (
            <button className="icon-btn" onClick={onClose} aria-label="닫기">
              ✕
            </button>
          )}
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function TopBar({ onBack, title, right }) {
  return (
    <header className="topbar">
      {onBack ? (
        <button className="icon-btn" onClick={onBack} aria-label="뒤로">
          ‹
        </button>
      ) : (
        <span className="icon-btn ghost" />
      )}
      <div className="topbar-title">{title}</div>
      {right || <span className="icon-btn ghost" />}
    </header>
  );
}
