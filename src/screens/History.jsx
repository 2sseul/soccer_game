import { useState } from 'react';
import MatchDetail from '../components/MatchDetail.jsx';
import TeamView from '../components/TeamView.jsx';
import { BracketView, GroupsView, StatsView } from '../components/WcViews.jsx';
import { Ovr, TopBar } from '../components/ui.jsx';

export default function History({ state, go }) {
  const [open, setOpen] = useState(null);
  const [tab, setTab] = useState('champ');
  const [detail, setDetail] = useState(null);

  if (open) {
    return (
      <>
        <TopBar onBack={() => setOpen(null)} title={`제${open.no}회 월드컵`} />
        <main className="page">
          <div className="hist-head">
            <div>🏆 <b>{open.champion.name}</b></div>
            <div className="muted">
              🥈 {open.runnerUp} · 🥉 {open.third} · {new Date(open.date).toLocaleDateString('ko-KR')}
            </div>
          </div>
          <div className="tabs tabs-wide">
            {[
              ['champ', '우승팀'],
              ['ko', '토너먼트'],
              ...(open.groups?.length ? [['group', '조별리그']] : []),
              ['stats', '개인 기록'],
            ].map(([k, l]) => (
              <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>
                {l}
              </button>
            ))}
          </div>
          {tab === 'champ' && <TeamView team={open.champion} />}
          {tab === 'ko' && <BracketView wc={open} onOpen={setDetail} />}
          {tab === 'group' && <GroupsView wc={open} onOpen={setDetail} />}
          {tab === 'stats' && <StatsView wc={open} />}
        </main>
        {detail && <MatchDetail match={detail} teams={open.teams} onClose={() => setDetail(null)} />}
      </>
    );
  }

  return (
    <>
      <TopBar onBack={() => go('home')} title="역대 월드컵" />
      <main className="page">
        {state.history.length === 0 && <p className="muted">아직 기록이 없어요.</p>}
        <ul className="hist-list">
          {state.history.map((h) => (
            <li key={h.id}>
              <button
                className="hist-item"
                onClick={() => {
                  setOpen(h);
                  setTab('champ');
                }}
              >
                <span className="hist-no">제{h.no}회</span>
                <span className="hist-champ">
                  🏆 {h.champion.name} <Ovr value={h.champion.ovr} />
                </span>
                <span className="muted small">
                  준우승 {h.runnerUp} · {new Date(h.date).toLocaleDateString('ko-KR')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
