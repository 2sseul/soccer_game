import { useState } from 'react';
import { TopBar } from '../components/ui.jsx';
import { SERVERS, teamCount } from '../game/store.js';
import InstallGuide from '../components/InstallGuide.jsx';

const hasData = (st) => st.teams.length > 0 || !!st.draft || !!st.wc || st.history.length > 0;

export default function ServerSelect({ root, onSelect, onReset }) {
  const [confirm, setConfirm] = useState(null); // 초기화 확인 중인 서버 id
  return (
    <>
      <TopBar title="SS리그" />
      <main className="page narrow">
        <h2 className="section-title center">서버를 선택하세요</h2>
        <p className="hint center">서버마다 팀, 월드컵, 역대 기록이 따로 저장돼요.</p>
        <div className="server-list">
          {Object.values(SERVERS).map((sv) => {
            const st = root.servers[sv.id];
            const status = st.wc
              ? st.wc.done
                ? '월드컵 종료 · 결과 확인'
                : '월드컵 진행 중'
              : `${st.teams.length} / ${teamCount(st)}팀 완성`;
            return (
              <div key={sv.id} className="server-wrap">
                <button className={`server-card server-${sv.id}`} onClick={() => onSelect(sv.id)}>
                  <div className="sv-top">
                    <span className="sv-name">{sv.name}</span>
                    <span className="sv-status">{status}</span>
                  </div>
                  <div className="sv-title">{sv.title}</div>
                  <div className="sv-desc">{sv.desc}</div>
                  {st.history.length > 0 && <div className="sv-hist">🏆 역대 월드컵 {st.history.length}회</div>}
                </button>
                {hasData(st) &&
                  (confirm === sv.id ? (
                    <div className="sv-reset">
                      <span>{sv.name}의 팀·월드컵·역대 기록이 모두 지워져요.</span>
                      <button className="btn btn-ghost btn-sm" onClick={() => setConfirm(null)}>
                        취소
                      </button>
                      <button
                        className="btn btn-red btn-sm"
                        onClick={() => {
                          onReset(sv.id);
                          setConfirm(null);
                        }}
                      >
                        정말 초기화
                      </button>
                    </div>
                  ) : (
                    <button className="sv-reset-link" onClick={() => setConfirm(sv.id)}>
                      {sv.name} 초기화
                    </button>
                  ))}
              </div>
            );
          })}
        </div>
        <InstallGuide />
      </main>
    </>
  );
}
