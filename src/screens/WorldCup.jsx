import { useState } from 'react';
import MatchDetail from '../components/MatchDetail.jsx';
import LiveMatch from '../components/LiveMatch.jsx';
import SetPieceEditor from '../components/SetPieceEditor.jsx';
import TeamView from '../components/TeamView.jsx';
import { BracketView, GroupsView, Leaders, StatsView } from '../components/WcViews.jsx';
import { Ovr, TopBar } from '../components/ui.jsx';
import Burst from '../components/Burst.jsx';
import { sfx } from '../sfx.js';
import { ratings } from '../game/sim.js';
import {
  archive, currentStage, finishLive, GROUP_NAMES, nextMatch, playAll, playStage, setLivePens, startLive, STAGE_NAME,
} from '../game/worldcup.js';

export default function WorldCup({ state, update, go }) {
  const wc = state.wc;
  const hasGroups = wc.groups.length > 0;
  const [tab, setTab] = useState(wc.done ? 'stats' : currentStage(wc) === 'group' ? 'group' : 'ko');
  const [detail, setDetail] = useState(null);
  const [showLive, setShowLive] = useState(!!wc.live);
  const [setPieces, setSetPieces] = useState(false);
  const saveSetPieces = (idx, sp) =>
    update((s) => ({ ...s, wc: { ...s.wc, teams: s.wc.teams.map((t, i) => (i === idx ? { ...t, setPieces: sp } : t)) } }));
  const next = nextMatch(wc);
  const no = state.history.length + 1;

  const afterPlayed = (played) => {
    if (played.done) {
      sfx.fanfare();
      setTab('stats');
    } else if (currentStage(played) !== 'group') setTab('ko');
  };
  const run = (fn) => {
    sfx.unlock();
    const played = fn(wc); // 랜덤은 상태 업데이트 바깥에서
    update((s) => ({ ...s, wc: played }));
    if (!played.done) sfx.whistle();
    afterPlayed(played);
  };

  // 한 경기씩: 문자중계로 보기 (결과는 시작할 때 계산해서 저장)
  const watch = () => {
    sfx.unlock();
    if (!wc.live) {
      const started = startLive(wc);
      update((s) => ({ ...s, wc: started }));
    }
    setShowLive(true);
  };
  const onPens = (orders) => {
    const withPens = setLivePens(wc, orders);
    update((s) => ({ ...s, wc: withPens }));
  };
  const onLiveFinish = () => {
    const id = wc.live.id;
    const played = finishLive(wc);
    update((s) => ({ ...s, wc: played }));
    setShowLive(false);
    setDetail(played.matches.find((m) => m.id === id));
    afterPlayed(played);
  };

  const finish = () => {
    const record = archive(wc, no);
    update((s) => ({ ...s, history: [record, ...s.history], wc: null, teams: [], draft: null }));
    go('home');
  };

  const stageLabel = (m) => (m.stage === 'group' ? `${GROUP_NAMES[m.group]}조 ${m.md}차전` : STAGE_NAME[m.stage]);

  return (
    <>
      <TopBar onBack={() => go('home')} title={`제${no}회 SS리그 월드컵`} />
      <main className="page">
        {wc.done ? (
          <Champion wc={wc} onFinish={finish} />
        ) : (
          <section className="next-card">
            <div className="next-stage">{stageLabel(next)}</div>
            <div className="next-teams">
              <TeamChip team={wc.teams[next.a]} />
              <span className="vs">VS</span>
              <TeamChip team={wc.teams[next.b]} />
            </div>
            <div className="next-actions">
              <button className="btn btn-gold" onClick={watch}>
                {wc.live ? '📻 중계 이어 보기' : '📻 경기 시작 (문자중계)'}
              </button>
              <button className="btn btn-ghost" disabled={!!wc.live} onClick={() => setSetPieces(true)}>
                🎯 세트피스 키커
              </button>
              <button className="btn btn-blue" disabled={!!wc.live} onClick={() => run(playStage)}>
                ⏩ {STAGE_NAME[next.stage]} 모두 진행
              </button>
              <button className="btn btn-ghost" disabled={!!wc.live} onClick={() => run(playAll)}>
                ⏭ 끝까지
              </button>
            </div>
          </section>
        )}

        <div className="tabs tabs-wide">
          {hasGroups && (
            <button className={`tab ${tab === 'group' ? 'on' : ''}`} onClick={() => setTab('group')}>
              조별리그
            </button>
          )}
          <button className={`tab ${tab === 'ko' ? 'on' : ''}`} onClick={() => setTab('ko')}>
            토너먼트
          </button>
          <button className={`tab ${tab === 'stats' ? 'on' : ''}`} onClick={() => setTab('stats')}>
            개인 기록
          </button>
        </div>
        {tab === 'group' && hasGroups && <GroupsView wc={wc} onOpen={setDetail} />}
        {tab === 'ko' && <BracketView wc={wc} onOpen={setDetail} />}
        {tab === 'stats' && <StatsView wc={wc} />}
      </main>
      {setPieces && next && (
        <SetPieceEditor
          entries={[next.a, next.b].map((idx) => ({ idx, team: wc.teams[idx] }))}
          onChange={saveSetPieces}
          onClose={() => setSetPieces(false)}
        />
      )}
      {detail && <MatchDetail match={detail} teams={wc.teams} onClose={() => setDetail(null)} />}
      {wc.live && showLive && (
        <LiveMatch
          key={wc.live.id}
          match={wc.matches.find((m) => m.id === wc.live.id)}
          live={wc.live}
          teams={wc.teams}
          stageLabel={stageLabel(wc.matches.find((m) => m.id === wc.live.id))}
          onPens={onPens}
          onFinish={onLiveFinish}
          onHide={() => setShowLive(false)}
        />
      )}
    </>
  );
}

function TeamChip({ team }) {
  return (
    <div className="team-chip">
      <div className="tc-name">{team.name}</div>
      <div className="tc-sub">
        {team.formation} · <Ovr value={ratings(team).ovr} />
      </div>
    </div>
  );
}

function Champion({ wc, onFinish }) {
  const champ = wc.teams[wc.champion];
  return (
    <section className="champion">
      <div className="burst-anchor burst-anchor-center">
        <Burst big />
      </div>
      <div className="trophy">🏆</div>
      <div className="champ-label">우승</div>
      <div className="champ-name">{champ.name}</div>
      <div className="podium">
        <span>🥈 {wc.teams[wc.runnerUp].name}</span>
        <span>🥉 {wc.teams[wc.third].name}</span>
      </div>
      <Leaders wc={wc} />
      <TeamView team={champ} />
      <button className="btn btn-gold btn-block" onClick={onFinish}>
        기록 저장하고 팀 1부터 다시 만들기
      </button>
    </section>
  );
}
