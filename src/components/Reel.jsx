import { useEffect, useRef, useState } from 'react';
import { sfx } from '../sfx.js';

// spin=true 면 items 를 빠르게 돌리다가 점점 느려지며 value 에서 멈춤
export default function Reel({ label, items, value, spin, color, duration = 1600, onDone }) {
  const [shown, setShown] = useState(spin ? '' : value);
  const [settled, setSettled] = useState(!spin);
  const [landed, setLanded] = useState(false); // 방금 돌다가 멈춤 → 번쩍 효과
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (!spin) {
      setShown(value);
      setSettled(true);
      return undefined;
    }
    setSettled(false);
    setLanded(false);
    let elapsed = 0;
    let delay = 45;
    let timer;
    const tick = () => {
      elapsed += delay;
      if (elapsed >= duration) {
        setShown(value);
        setSettled(true);
        setLanded(true);
        sfx.stop();
        doneRef.current?.();
        return;
      }
      setShown(items[Math.floor(Math.random() * items.length)]);
      sfx.tick();
      delay *= 1.11;
      timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, delay);
    return () => clearTimeout(timer);
  }, [spin, value, items, duration]);

  return (
    <div className={`reel reel-${color} ${settled ? 'reel-settled' : 'reel-spinning'} ${landed ? 'reel-landed' : ''}`}>
      <div className="reel-label">{label}</div>
      <div className="reel-window">
        <span key={shown} className="reel-text">
          {shown || '?'}
        </span>
      </div>
    </div>
  );
}
