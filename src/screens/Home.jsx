import { useState } from 'react';
import TeamView from '../components/TeamView.jsx';
import { Modal, TopBar } from '../components/ui.jsx';
import { SERVERS, isClubServer, isLegendServer, teamCount } from '../game/store.js';
import { autoDraftClub, autoDraftLegend, clubExists, clubKey, remainingQuota } from '../game/club.js';
import { autoDraft, teamOvr } from '../game/draft.js';
import { loadPool } from '../game/data.js';
import { getFx, setFx } from '../sfx.js';
import { APP_VERSION } from '../components/UpdateToast.jsx';
import { createWorldCup, currentStage, groupCount, SIZES, STAGE_NAME } from '../game/worldcup.js';

export default function Home({ state, update, reset, go, server, leaveServer }) {
  const { teams, draft, wc, history } = state;
  const size = teamCount(state);
  const canResize = teams.length === 0 && !draft && !wc;
  const [viewTeam, setViewTeam] = useState(null);
  const [settings, setSettings] = useState(false);
  const full = teams.length >= size;
  const draftPicks = draft ? Object.keys(draft.picks).length : 0;

  const startDraft = () => {
    if (!draft) update((s) => ({ ...s, draft: { formation: null, picks: {}, roll: null } }));
    go('draft');
  };
  const startWorldCup = () => {
    const created = createWorldCup(teams);
    update((s) => ({ ...s, wc: created }));
    go('wc');
  };

  let cta;
  if (wc) {
    cta = (
      <button className="btn btn-gold btn-block" onClick={() => go('wc')}>
        🏆 월드컵 이어하기 · {wc.done ? '결과 보기' : STAGE_NAME[currentStage(wc)]}
      </button>
    );
  } else if (full) {
    cta = (
      <button className="btn btn-gold btn-block" onClick={startWorldCup}>
        🏆 {size}팀 완성! 월드컵 시작
      </button>
    );
  } else if (draft) {
    cta = (
      <button className="btn btn-gold btn-block" onClick={startDraft}>
        팀 {teams.length + 1} 이어서 만들기 · {draftPicks}/11
      </button>
    );
  } else {
    cta = (
      <button className="btn btn-gold btn-block" onClick={startDraft}>
        ＋ 팀 {teams.length + 1} 만들기
      </button>
    );
  }

  return (
    <>
      <TopBar
        onBack={leaveServer}
        title={`SS리그 · ${SERVERS[server].name}`}
        right={
          <button className="icon-btn" onClick={() => setSettings(true)} aria-label="설정">
            ⚙
          </button>
        }
      />
      <main className="page">
        <section className="hero">
          <div className="hero-count">
            <b>{teams.length}</b> / {size}
          </div>
          <div className="hero-label">
            팀 완성 · {SERVERS[server].title}
          </div>
          <div className="hero-bar">
            <span style={{ width: `${(teams.length / size) * 100}%` }} />
          </div>
          {canResize && (
            <div className="size-pick">
              <div className="size-label">대회 규모 (몇 팀으로 할까요?)</div>
              <div className="size-btns">
                {SIZES.map((n) => (
                  <button
                    key={n}
                    className={`size-btn ${size === n ? 'on' : ''}`}
                    onClick={() => update((s) => ({ ...s, size: n }))}
                  >
                    <b>{n}팀</b>
                    <small>{groupCount(n) ? `조 ${groupCount(n)}개 → ${n / 2}강` : '바로 4강'}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
          {cta}
          {history.length > 0 && (
            <button className="btn btn-ghost btn-block" onClick={() => go('history')}>
              📜 역대 월드컵 기록 ({history.length})
            </button>
          )}
        </section>

        <h2 className="section-title">내 팀들</h2>
        {teams.length === 0 && !draft && <p className="muted">아직 만든 팀이 없어요. 첫 팀을 만들어보세요!</p>}
        <div className="team-grid">
          {teams.map((t, i) => (
            <button key={t.id} className="team-card" onClick={() => setViewTeam(t)}>
              <span className="team-no">#{i + 1}</span>
              <span className="team-name">{t.name}</span>
              <span className="team-sub">{t.formation}</span>
            </button>
          ))}
          {draft && (
            <button className="team-card team-card-draft" onClick={startDraft}>
              <span className="team-no">#{teams.length + 1}</span>
              <span className="team-name">{draft.club?.teamName || '만드는 중…'}</span>
              <span className="team-sub">
                {draft.formation || '포메이션 선택 전'} · {draftPicks}/11
              </span>
            </button>
          )}
        </div>
      </main>

      {viewTeam && (
        <Modal title={viewTeam.name} onClose={() => setViewTeam(null)}>
          <TeamView team={viewTeam} />
        </Modal>
      )}
      {settings && (
        <Settings state={state} update={update} reset={reset} server={server} onClose={() => setSettings(false)} />
      )}
    </>
  );
}

function Settings({ state, update, reset, server, onClose }) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmGame, setConfirmGame] = useState(false);
  const [confirmWc, setConfirmWc] = useState(false);
  const inProgress = state.teams.length > 0 || !!state.draft || !!state.wc;
  const [fx, setFxState] = useState(getFx());
  const toggleFx = (k) => {
    setFx({ [k]: !fx[k] });
    setFxState(getFx());
  };
  const [filling, setFilling] = useState('');
  const remaining = teamCount(state) - state.teams.length;

  // 테스트용: 남은 팀을 같은 규칙으로 자동 드래프트
  const autoFill = async () => {
    const all = await loadPool(server);
    const made = [];
    let draftDone = false;
    const excluded = new Set(state.teams.map((t) => t.clubKey).filter(Boolean));
    for (let i = 0; i < remaining; i++) {
      setFilling(`${i + 1} / ${remaining}`);
      await new Promise((r) => setTimeout(r)); // 진행 표시 갱신
      const no = state.teams.length + i + 1;
      // 만들던 팀부터 이어서 (클럽이 데이터에서 빠졌으면 버리고 새로 뽑음)
      const usable = !state.draft?.club || clubExists(all, state.draft.club);
      const base = i === 0 && usable && (state.draft?.formation || state.draft?.club) ? state.draft : null;
      if (isClubServer(server)) {
        const quota =
          server === 's4' ? remainingQuota(teamCount(state), [...state.teams, ...made], all[0]?.data.confed) : null;
        const r = isLegendServer(server) ? autoDraftLegend(all, excluded, base, quota) : autoDraftClub(all, excluded, base);
        if (!r) break;
        excluded.add(clubKey(r.club));
        made.push({
          id: Date.now() + i, name: r.club.teamName, formation: r.formation, picks: r.picks,
          ovr: teamOvr(r.picks), club: r.club, clubKey: clubKey(r.club),
        });
      } else {
        const { formation, picks } = autoDraft(all, base?.formation, base?.picks || {});
        made.push({ id: Date.now() + i, name: `팀 ${no}`, formation, picks, ovr: teamOvr(picks) });
      }
      if (base) draftDone = true;
    }
    update((s) => ({ ...s, teams: [...s.teams, ...made], draft: draftDone || made.length === remaining ? null : s.draft }));
    setFilling('');
    onClose();
  };

  return (
    <Modal title="설정" onClose={filling ? undefined : onClose}>
      <div className="settings">
        <div className="setting-item">
          <div>
            <b>효과음</b>
            <p className="muted">돌리기, 배치, 골, 우승 효과음</p>
          </div>
          <button className={`btn ${fx.sound ? 'btn-blue' : 'btn-ghost'}`} onClick={() => toggleFx('sound')}>
            {fx.sound ? '켜짐' : '꺼짐'}
          </button>
        </div>
        <div className="setting-item">
          <div>
            <b>진동</b>
            <p className="muted">결과가 나올 때 진동 (안드로이드)</p>
          </div>
          <button className={`btn ${fx.vibe ? 'btn-blue' : 'btn-ghost'}`} onClick={() => toggleFx('vibe')}>
            {fx.vibe ? '켜짐' : '꺼짐'}
          </button>
        </div>
        <div className="setting-item">
          <div>
            <b>남은 팀 자동 생성</b>
            <p className="muted">테스트용이에요. 같은 규칙으로 {remaining}팀을 자동으로 채워요.</p>
          </div>
          <button className="btn btn-blue" disabled={!remaining || !!filling || !!state.wc} onClick={autoFill}>
            {filling || '자동 생성'}
          </button>
        </div>
        <div className="setting-item">
          <div>
            <b>월드컵만 다시 하기</b>
            <p className="muted">진행 중인 월드컵만 지워요. 만든 팀은 그대로 두고, 조 추첨부터 새로 시작할 수 있어요.</p>
          </div>
          {confirmWc ? (
            <button
              className="btn btn-red"
              onClick={() => {
                update((s) => ({ ...s, wc: null }));
                onClose();
              }}
            >
              정말 초기화
            </button>
          ) : (
            <button className="btn btn-ghost" disabled={!state.wc} onClick={() => setConfirmWc(true)}>
              초기화
            </button>
          )}
        </div>
        <div className="setting-item">
          <div>
            <b>진행 중인 게임만 초기화</b>
            <p className="muted">만든 팀, 만드는 중인 팀, 진행 중인 월드컵을 지우고 팀 1부터 다시 시작해요. 역대 월드컵 기록은 남아요.</p>
          </div>
          {confirmGame ? (
            <button
              className="btn btn-red"
              onClick={() => {
                update((s) => ({ ...s, teams: [], draft: null, wc: null }));
                onClose();
              }}
            >
              정말 초기화
            </button>
          ) : (
            <button className="btn btn-ghost" disabled={!inProgress} onClick={() => setConfirmGame(true)}>
              초기화
            </button>
          )}
        </div>
        <div className="setting-item">
          <div>
            <b>{SERVERS[server].name} 전체 초기화</b>
            <p className="muted">이 서버의 모든 팀, 진행 중인 월드컵, 역대 기록까지 전부 지워져요. 다른 서버는 그대로예요.</p>
          </div>
          {confirmReset ? (
            <button
              className="btn btn-red"
              onClick={() => {
                reset();
                onClose();
              }}
            >
              정말 초기화
            </button>
          ) : (
            <button className="btn btn-ghost" onClick={() => setConfirmReset(true)}>
              초기화
            </button>
          )}
        </div>
        <p className="muted small">
          데이터: transfermarkt-datasets (CC0) · 위키백과 (CC BY-SA) · 역대 선수 (13/14~25/26 시즌이 더 자주 나와요) · 프리미어리그 전체 팀 + 라리가·세리에 A·분데스리가에서 챔피언스리그 본선에 나갔던 팀 + 그 외 유럽 명문 21팀.
          <br />
          버전 {APP_VERSION}
        </p>
      </div>
    </Modal>
  );
}
