export type Tab = 'home' | 'records' | 'profile';

const ICONS: Record<Tab, string> = {
  home: 'M4 10.5L12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z',
  records: 'M5 6.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1zM4 10.5h16M8.5 4v4M15.5 4v4',
  profile: 'M12 12a3.75 3.75 0 1 0 0-7.5A3.75 3.75 0 0 0 12 12zM5 20c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5',
};
const TABS: { id: Tab; label: string }[] = [
  { id: 'home', label: '홈' },
  { id: 'records', label: '기록' },
  { id: 'profile', label: '프로필' },
];

export function BottomNav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="bottom-nav" aria-label="메뉴">
      {TABS.map((t) => (
        <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => onChange(t.id)}
          aria-current={tab === t.id ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
            <path d={ICONS[t.id]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {t.label}
        </button>
      ))}
    </nav>
  );
}
