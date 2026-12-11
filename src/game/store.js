import { useCallback, useEffect, useState } from 'react';

const KEY = 'myxi-worldcup-v2';
const OLD_KEY = 'myxi-worldcup-v1'; // 서버 구분 전 저장 데이터 → 서버1 로 옮김
// 한 대회에 만들 팀 수 (4·8·16·32 중 처음에 선택, 예전 저장은 32)
export const teamCount = (state) => state?.size || 32;

export const SERVERS = {
  s1: {
    id: 's1',
    name: '서버 1',
    title: '랜덤 올스타',
    desc: '라운드마다 팀과 시즌이 모두 랜덤. 여러 팀의 선수를 섞어 베스트 11을 만들어요.',
  },
  s2: {
    id: 's2',
    name: '서버 2',
    title: '원클럽 레전드',
    desc: '팀은 처음 한 번만 랜덤, 시즌만 계속 랜덤. 한 클럽의 역대 선수로 베스트 11을 만들어요.',
  },
  s3: {
    id: 's3',
    name: '서버 3',
    title: '올타임 슬롯',
    desc: '팀은 한 번만 랜덤, 시즌은 없어요. 그 클럽 역대 선수가 포지션마다 랜덤으로 11명 나오고, 한 명을 고정하면 나머지가 다시 돌아요.',
  },
  s4: {
    id: 's4',
    name: '서버 4',
    title: '국가대표',
    desc: '나라는 한 번만 랜덤. 그 나라 국가대표로 뛴 선수가 포지션마다 랜덤으로 11명 나오고, 한 명을 고정하면 나머지가 다시 돌아요.',
  },
};

const EMPTY = { teams: [], draft: null, wc: null, history: [] };
const INIT = { server: null, servers: { s1: EMPTY, s2: EMPTY, s3: EMPTY, s4: EMPTY } };
// 팀이 먼저 정해지는(클럽 고정) 서버
export const isClubServer = (server) => server === 's2' || server === 's3' || server === 's4';
// 시즌 없이 역대 선수가 자리마다 랜덤으로 나오는(올타임 슬롯) 서버: 3 = 클럽, 4 = 국가대표
export const isLegendServer = (server) => server === 's3' || server === 's4';

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved) return { ...INIT, ...saved, servers: { ...INIT.servers, ...saved.servers } };
    const old = JSON.parse(localStorage.getItem(OLD_KEY));
    if (old) return { ...INIT, servers: { ...INIT.servers, s1: { ...EMPTY, ...old } } };
  } catch {
    /* 손상된 저장 데이터는 무시 */
  }
  return INIT;
}

// update(fn) 의 fn 은 순수 함수여야 함 (랜덤은 바깥에서 계산해서 넘기기)
export function useGameStore() {
  const [root, setRoot] = useState(load);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(root));
  }, [root]);

  const server = root.server;
  const state = server ? root.servers[server] : null;
  const update = useCallback(
    (fn) => setRoot((r) => ({ ...r, servers: { ...r.servers, [r.server]: fn(r.servers[r.server]) } })),
    [],
  );
  const reset = useCallback(() => setRoot((r) => ({ ...r, servers: { ...r.servers, [r.server]: EMPTY } })), []);
  // 서버 선택 화면에서 특정 서버만 초기화 (다른 서버 저장은 그대로)
  const resetServer = useCallback((id) => setRoot((r) => ({ ...r, servers: { ...r.servers, [id]: EMPTY } })), []);
  const selectServer = useCallback((id) => setRoot((r) => ({ ...r, server: id })), []);

  return { root, server, state, update, reset, resetServer, selectServer };
}
