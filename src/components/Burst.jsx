import { useMemo } from 'react';

const COLORS = ['#ffc928', '#ffe58a', '#3d8bff', '#36e0d4', '#ffffff', '#ff7ab6'];

/**
 * 반짝이 폭죽 효과. key 를 바꿔 다시 마운트하면 다시 터짐.
 * big: 우승/팀 완성용 (더 많이, 더 멀리)
 */
export default function Burst({ big = false }) {
  const parts = useMemo(() => {
    const n = big ? 70 : 28;
    return Array.from({ length: n }, (_, i) => {
      const angle = (Math.PI * 2 * i) / n + Math.random() * 0.4;
      const dist = (big ? 160 : 90) + Math.random() * (big ? 220 : 90);
      return {
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist - (big ? 60 : 20),
        size: 5 + Math.random() * (big ? 8 : 5),
        rot: Math.random() * 720 - 360,
        color: COLORS[i % COLORS.length],
        delay: Math.random() * 0.12,
        round: Math.random() < 0.4,
      };
    });
  }, [big]);
  return (
    <div className={`burst ${big ? 'burst-big' : ''}`} aria-hidden="true">
      {parts.map((p, i) => (
        <span
          key={i}
          style={{
            '--dx': `${p.dx}px`,
            '--dy': `${p.dy}px`,
            '--rot': `${p.rot}deg`,
            width: p.size,
            height: p.round ? p.size : p.size * 0.5,
            background: p.color,
            borderRadius: p.round ? '50%' : 2,
            animationDelay: `${p.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
