const url = (p) => `${import.meta.env.BASE_URL}${p}`;
const cache = new Map();
let leaguesPromise = null;

export function loadLeagues() {
  leaguesPromise ??= fetch(url('data/leagues.json')).then((r) => r.json());
  return leaguesPromise;
}

export function loadLeague(id) {
  if (!cache.has(id)) {
    const p = fetch(url(`data/leagues/${id}.json`)).then((r) => {
      if (!r.ok) throw new Error(`리그 데이터를 불러오지 못했어요 (${id})`);
      return r.json();
    });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return cache.get(id);
}

// 선수 사진 (Transfermarkt CDN, 화면에 보일 때만 불러옴)
// medium(100x130, 약 4KB): 화면 크기(최대 50px)에 2배 해상도로 충분하고 header(139x181)보다 가벼움
const IMG_PREFIX = 'https://img.a.transfermarkt.technology/portrait/medium/';
export const photoUrl = (img) => (img ? (img.startsWith('http') ? img : IMG_PREFIX + img) : null);

// 미리 받아두기: 팀을 돌리는 즉시 호출 → 릴이 도는 동안 스쿼드 사진이 캐시에 들어옴
const preloaded = new Set();
export function preloadPhotos(players) {
  for (const p of players) {
    const src = photoUrl(p.img);
    if (!src || preloaded.has(src)) continue;
    preloaded.add(src);
    const im = new Image();
    im.referrerPolicy = 'no-referrer';
    im.src = src;
  }
}
// 사진 경로가 저장되기 전에 뽑은 선수용: pid → img (전체 리그 로드 후 채워짐)
export const photoMap = new Map();

// 전체 리그 데이터 → [{ meta, data }]
let allPromise = null;
export function loadAllLeagues() {
  allPromise ??= loadLeagues()
    .then((metas) => Promise.all(metas.map((meta) => loadLeague(meta.id).then((data) => ({ meta, data })))))
    .then((all) => {
      for (const { data } of all) for (const [pid, img] of Object.entries(data.img || {})) photoMap.set(Number(pid), img);
      return all;
    })
    .catch((e) => {
      allPromise = null;
      throw e;
    });
  return allPromise;
}

// 국가대표(서버4) 데이터: 나라 = 팀인 리그 하나처럼 → [{ meta, data }] (loadAllLeagues 와 같은 모양)
let nationsPromise = null;
export function loadNations() {
  nationsPromise ??= fetch(url('data/nations.json'))
    .then((r) => {
      if (!r.ok) throw new Error('국가대표 데이터를 불러오지 못했어요');
      return r.json();
    })
    .then((data) => {
      for (const [pid, img] of Object.entries(data.img || {})) photoMap.set(Number(pid), img);
      return [{ meta: { id: 'NAT', name: '국가대표', flag: '🌍', calendar: false }, data }];
    })
    .catch((e) => {
      nationsPromise = null;
      throw e;
    });
  return nationsPromise;
}

// 서버에 맞는 선수 데이터
export const loadPool = (server) => (server === 's4' ? loadNations() : loadAllLeagues());

// 유럽식: 2014 → "14/15", 단일 연도 리그(K리그 등): 데이터 season N = 실제 N+1 년
export function seasonLabel(season, calendar) {
  const s = Number(season);
  if (calendar) return String(s + 1);
  const yy = (n) => String(n % 100).padStart(2, '0');
  return `${yy(s)}/${yy(s + 1)}`;
}

export function shortName(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return name;
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
}
