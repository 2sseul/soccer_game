import { useEffect, useState } from 'react';

/* global __APP_VERSION__ */
export const APP_VERSION = __APP_VERSION__;
const CHECK_EVERY = 5 * 60 * 1000; // 앱을 보고 있는 동안 5분마다

async function latestVersion() {
  // ?t= 로 매번 다른 주소 → 브라우저 캐시·서비스 워커 캐시를 모두 피함
  const res = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) return null;
  return (await res.json()).version;
}

// 새 버전이 배포되면 화면 아래에 업데이트 알림 (누르면 새로고침)
export default function UpdateToast() {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD) return undefined;
    let timer;
    const check = async () => {
      try {
        const v = await latestVersion();
        if (v && v !== APP_VERSION) setAvailable(true);
      } catch {
        /* 오프라인 등은 무시 */
      }
    };
    const onVisible = () => document.visibilityState === 'visible' && check();
    check();
    timer = setInterval(onVisible, CHECK_EVERY);
    document.addEventListener('visibilitychange', onVisible); // 홈 버튼으로 나갔다 돌아올 때
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, []);

  if (!available) return null;
  return (
    <div className="update-toast" role="status">
      <span>✨ 새 버전이 있어요</span>
      <button className="btn btn-gold" onClick={() => window.location.reload()}>
        업데이트
      </button>
      <button className="ut-close" aria-label="나중에" onClick={() => setAvailable(false)}>
        ✕
      </button>
    </div>
  );
}
