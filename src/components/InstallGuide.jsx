import { useEffect, useState } from 'react';
import { canPromptInstall, isIOS, isStandalone, onInstallChange, promptInstall } from '../pwa.js';

const HIDE_KEY = 'myxi-install-guide-hidden';

// 홈 화면 앱으로 실행 중이 아닐 때만 보이는 안내
export default function InstallGuide() {
  const [, rerender] = useState(0);
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDE_KEY) === '1');
  useEffect(() => onInstallChange(() => rerender((n) => n + 1)), []);

  if (hidden || isStandalone()) return null;
  const ios = isIOS();
  const hide = () => {
    localStorage.setItem(HIDE_KEY, '1');
    setHidden(true);
  };

  return (
    <div className="install-guide">
      <div className="ig-head">
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" />
        <div>
          <b>홈 화면에 추가하기</b>
          <span>앱처럼 바로 열리고, 저장도 더 안전하게 유지돼요.</span>
        </div>
      </div>
      {canPromptInstall() ? (
        <button className="btn btn-gold btn-block" onClick={promptInstall}>
          📲 홈 화면에 추가
        </button>
      ) : ios ? (
        <ol className="ig-steps">
          <li>
            <b>Safari</b>로 이 페이지를 열어주세요
          </li>
          <li>
            아래쪽 <b>공유 버튼</b> <span className="ig-icon">⬆︎</span> 을 누르고
          </li>
          <li>
            <b>홈 화면에 추가</b>를 누르면 끝!
          </li>
        </ol>
      ) : (
        <ol className="ig-steps">
          <li>
            브라우저 메뉴 <span className="ig-icon">⋮</span> 를 누르고
          </li>
          <li>
            <b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 눌러주세요
          </li>
        </ol>
      )}
      {ios && (
        <p className="ig-note">
          ⚠️ 아이폰은 Safari와 홈 화면 앱의 저장이 따로예요. 추가한 뒤에는 <b>홈 화면 아이콘으로만</b> 플레이해주세요.
        </p>
      )}
      <button className="ig-close" onClick={hide}>
        다시 보지 않기
      </button>
    </div>
  );
}
