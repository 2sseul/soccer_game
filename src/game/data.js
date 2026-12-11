const url = (p) => `${import.meta.env.BASE_URL}${p}`;
const cache = new Map();
let leaguesPromise = null;

export function loadLeagues() {
  leaguesPromise ??= fetch(url('data/leagues.json')).then((r) => r.json());
  return leaguesPromise;
}

// 역대 선수(h)를 시즌별로 펼쳐서 ts 에 합침. 데이터가 있는 시즌(2013~)은 그대로 둠
//   h[팀] = [[pid, ovr, 포지션, 통산 출전, 통산 골, [시작, 끝, …]], …] → 행의 도움 자리는 null(= 통산 기록)
export const MODERN = 2013; // 이 시즌부터가 '최근' (더 자주 나옴)
export const MODERN_SHARE = 0.7; // 최근 시즌·선수가 나오는 비율
function expandHistory(data) {
  for (const [tid, rows] of Object.entries(data.h || {})) {
    const ts = (data.ts[tid] ??= {});
    const extra = {};
    for (const [pid, ovr, mask, apps, goals, yrs] of rows) {
      for (let i = 0; i < yrs.length; i += 2) {
        for (let s = yrs[i]; s <= Math.min(yrs[i + 1], 2025); s++) {
          if (!ts[s]) ((extra[s] ??= new Map())).set(pid, [pid, ovr, mask, apps, goals, null]);
        }
      }
    }
    for (const [s, m] of Object.entries(extra)) {
      const list = [...m.values()];
      if (list.length >= 11 && list.some((r) => r[2] & 1)) ts[s] = list; // 11명 이상 + 골키퍼가 있는 시즌만
    }
  }
  return data;
}

// 시즌 랜덤: 최근 시즌이 MODERN_SHARE 만큼 나오도록
export function randSeason(seasons) {
  const recent = seasons.filter((s) => Number(s) >= MODERN);
  const old = seasons.filter((s) => Number(s) < MODERN);
  const from = !old.length || (recent.length && Math.random() < MODERN_SHARE) ? recent : old;
  return Number(from[Math.floor(Math.random() * from.length)]);
}

export function loadLeague(id) {
  if (!cache.has(id)) {
    const p = fetch(url(`data/leagues/${id}.json`)).then((r) => {
      if (!r.ok) throw new Error(`리그 데이터를 불러오지 못했어요 (${id})`);
      return r.json();
    }).then(expandHistory);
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
  if (s < 2000) return `${s}/${yy(s + 1)}`; // 옛날 시즌은 네 자리 (1903 과 2003 이 헷갈리지 않게)
  return `${yy(s)}/${yy(s + 1)}`;
}

export function shortName(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return name;
  return `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
}
