export type Tab = 'home' | 'records' | 'profile';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: '홈', icon: '🏡' },
  { id: 'records', label: '기록', icon: '📅' },
  { id: 'profile', label: '프로필', icon: '🦖' },
];

export function BottomNav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="bottom-nav" aria-label="메뉴">
      {TABS.map((t) => (
        <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => onChange(t.id)}
          aria-current={tab === t.id ? 'page' : undefined}>
          <span aria-hidden>{t.icon}</span>
          {t.label}
        </button>
      ))}
    </nav>
  );
}
