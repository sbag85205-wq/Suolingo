import { useEffect, useState } from 'react';
import { APP_NAME } from './config';
import { isConfigured } from './lib/supabase';
import { loadCouple, myProfileId, type Couple } from './lib/api';
import { startRealtime, useKstToday, useLive } from './lib/live';
import { Mascot } from './components/Mascot';
import { BottomNav, type Tab } from './components/BottomNav';
import { Welcome } from './screens/Welcome';
import { Setup } from './screens/Setup';
import { Recover } from './screens/Recover';
import { CodeNotice } from './screens/CodeNotice';
import { Home } from './screens/Home';
import { Records } from './screens/Records';
import { Profile } from './screens/Profile';

type Phase =
  | { name: 'loading' }
  | { name: 'welcome'; notice?: string }
  | { name: 'setup' }
  | { name: 'recover' }
  | { name: 'code'; code: string; recovered: boolean }
  | { name: 'app' };

export default function App() {
  const [phase, setPhase] = useState<Phase>({ name: 'loading' });

  useEffect(() => {
    document.title = APP_NAME;
    if (!isConfigured) return;
    // Auto-entry: a stored Supabase session that the server still maps to a profile.
    myProfileId()
      .then((id) => setPhase(id ? { name: 'app' } : { name: 'welcome' }))
      .catch(() => setPhase({ name: 'welcome', notice: '서버에 연결하지 못했어요. 잠시 후 새로고침해 줘.' }));
  }, []);

  if (!isConfigured) {
    return (
      <main className="screen center">
        <Mascot size={180} />
        <p className="error">VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 환경변수를 설정해 줘. (README 참고)</p>
      </main>
    );
  }

  switch (phase.name) {
    case 'loading':
      return <main className="screen center"><Mascot size={180} className="bob" /><p className="muted">들어가는 중…</p></main>;
    case 'welcome':
      return <Welcome notice={phase.notice} onStart={() => setPhase({ name: 'setup' })} onRecover={() => setPhase({ name: 'recover' })} />;
    case 'setup':
      return <Setup onBack={() => setPhase({ name: 'welcome' })} onDone={(code) => setPhase({ name: 'code', code, recovered: false })} />;
    case 'recover':
      return <Recover onBack={() => setPhase({ name: 'welcome' })} onDone={(code) => setPhase({ name: 'code', code, recovered: true })} />;
    case 'code':
      return <CodeNotice code={phase.code} recovered={phase.recovered} onContinue={() => setPhase({ name: 'app' })} />;
    case 'app':
      return <Main onSignedOut={() => setPhase({ name: 'welcome', notice: '이 기기의 연결이 끊겼어요. 복구 코드로 다시 들어와 줘.' })} />;
  }
}

const profileKey = (c: Couple) =>
  [c.me.nickname, c.me.avatar_id, ...c.goals.filter((g) => g.owner_id === c.me.id).map((g) => g.title)].join('|');

function Main({ onSignedOut }: { onSignedOut: () => void }) {
  const [tab, setTab] = useState<Tab>('home');
  const today = useKstToday();
  const couple = useLive(loadCouple, []);

  useEffect(() => startRealtime(), []);
  useEffect(() => { if (couple.data === null) onSignedOut(); }, [couple.data, onSignedOut]);
  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  if (!couple.data) {
    return (
      <main className="screen center">
        <Mascot size={180} className="bob" />
        <p className="muted">{couple.error ? '불러오지 못했어요. 연결을 확인해 줘.' : '불러오는 중…'}</p>
        {couple.error && <button className="btn ghost" onClick={couple.reload}>다시 시도</button>}
      </main>
    );
  }

  return (
    <>
      {tab === 'home' && <Home couple={couple.data} today={today} />}
      {tab === 'records' && <Records couple={couple.data} today={today} />}
      {tab === 'profile' && (
        // re-mount when my saved values change so the form shows them
        <Profile key={profileKey(couple.data)} couple={couple.data} />
      )}
      <BottomNav tab={tab} onChange={setTab} />
    </>
  );
}
