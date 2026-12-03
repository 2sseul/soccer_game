// 서비스 워커: 홈 화면 앱이 빠르게 열리고, 오프라인에서도 게임 화면·선수 데이터가 뜨도록 캐시
// 게임 저장(localStorage)과는 무관 — 캐시를 지워도 진행 상황은 남음
const CACHE = 'ssleague-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // 같은 출처 GET 만 (선수 사진 등 외부 요청은 브라우저 기본 캐시에 맡김)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/version.json')) return; // 업데이트 확인은 항상 네트워크로

  if (req.mode === 'navigate') {
    // 페이지: 네트워크 우선 + 브라우저 캐시 무시(새 배포 즉시 반영), 오프라인이면 캐시
    e.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./'))),
    );
    return;
  }

  // 그 외(JS/CSS/선수 데이터/아이콘): 캐시 먼저 보여주고 뒤에서 갱신
  e.respondWith(
    caches.open(CACHE).then((c) =>
      c.match(req).then((cached) => {
        const fresh = fetch(req)
          .then((res) => {
            if (res.ok) c.put(req, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || fresh;
      }),
    ),
  );
});
