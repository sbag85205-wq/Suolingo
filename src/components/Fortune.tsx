import { useId, useState } from 'react';
import { Avatar } from './Avatar';
import { drawFortune, type Couple, type DailyFortune, type FortuneCategory, type Profile } from '../lib/api';

// 'cheer' is no longer drawn, but cookies opened before keep their label.
const CATEGORY: Record<FortuneCategory, string> = { cheer: '응원', quote: '명언', advice: '조언' };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// One cookie shape; when it opens, the same shape is split along a zig-zag crack.
const BODY = 'M20 66C16 44 36 28 62 28C88 28 104 44 102 62C101 70 94 74 86 70C78 66 72 60 62 62C52 64 46 74 34 75C26 76 21 72 20 66Z';
const POCKET = 'M62 62C68 51 80 46 94 49C98 54 98 62 94 66C86 68 76 64 62 62Z';
const CRACK = '58,0 54,24 62,42 55,58 63,78 58,100';

/** Hand-drawn SVG fortune cookie (separate from the character art): closed → cracked in two, paper slip above. */
export function FortuneCookie({ open, shaking }: { open: boolean; shaking: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');   // two cookies on one page → unique SVG ids
  const id = (name: string) => `${name}-${uid}`;
  return (
    <span className={`cookie ${open ? 'open' : ''} ${shaking ? 'shake' : ''}`} aria-hidden>
      <svg viewBox="0 0 120 100" width="104" height="87">
        <defs>
          <linearGradient id={id('fill')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFDC97" />
            <stop offset="1" stopColor="#F1B862" />
          </linearGradient>
          <clipPath id={id('left')}><polygon points={`0,0 ${CRACK} 0,100`} /></clipPath>
          <clipPath id={id('right')}><polygon points={`${CRACK} 120,100 120,0`} /></clipPath>
          <clipPath id={id('body')}><path d={BODY} /></clipPath>
        </defs>
        <g className="paper">
          <rect x="40" y="6" width="40" height="17" rx="2.5" fill="#FFFDF7" stroke="#E4D9C6" strokeWidth="1.2" />
          <path d="M46 12.5h28M46 17h19" stroke="#E6DBC7" strokeWidth="1.5" strokeLinecap="round" />
        </g>
        {(['l', 'r'] as const).map((side) => (
          <g key={side} className={`half half-${side}`} clipPath={`url(#${id(side === 'l' ? 'left' : 'right')})`}>
            <path d={BODY} fill={`url(#${id('fill')})`} stroke="#D29A4D" strokeWidth="2.2" strokeLinejoin="round" />
            <path d={POCKET} fill="#E9AE58" stroke="#D29A4D" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M33 41C41 34 51 31 61 31" fill="none" stroke="#FFF0CC" strokeWidth="3" strokeLinecap="round" />
            {/* crack edge, only visible once split */}
            <polyline className="crack" points={CRACK} fill="none" stroke="#C98C40" strokeWidth="2.4" clipPath={`url(#${id('body')})`} />
          </g>
        ))}
        {/* paper tab peeking out of the closed cookie */}
        <g className="tab">
          <rect x="84" y="59" width="19" height="9" rx="1.5" transform="rotate(26 93 63)" fill="#FFFDF7" stroke="#E4D9C6" strokeWidth="1.1" />
        </g>
      </svg>
    </span>
  );
}

/** "오늘의 포춘쿠키" — one cookie each, side by side. */
export function FortuneSection({ couple, today, fortunes, loading, reload }: {
  couple: Couple; today: string; fortunes: DailyFortune[] | undefined; loading: boolean; reload: () => Promise<void>;
}) {
  const of = (p: Profile) => fortunes?.find((f) => f.profile_id === p.id && f.fortune_date === today);
  return (
    <section className="section" aria-labelledby="h-fortune">
      <div className="section-head"><h2 id="h-fortune">오늘의 포춘쿠키</h2><span className="section-sub">하루에 하나씩</span></div>
      <div className="fortune-grid">
        {/* keyed by day: at KST midnight both cookies close again */}
        <FortuneCard key={`${couple.me.id}-${today}`} person={couple.me} isMe fortune={of(couple.me)} loading={loading} reload={reload} />
        {couple.partner ? (
          <FortuneCard key={`${couple.partner.id}-${today}`} person={couple.partner} isMe={false} fortune={of(couple.partner)} loading={loading} reload={reload} />
        ) : (
          <div className="fortune-card waiting"><p className="muted small">상대방이 들어오면<br />같이 뽑을 수 있어요</p></div>
        )}
      </div>
    </section>
  );
}

type Phase = 'idle' | 'shaking' | 'opening' | 'revealed';

function FortuneCard({ person, isMe, fortune, loading, reload }: {
  person: Profile; isMe: boolean; fortune: DailyFortune | undefined; loading: boolean; reload: () => Promise<void>;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [drawn, setDrawn] = useState<DailyFortune | null>(null);
  const [error, setError] = useState('');
  const shown = drawn ?? fortune ?? null;            // a saved result (just drawn, or loaded)
  const open = phase === 'opening' || phase === 'revealed' || (phase === 'idle' && !!shown);
  const busy = phase === 'shaking' || phase === 'opening';

  const draw = async () => {
    if (!isMe || busy || shown) return;              // no double draws (the server also refuses)
    const quick = reducedMotion();
    setError('');
    setPhase('shaking');
    try {
      const [result] = await Promise.all([drawFortune(), sleep(quick ? 0 : 750)]);
      setDrawn(result);                             // saved on the server before anything is shown
      setPhase('opening');
      await sleep(quick ? 0 : 450);
      setPhase('revealed');
      reload();
    } catch {
      setPhase('idle');
      setError('쿠키가 안 열렸어요. 다시 눌러 주세요.');
    }
  };

  return (
    <article className={`fortune-card ${open ? 'is-open' : ''}`}>
      <header className="fortune-who">
        <Avatar id={person.avatar_id} size={24} alt="" />
        <b>{person.nickname}</b>{isMe && <span className="me-tag">나</span>}
      </header>

      {/* always the same element so the open transition can play */}
      <button className="cookie-stage" onClick={draw} disabled={!isMe || !!shown || busy || loading}
        aria-label={isMe ? '포춘쿠키 열기' : `${person.nickname}의 포춘쿠키`}>
        <FortuneCookie open={open} shaking={phase === 'shaking'} />
      </button>

      {shown && open ? (
        <div className={`fortune-note ${phase === 'revealed' ? 'reveal' : ''}`} aria-live="polite">
          <span className={`fortune-cat cat-${shown.category}`}>{CATEGORY[shown.category]}</span>
          <p>{shown.message_text}</p>
        </div>
      ) : isMe ? (
        <div className="fortune-empty">
          <p>오늘의 포춘쿠키를<br />뽑아보세요</p>
          <button className="btn primary small fortune-draw" onClick={draw} disabled={busy || loading}>
            {busy ? '여는 중…' : '오늘의 운세 뽑기'}
          </button>
          {error && <p className="error small">{error}</p>}
        </div>
      ) : (
        <div className="fortune-empty"><p className="muted">{loading ? '불러오는 중…' : '아직 안 뽑았어!'}</p></div>
      )}

      {shown && open && isMe && <small className="fortune-done">오늘의 포춘쿠키를 이미 뽑았어요 ✓</small>}
    </article>
  );
}
