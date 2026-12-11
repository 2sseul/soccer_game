import { useEffect, useMemo, useRef, useState } from 'react';
import Pitch from '../components/Pitch.jsx';
import Reel from '../components/Reel.jsx';
import PlayerPhoto from '../components/PlayerPhoto.jsx';
import Burst from '../components/Burst.jsx';
import { getFx, onFxChange, setFx, sfx } from '../sfx.js';
import { PosChips, TopBar } from '../components/ui.jsx';
import { FORMATIONS, formationById, POS_GROUP, posOf } from '../game/positions.js';
import { loadAllLeagues, loadPool, preloadPhotos, seasonLabel } from '../game/data.js';
import {
  eligibleSlotsFor, makePick, openMask, rollTeamSeason, squadOf, teamOvr, usedPids,
} from '../game/draft.js';
import { isClubServer, isLegendServer, teamCount } from '../game/store.js';
import { openSlots } from '../game/draft.js';
import {
  allowedFormations, clubExists, clubKey, clubPool, clubSeasonLabels, CONFED_NAME, feasibleSlots, remainingQuota, rollClub, rollClubSeason,
  rollLegendCandidates,
} from '../game/club.js';

export default function Draft({ state, update, go, server }) {
  const draft = state.draft;
  const teamNo = state.teams.length + 1;
  const setDraft = (patch) => update((s) => ({ ...s, draft: { ...s.draft, ...patch } }));
  const clubMode = isClubServer(server); // 서버2·3: 팀 먼저 → 포메이션
  const size = teamCount(state);

  // 만들던 팀의 클럽이 데이터에서 빠졌으면 팀 뽑기부터 다시 (11명을 다 골랐으면 그대로 완성)
  useEffect(() => {
    if (!clubMode || !draft.club || Object.keys(draft.picks).length === 11) return;
    loadPool(server).then((all) => {
      if (!clubExists(all, draft.club)) {
        setDraft({ club: null, clubOk: false, formation: null, picks: {}, roll: null, cands: null });
      }
    }).catch(() => {}); // 불러오기 실패는 각 화면에서 표시
  }, [server, draft.club]); // eslint-disable-line react-hooks/exhaustive-deps

  if (clubMode && (!draft.club || (!draft.formation && !draft.clubOk))) {
    return <ClubStage state={state} go={go} setDraft={setDraft} server={server} />;
  }
  if (!draft.formation) {
    return (
      <>
        <TopBar
          onBack={() => go('home')}
          title={`${draft.club ? draft.club.teamName : `팀 ${teamNo} / ${size}`} · 포메이션 선택`}
        />
        <FormationPicker club={clubMode ? draft.club : null} server={server} onPick={(id) => setDraft({ formation: id })} />
      </>
    );
  }
  if (Object.keys(draft.picks).length === 11) {
    return <FinishTeam state={state} update={update} go={go} server={server} />;
  }
  if (isLegendServer(server)) return <LegendRound state={state} update={update} go={go} setDraft={setDraft} server={server} />;
  return <DraftRound state={state} update={update} go={go} setDraft={setDraft} server={server} />;
}

// 서버2·3: 처음 한 번 팀 돌리기 (이미 만든 팀 제외) → 결과 확인 후 포메이션 선택으로
function ClubStage({ state, go, setDraft, server }) {
  const legend = isLegendServer(server);
  const nation = server === 's4';
  const draft = state.draft;
  const club = draft.club;
  const teamNo = state.teams.length + 1;
  const [all, setAll] = useState(null);
  const [error, setError] = useState('');
  const [spinning, setSpinning] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  useEffect(() => {
    loadPool(server).then(setAll).catch((e) => setError(String(e.message || e)));
  }, [server]);
  const teamItems = useMemo(() => (all ? all.flatMap((l) => Object.values(l.data.teams)) : []), [all]);
  const spin = () => {
    sfx.unlock();
    sfx.spin();
    const excluded = new Set(state.teams.map((t) => t.clubKey).filter(Boolean));
    const quota = nation ? remainingQuota(teamCount(state), state.teams, all[0]?.data.confed) : null;
    const c = rollClub(all, draft.formation ? formationById(draft.formation) : null, excluded, legend, quota);
    if (!c) {
      setError('더 이상 나올 수 있는 팀이 없어요.');
      return;
    }
    setError('');
    setSpinning(true);
    setDraft({ club: c }); // 즉시 저장 → 다시 돌릴 수 없음
  };
  return (
    <>
      <TopBar onBack={() => go('home')} title={`팀 ${teamNo} / ${teamCount(state)} · ${nation ? '나라' : '팀'} 뽑기`} right={<SoundToggle />} />
      <main className="page narrow">
        <section className="spin-panel club-stage">
          {burstKey > 0 && (
            <div className="burst-anchor">
              <Burst key={burstKey} />
            </div>
          )}
          <div className="reels reels-one">
            <Reel
              label={nation ? 'NATION' : 'TEAM'}
              color="gold"
              items={teamItems}
              value={club ? club.teamName : '?'}
              spin={spinning && teamItems.length > 0}
              duration={2000}
              onDone={() =>
                setTimeout(() => {
                  setSpinning(false);
                  sfx.reveal();
                  setBurstKey((k) => k + 1);
                }, 250)
              }
            />
          </div>
          {club && !spinning ? (
            <>
              <div className="roll-caption">
                {club.flag} {nation ? `${club.teamName}${club.confed ? ` · ${CONFED_NAME[club.confed]}` : ''}` : club.leagueName}
              </div>
              <p className="hint center">{nation ? '이 나라 국가대표로 뛴 선수로만 11명을 채워요.' : '이 팀에서 뛰었던 선수로만 11명을 채워요.'}</p>
              <button className="btn btn-gold btn-block" onClick={() => setDraft({ clubOk: true })}>
                {draft.formation ? '계속하기 →' : '포메이션 고르기 →'}
              </button>
            </>
          ) : (
            <>
              <p className="hint center">
                {nation
                  ? `나라는 이번 한 번만 정해지고 다시 돌릴 수 없어요. 이미 만든 나라는 나오지 않고, 실제 월드컵처럼 대륙별 쿼터에 맞춰 나와요.${
                      all ? ` 남은 쿼터: ${Object.entries(remainingQuota(teamCount(state), state.teams, all[0]?.data.confed))
                        .filter(([, n]) => n > 0)
                        .map(([c, n]) => `${CONFED_NAME[c]} ${n}`)
                        .join(' · ')}` : ''
                    }`
                  : '팀은 이번 한 번만 정해지고 다시 돌릴 수 없어요. 프리미어리그 전체 팀, 라리가·세리에 A·분데스리가의 챔피언스리그 출전팀, 그 외 유럽 명문 팀이 나오고, 이미 만든 팀은 나오지 않아요.'}
              </p>
              <button className="btn btn-gold btn-block spin-btn" disabled={!all || spinning} onClick={spin}>
                {all ? (nation ? '🎰 나라 돌리기' : '🎰 팀 돌리기') : '선수 데이터 불러오는 중…'}
              </button>
            </>
          )}
          {error && <div className="error">{error}</div>}
        </section>
      </main>
    </>
  );
}

function FormationPicker({ onPick, club, server }) {
  const legend = isLegendServer(server);
  const [allowed, setAllowed] = useState(club ? null : FORMATIONS.map((f) => f.id));
  const [sel, setSel] = useState(FORMATIONS[0].id);
  useEffect(() => {
    if (!club) return;
    loadPool(server).then((all) => {
      const league = all.find((l) => l.meta.id === club.league)?.data;
      const ok = league ? allowedFormations(league, club.teamId, legend) : FORMATIONS.map((f) => f.id);
      setAllowed(ok);
      setSel(ok[0]);
    });
  }, [club]);
  if (!allowed) return <main className="page center muted pad">불러오는 중…</main>;
  return (
    <main className="page">
      <p className="hint">
        {club ? `${club.flag} ${club.teamName} 선수로 채울 수 없는 포메이션은 고를 수 없어요. ` : ''}
        포메이션은 팀을 다 만들 때까지 바꿀 수 없어요.
      </p>
      <div className="formation-grid">
        {FORMATIONS.map((f) => {
          const ok = allowed.includes(f.id);
          return (
            <button
              key={f.id}
              className={`formation-card ${sel === f.id ? 'on' : ''} ${ok ? '' : 'formation-off'}`}
              disabled={!ok}
              onClick={() => setSel(f.id)}
            >
              <Pitch formationId={f.id} compact />
              <div className="formation-name">{f.id}</div>
              {!ok && <div className="formation-why">선수 부족</div>}
            </button>
          );
        })}
      </div>
      <div className="sticky-cta">
        <button className="btn btn-gold btn-block" onClick={() => onPick(sel)}>
          {sel} 로 시작하기
        </button>
      </div>
    </main>
  );
}

function DraftRound({ state, update, go, setDraft, server }) {
  const draft = state.draft;
  const isClub = server === 's2'; // 서버2: 팀 고정, 시즌만 랜덤
  const club = draft.club || null;
  const formation = formationById(draft.formation);
  const round = Object.keys(draft.picks).length + 1;
  const teamNo = state.teams.length + 1;
  const [all, setAll] = useState(null); // 전체 리그 [{meta, data}]
  const [error, setError] = useState('');
  const [anim, setAnim] = useState(null); // 'team' | 'season' | null (방금 돌린 경우에만 애니메이션)
  const [selected, setSelected] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(true);
  const [burstKey, setBurstKey] = useState(0);
  const isMobile = useIsMobile();
  const revealFx = () => {
    sfx.reveal();
    setBurstKey((k) => k + 1);
  };

  useEffect(() => {
    loadAllLeagues().then(setAll).catch((e) => setError(String(e.message || e)));
  }, []);

  // 리그 목록이 바뀌어 현재 roll 의 리그 데이터가 없어졌으면 roll 해제 (데이터 변경 대응)
  useEffect(() => {
    if (all && draft.roll && !all.some((l) => l.meta.id === draft.roll.league)) setDraft({ roll: null });
  }, [all, draft.roll]); // eslint-disable-line react-hooks/exhaustive-deps

  const leagueOf = (id) => all.find((l) => l.meta.id === id).data;

  // 서버2: 처음 한 번 팀 돌리기 (이미 만든 팀 제외)
  const spinClub = () => {
    const excluded = new Set(state.teams.map((t) => t.clubKey).filter(Boolean));
    const c = rollClub(all, formation, excluded);
    if (!c) {
      setError('더 이상 나올 수 있는 팀이 없어요.');
      return;
    }
    setError('');
    setAnim('club');
    setDraft({ club: c });
  };
  // 서버2: 라운드마다 시즌만 돌리기
  const spinSeason = () => {
    const lg = leagueOf(club.league);
    const roll = rollClubSeason(lg, club, formation, draft.picks);
    if (!roll) {
      setError('배치할 수 있는 시즌이 없어요.');
      return;
    }
    setError('');
    preloadPhotos(squadOf(lg, roll));
    setAnim('season');
    setSheetOpen(true);
    setDraft({ roll });
  };

  const spin = () => {
    sfx.unlock();
    sfx.spin();
    if (isClub) {
      if (club) spinSeason();
      else spinClub();
      return;
    }
    const roll = rollTeamSeason(all, formation, draft.picks);
    if (!roll) {
      setError('남은 자리에 넣을 수 있는 선수가 있는 팀이 없어요.');
      return;
    }
    setError('');
    preloadPhotos(squadOf(all.find((l) => l.meta.id === roll.league).data, roll));
    setAnim('team');
    setSheetOpen(true);
    setDraft({ roll }); // 즉시 저장 → 새로고침해도 다시 돌릴 수 없음
  };

  const place = (slot) => {
    const pick = makePick(selected, draft.roll);
    sfx.place();
    update((s) => ({ ...s, draft: { ...s.draft, picks: { ...s.draft.picks, [slot.id]: pick }, roll: null } }));
    setSelected(null);
    setAnim(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const choose = (p) => {
    sfx.select();
    setSelected(p);
    setSheetOpen(false); // 시트를 내려서 피치에서 자리 고르기
    if (!isMobile) document.querySelector('.draft-side')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  const cancelChoose = () => {
    setSelected(null);
    setSheetOpen(true);
  };
  const cur = all?.find((l) => l.meta.id === (draft.roll?.league || club?.league));
  const meta = cur?.meta;
  const league = cur?.data;
  const pool = useMemo(() => (isClub && league && club ? clubPool(league, club.teamId) : null), [isClub, league, club]);
  // 이 선수가 들어갈 수 있는 자리 (서버2는 11명을 끝까지 채울 수 있는 자리만)
  const slotsFor = (p) =>
    isClub && pool ? feasibleSlots(p, formation, draft.picks, pool) : eligibleSlotsFor(p.mask, formation, draft.picks);
  const highlight = selected ? new Set(slotsFor(selected).map((sl) => sl.id)) : undefined;
  const teamItems = useMemo(
    () => (all ? all.flatMap((l) => Object.values(l.data.teams)) : []),
    [all],
  );
  const seasonItems = useMemo(() => {
    if (isClub && league && club) return clubSeasonLabels(league, club);
    if (!meta) return [];
    const out = [];
    for (let s = meta.seasons[0]; s <= meta.seasons[1]; s++) out.push(seasonLabel(s, meta.calendar));
    return out;
  }, [meta, isClub, league, club]);
  const revealed = draft.roll && league && !anim;

  return (
    <>
      <TopBar
        onBack={() => go('home')}
        title={`${club ? club.teamName : `팀 ${teamNo}`} · ROUND ${round}/11 · ${formation.id}`}
        right={<SoundToggle />}
      />
      <div className="progress">
        {formation.slots.map((_, i) => (
          <span key={i} className={i < round - 1 ? 'on' : i === round - 1 ? 'cur' : ''} />
        ))}
      </div>
      <main className="page draft-layout">
        <section className="draft-main">
          {burstKey > 0 && (
            <div className="burst-anchor">
              <Burst key={burstKey} />
            </div>
          )}
          {!draft.roll && (
            <SpinPanel
              ready={!!all}
              onSpin={spin}
              isClub={isClub}
              club={club}
              teamItems={teamItems}
              clubSpinning={anim === 'club'}
              onClubDone={() =>
                setTimeout(() => {
                  setAnim(null);
                  revealFx();
                }, 300)
              }
            />
          )}
          {draft.roll && (
            <>
              <div className="reels">
                <Reel
                  label="TEAM"
                  color="gold"
                  items={teamItems}
                  value={draft.roll.teamName}
                  spin={anim === 'team' && teamItems.length > 0}
                  onDone={() => setAnim('season')}
                />
                <Reel
                  label="SEASON"
                  color="blue"
                  items={seasonItems}
                  value={anim === 'team' ? '' : draft.roll.seasonLabel}
                  spin={anim === 'season'}
                  duration={1100}
                  onDone={() =>
                    setTimeout(() => {
                      setAnim(null);
                      revealFx();
                    }, 250)
                  }
                />
              </div>
              <div className="roll-caption">
                {draft.roll.flag} {draft.roll.leagueName}
              </div>
              {revealed && !isMobile && (
                <SquadList
                  league={league}
                  roll={draft.roll}
                  formation={formation}
                  picks={draft.picks}
                  selectedPid={selected?.pid}
                  onSelect={choose}
                  slotsFor={slotsFor}
                />
              )}
            </>
          )}
          {error && <div className="error">{error}</div>}
        </section>
        <aside className="draft-side">
          {selected && (
            <div className="place-banner">
              <PlayerPhoto player={selected} size={36} />
              <div className="pb-text">
                <b>{selected.name}</b>
                <span>빛나는 자리를 눌러 배치하세요 · {posOf(selected.mask).join(', ')}</span>
              </div>
              <button className="btn btn-ghost pb-cancel" onClick={cancelChoose}>
                취소
              </button>
            </div>
          )}
          <Pitch
            formationId={formation.id}
            picks={draft.picks}
            glowOpen
            highlight={highlight}
            onSlotClick={selected ? place : undefined}
          />
        </aside>
      </main>

      {revealed && isMobile && (
        <BottomSheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          title={
            <>
              {draft.roll.teamName} <span className="muted">· {draft.roll.seasonLabel}</span>
            </>
          }
          hint={selected ? `${selected.name} 선택됨 · 올려서 다른 선수 고르기` : sheetOpen ? '내려서 내 라인업 보기' : '올려서 선수 고르기'}
        >
          <SquadList
            league={league}
            roll={draft.roll}
            formation={formation}
            picks={draft.picks}
            selectedPid={selected?.pid}
            onSelect={choose}
            slotsFor={slotsFor}
            hideHead
          />
        </BottomSheet>
      )}
    </>
  );
}

function SpinPanel({ ready, onSpin, isClub, club, teamItems, clubSpinning, onClubDone }) {
  let label = '🎰 팀 · 시즌 돌리기';
  let hint = '프리미어리그·라리가·세리에 A·분데스리가·그 외 유럽 명문 중 하나 → 팀 → 시즌 순서로 랜덤으로 뽑혀요. 다시 돌릴 수 없어요.';
  if (isClub && !club) {
    label = '🎰 팀 돌리기';
    hint = '팀은 이번 한 번만 정해져요. 이 팀에서 뛰었던 선수로만 11명을 채워요. 이미 만든 팀은 나오지 않아요.';
  } else if (isClub) {
    label = '🎰 시즌 돌리기';
    hint = `${club.flag} ${club.leagueName} · ${club.teamName}의 시즌 중 하나가 랜덤으로 나와요.`;
  }
  return (
    <div className="spin-panel">
      <div className="reels">
        <Reel
          label="TEAM"
          color="gold"
          items={teamItems}
          value={club ? club.teamName : '?'}
          spin={!!clubSpinning && teamItems.length > 0}
          onDone={onClubDone}
        />
        <Reel label="SEASON" color="blue" items={[]} value="?" spin={false} />
      </div>
      <p className="hint center">{hint}</p>
      <button className="btn btn-gold btn-block spin-btn" disabled={!ready || clubSpinning} onClick={onSpin}>
        {ready ? label : '선수 데이터 불러오는 중…'}
      </button>
    </div>
  );
}

const TABS = ['ALL', 'ATT', 'MID', 'DEF', 'GK'];

function SquadList({ league, roll, formation, picks, onSelect, selectedPid, hideHead, slotsFor }) {
  const [tab, setTab] = useState('ALL');
  const [q, setQ] = useState('');
  const om = openMask(formation, picks);
  const used = usedPids(picks);
  const players = useMemo(() => squadOf(league, roll), [league, roll]);
  const query = q.trim().toLowerCase();
  const list = players
    .filter((p) => tab === 'ALL' || posOf(p.mask).some((x) => POS_GROUP[x] === tab))
    .filter((p) => !query || p.name.toLowerCase().includes(query))
    .map((p) => {
      const any = (p.mask & om) !== 0;
      return { ...p, dup: used.has(p.pid), any, fits: any && slotsFor(p).length > 0 };
    })
    .sort((a, b) => Number(b.fits && !b.dup) - Number(a.fits && !a.dup) || b.apps - a.apps);

  return (
    <div className="squad">
      {!hideHead && (
        <div className="squad-head">
          <h2>
            {roll.teamName} <span className="muted">· {roll.seasonLabel}</span>
          </h2>
        </div>
      )}
      <div className="squad-filters">
        <input className="search" placeholder="선수 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="tabs">
          {TABS.map((t) => (
            <button key={t} className={`tab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <ul className="player-list">
        {list.map((p) => {
          const disabled = p.dup || !p.fits;
          return (
            <li key={p.pid}>
              <button
                className={`player-row ${selectedPid === p.pid ? 'selected' : ''}`}
                disabled={disabled}
                onClick={() => onSelect(p)}
              >
                <PlayerPhoto player={p} size={48} ring={false} />
                <div className="pr-main">
                  <div className="pr-name">{p.name}</div>
                  <div className="pr-meta">
                    <PosChips mask={p.mask} highlight={om} />
                    <span className="pr-stats">
                      {p.assists === null ? `이 팀 통산 ${p.apps}경기 · ${p.goals}골` : `${p.apps}경기 · ${p.goals}골 · ${p.assists}도움`}
                    </span>
                  </div>
                  {disabled && <div className="pr-why">{p.dup ? '이미 우리 팀에 있는 선수' : p.any ? '넣으면 남은 자리를 다 채울 수 없어요' : '남은 자리에 못 들어가요'}</div>}
                </div>
              </button>
            </li>
          );
        })}
        {!list.length && <li className="muted center pad">조건에 맞는 선수가 없어요</li>}
      </ul>
    </div>
  );
}

function FinishTeam({ state, update, go, server }) {
  const draft = state.draft;
  const teamNo = state.teams.length + 1;
  const club = isClubServer(server) ? draft.club : null;
  const name = club ? club.teamName : `팀 ${teamNo}`;
  const save = () => {
    const team = {
      id: Date.now(),
      name,
      formation: draft.formation,
      picks: draft.picks,
      ovr: teamOvr(draft.picks),
      ...(club && { club, clubKey: clubKey(club) }),
    };
    update((s) => ({ ...s, teams: [...s.teams, team], draft: null }));
    window.scrollTo({ top: 0 });
    go('home');
  };
  useEffect(() => {
    sfx.fanfare();
  }, []);
  return (
    <>
      <TopBar title={`${name} 완성!`} />
      <main className="page narrow finish">
        <div className="burst-anchor burst-anchor-center">
          <Burst big />
        </div>
        <Pitch formationId={draft.formation} picks={draft.picks} />
        <div className="finish-line">
          {draft.formation}
        </div>
        <button className="btn btn-gold btn-block" onClick={save}>
          팀 저장하기
        </button>
      </main>
    </>
  );
}

function useIsMobile() {
  const q = '(max-width: 899px)';
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
}

// 모바일 바텀시트: 헤더를 탭하거나 위/아래로 끌어서 열고 닫기
function BottomSheet({ open, onOpenChange, title, hint, children }) {
  const [drag, setDrag] = useState(null); // 끄는 중인 y 이동량(px)
  const start = useRef(null);
  const moved = useRef(false);

  const onTouchStart = (e) => {
    start.current = e.touches[0].clientY;
    moved.current = false;
  };
  const onTouchMove = (e) => {
    if (start.current == null) return;
    let dy = e.touches[0].clientY - start.current;
    if (Math.abs(dy) > 6) moved.current = true;
    dy = open ? Math.max(0, dy) : Math.min(0, dy);
    setDrag(dy);
  };
  const onTouchEnd = () => {
    if (drag != null && moved.current) {
      if (open && drag > 60) onOpenChange(false);
      else if (!open && drag < -60) onOpenChange(true);
    }
    start.current = null;
    setDrag(null);
  };
  const onClick = () => {
    if (moved.current) {
      moved.current = false;
      return;
    }
    onOpenChange(!open);
  };

  const style =
    drag != null
      ? { transform: open ? `translateY(${drag}px)` : `translateY(calc(100% - var(--sheet-peek) + ${drag}px))`, transition: 'none' }
      : undefined;

  return (
    <div className={`sheet ${open ? 'sheet-open' : 'sheet-closed'}`} style={style}>
      <div
        className="sheet-head"
        onClick={onClick}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        role="button"
        aria-expanded={open}
      >
        <span className="sheet-grip" />
        <div className="sheet-title">
          <h2>{title}</h2>
          <span className="sheet-arrow">{open ? '▼' : '▲'}</span>
        </div>
        <div className="sheet-hint">{hint}</div>
      </div>
      <div className="sheet-body">{children}</div>
    </div>
  );
}

// 상단 소리 켜기/끄기
function SoundToggle() {
  const [fx, setLocal] = useState(getFx());
  useEffect(() => onFxChange(setLocal), []);
  return (
    <button
      className="icon-btn"
      aria-label={fx.sound ? '소리 끄기' : '소리 켜기'}
      onClick={() => setFx({ sound: !fx.sound })}
    >
      {fx.sound ? '🔊' : '🔇'}
    </button>
  );
}

// 서버3 (올타임 슬롯): 빈 자리마다 클럽 역대 선수가 랜덤으로 1명씩 → 1명 고정하면 나머지 다시 돌림
function LegendRound({ state, update, go, setDraft, server }) {
  const draft = state.draft;
  const club = draft.club;
  const formation = formationById(draft.formation);
  const locked = Object.keys(draft.picks).length;
  const cands = draft.cands || null;
  const [all, setAll] = useState(null);
  const [error, setError] = useState('');
  const [rolling, setRolling] = useState(false);
  const [sel, setSel] = useState(null); // 고를 자리 id
  const [burstKey, setBurstKey] = useState(0);
  useEffect(() => {
    loadPool(server).then(setAll).catch((e) => setError(String(e.message || e)));
  }, [server]);
  const league = all?.find((l) => l.meta.id === club.league)?.data;

  // 돌리는 연출: 잠깐 흔들리다가 공개
  const reveal = () => {
    setRolling(true);
    setTimeout(() => sfx.spin(), 150);
    setTimeout(() => {
      setRolling(false);
      sfx.reveal();
      setBurstKey((k) => k + 1);
    }, 1000);
  };
  const roll = () => {
    sfx.unlock();
    const c = rollLegendCandidates(league, club, formation, draft.picks);
    if (!c) {
      setError('남은 자리를 채울 수 있는 선수가 없어요.');
      return;
    }
    preloadPhotos(Object.values(c));
    setDraft({ cands: c });
    reveal();
  };
  const lock = () => {
    const pick = cands[sel];
    const picks = { ...draft.picks, [sel]: pick };
    sfx.place();
    const next = openSlots(formation, picks).length ? rollLegendCandidates(league, club, formation, picks) : null;
    if (next) preloadPhotos(Object.values(next));
    update((s) => ({ ...s, draft: { ...s.draft, picks, cands: next } }));
    setSel(null);
    if (next) reveal();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const shown = { ...draft.picks, ...(cands && !rolling ? cands : {}) };
  const candIds = cands && !rolling ? new Set(Object.keys(cands)) : new Set();
  const selected = sel && cands ? cands[sel] : null;
  const list = cands && !rolling ? formation.slots.filter((sl) => cands[sl.id]) : [];

  return (
    <>
      <TopBar
        onBack={() => go('home')}
        title={`${club.teamName} · 고정 ${locked}/11 · ${formation.id}`}
        right={<SoundToggle />}
      />
      <div className="progress">
        {formation.slots.map((_, i) => (
          <span key={i} className={i < locked ? 'on' : i === locked ? 'cur' : ''} />
        ))}
      </div>
      <main className="page narrow legend">
        {burstKey > 0 && (
          <div className="burst-anchor">
            <Burst key={burstKey} />
          </div>
        )}
        <p className="hint center">
          {cands
            ? '마음에 드는 선수 한 명을 눌러 고정하세요. 나머지 자리는 다시 랜덤으로 돌아요.'
            : `${club.flag} ${club.teamName} ${server === 's4' ? '국가대표' : '역대'} 선수 중 포지션마다 한 명씩 랜덤으로 나와요.`}
        </p>
        <div className={rolling ? 'pitch-rolling' : ''}>
          <Pitch
            formationId={formation.id}
            picks={shown}
            glowOpen={rolling}
            candIds={candIds}
            selectedId={sel}
            onSlotClick={cands && !rolling ? (slot) => (sfx.select(), setSel(slot.id)) : undefined}
          />
        </div>
        {!cands && (
          <button className="btn btn-gold btn-block spin-btn" disabled={!league || rolling} onClick={roll}>
            {league ? `🎰 선수 ${11 - locked}명 돌리기` : '선수 데이터 불러오는 중…'}
          </button>
        )}
        {list.length > 0 && (
          <ul className="player-list cand-list">
            {list.map((sl) => {
              const p = cands[sl.id];
              return (
                <li key={sl.id}>
                  <button
                    className={`player-row ${sel === sl.id ? 'selected' : ''}`}
                    onClick={() => {
                      sfx.select();
                      setSel(sl.id);
                    }}
                  >
                    <span className="cand-slot">{sl.pos}</span>
                    <PlayerPhoto player={p} size={44} ring={false} />
                    <div className="pr-main">
                      <div className="pr-name">{p.name}</div>
                      <div className="pr-meta">
                        <span className="pr-stats">
                          {p.club !== null ? (
                            <>
                              {p.club}
                              {p.land && ` (${p.land})`} {p.seasonLabel}
                              <br />
                            </>
                          ) : (
                            <>{p.span ? '' : '최고 시즌 '}{p.seasonLabel} · </>
                          )}
                          {p.intl !== undefined
                            ? p.intl
                              ? `A매치 ${p.intl[0]}경기 ${p.intl[1]}골`
                              : 'A매치 출전 (횟수 미확인)'
                            : `클럽 통산 ${p.apps}경기 ${p.goals}골${p.assists === null ? '' : ` ${p.assists}도움`}`}
                        </span>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {error && <div className="error">{error}</div>}
      </main>
      {selected && (
        <div className="lock-bar">
          <PlayerPhoto player={selected} size={40} />
          <div className="pb-text">
            <b>{selected.name}</b>
            <span>
              {formation.slots.find((x) => x.id === sel)?.pos}
            </span>
          </div>
          <button className="btn btn-gold" onClick={lock}>
            📌 고정
          </button>
        </div>
      )}
    </>
  );
}
