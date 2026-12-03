import { useEffect, useState } from 'react';
import { loadAllLeagues, photoMap, photoUrl } from '../game/data.js';
import { ovrClass } from './ui.jsx';

/**
 * 동그란 선수 사진. 사진이 없거나 불러오기 실패하면 이니셜로 대체.
 * player: { pid, name, ovr, img? }  (img 없는 예전 기록은 photoMap 에서 찾음)
 */
export default function PlayerPhoto({ player, size = 40, ring = true }) {
  const [, rerender] = useState(0);
  const [failed, setFailed] = useState(false);
  const img = player.img || photoMap.get(player.pid);

  useEffect(() => {
    if (!player.img && !photoMap.has(player.pid)) {
      let alive = true;
      loadAllLeagues()
        .then(() => alive && rerender((n) => n + 1))
        .catch(() => {});
      return () => {
        alive = false;
      };
    }
    return undefined;
  }, [player.img, player.pid]);

  const src = photoUrl(img);
  const initials = player.name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('');
  return (
    <span
      className={`photo ${src && !failed ? 'photo-img' : ''} ${ring ? `photo-ring ${ovrClass(player.ovr)}` : ''}`}
      style={{ width: size, height: size, fontSize: typeof size === "number" ? size * 0.36 : 13 }}
    >
      {src && !failed ? (
        <img src={src} alt="" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        <span className="photo-initials">{initials}</span>
      )}
    </span>
  );
}
