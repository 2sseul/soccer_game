import { useState } from 'react';
import { useGameStore } from './game/store.js';
import ServerSelect from './screens/ServerSelect.jsx';
import Home from './screens/Home.jsx';
import Draft from './screens/Draft.jsx';
import WorldCup from './screens/WorldCup.jsx';
import History from './screens/History.jsx';
import UpdateToast from './components/UpdateToast.jsx';

export default function App() {
  const { root, server, state, update, reset, resetServer, selectServer } = useGameStore();
  const [screen, setScreen] = useState('home');

  if (!server) {
    return (
      <div className="app">
        <ServerSelect
          root={root}
          onReset={resetServer}
          onSelect={(id) => {
            selectServer(id);
            setScreen('home');
          }}
        />
        <UpdateToast />
      </div>
    );
  }

  const props = { state, update, reset, go: setScreen, server, leaveServer: () => selectServer(null) };
  let view;
  if (screen === 'draft' && state.draft) view = <Draft {...props} />;
  else if (screen === 'wc' && state.wc) view = <WorldCup {...props} />;
  else if (screen === 'history') view = <History {...props} />;
  else view = <Home {...props} />;

  return (
    <div className="app">
      {view}
      <UpdateToast />
    </div>
  );
}
