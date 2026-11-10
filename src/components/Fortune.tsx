import { useState } from 'react';
import { Avatar } from './Avatar';
import { drawFortune, type Couple, type DailyFortune, type FortuneCategory, type Profile } from '../lib/api';

const CATEGORY: Record<FortuneCategory, string> = { cheer: '응원', quote: '명언', advice: '조언' };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Hand-made SVG fortune cookie (kept apart from the character art). Two halves + a paper slip. */
export function FortuneCookie({ open, shaking }: { open: boolean; shaking: boolean }) {
  return (
    <span className={`cookie ${open ? 'open' : ''} ${shaking ? 'shake' : ''}`} aria-hidden>
      <svg viewBox="0 0 120 84" width="108" height="76">
        <defs>
          <radialGradient id="cookie-fill" cx="45%" cy="35%" r="70%">
            <stop offset="0" stopColor="#FBE3B0" />
            <stop offset="0.65" stopColor="#F0C47E" />
            <stop offset="1" stopColor="#DFA75C" />
          </radialGradient>
        </defs>
        <g className="paper">
          <rect x="41" y="27" width="38" height="15" rx="2.5" fill="#FFFDF7" stroke="#E2D6C0" strokeWidth="1.2" />
          <path d="M47 33h26M47 37h18" stroke="#E8DCC6" strokeWidth="1.4" strokeLinecap="round" />
        </g>
        <g className="half-l">
          <path d="M60 24C50 9 17 7 7 27C-1 44 17 61 50 71C56 59 62 43 60 24Z" fill="url(#cookie-fill)" stroke="#C99351" strokeWidth="2" strokeLinejoin="round" />
          <path d="M17 29C22 20 33 16 43 18" fill="none" stroke="#FFF4DA" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
          <circle cx="22" cy="44" r="1.3" fill="#D29A55" /><circle cx="33" cy="54" r="1" fill="#D29A55" />
        </g>
        <g className="half-r">
          <path d="M60 24C70 9 103 7 113 27C121 44 103 61 70 71C64 59 58 43 60 24Z" fill="url(#cookie-fill)" stroke="#C99351" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="98" cy="42" r="1.3" fill="#D29A55" /><circle cx="88" cy="54" r="1" fill="#D29A55" />
        </g>
        <g className="fold">
          <path d="M60 27C56 44 53 58 50 71C55 77 65 77 70 71C67 58 64 44 60 27Z" fill="#E3AC62" stroke="#C99351" strokeWidth="2" strokeLinejoin="round" />
        </g>
      </svg>
    </span>
  );
}

/** "오늘의 포춘쿠키 🥠" — one cookie each, side by side. */
export function FortuneSection({ couple, today, fortunes, loading, reload }: {
  couple: Couple; today: string; fortunes: DailyFortune[] | undefined; loading: boolean; reload: () => Promise<void>;
}) {
  const of = (p: Profile) => fortunes?.find((f) => f.profile_id === p.id && f.fortune_date === today);
  return (
    <section className="section" aria-labelledby="h-fortune">
      <div className="section-head"><h2 id="h-fortune">오늘의 포춘쿠키 🥠</h2><span className="section-sub">하루에 하나씩</span></div>
      <div className="fortune-grid">
        {/* key by day: at KST midnight both cookies close again */}
        <FortuneSlot key={`${couple.me.id}-${today}`} person={couple.me} isMe fortune={of(couple.me)} loading={loading} reload={reload} />
        {couple.partner ? (
          <FortuneSlot key={`${couple.partner.id}-${today}`} person={couple.partner} isMe={false} fortune={of(couple.partner)} loading={loading} reload={reload} />
        ) : (
          <div className="fortune-slot waiting"><p className="muted small">상대방이 들어오면<br />같이 뽑을 수 있어요</p></div>
        )}
      </div>
    </section>
  );
}

type Phase = 'idle' | 'shaking' | 'opening' | 'revealed';

function FortuneSlot({ person, isMe, fortune, loading, reload }: {
  person: Profile; isMe: boolean; fortune: DailyFortune | undefined; loading: boolean; reload: () => Promise<void>;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [drawn, setDrawn] = useState<DailyFortune | null>(null);
  const [error, setError] = useState('');
  const shown = drawn ?? fortune ?? null;            // a saved result (mine just drawn, or loaded)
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
      setError('쿠키가 안 열렸어요. 다시 눌러 주세요!');
    }
  };

  return (
    <div className={`fortune-slot ${open ? 'is-open' : ''}`}>
      <div className="fortune-who">
        <Avatar id={person.avatar_id} size={26} alt="" />
        <b>{person.nickname}</b>{isMe && <em>나</em>}
      </div>

      {/* always the same element, so the open/close transition can play */}
      <button className="cookie-btn" onClick={draw} disabled={!isMe || !!shown || busy || loading}
        aria-label={isMe ? '포춘쿠키 열기' : `${person.nickname}의 포춘쿠키`}>
        <FortuneCookie open={open} shaking={phase === 'shaking'} />
      </button>

      {shown && open ? (
        <div className={`fortune-slip ${phase === 'revealed' ? 'reveal' : ''}`} aria-live="polite">
          <span className="fortune-cat">{CATEGORY[shown.category]}</span>
          <p>{shown.message_text}</p>
          {isMe && <small className="muted">오늘의 포춘쿠키를 이미 뽑았어요 ✓</small>}
        </div>
      ) : isMe ? (
        <>
          <button className="btn primary small fortune-draw" onClick={draw} disabled={busy || loading}>
            {busy ? '여는 중…' : '오늘의 운세 뽑기'}
          </button>
          {error && <p className="error small">{error}</p>}
        </>
      ) : (
        <p className="muted small fortune-wait">{loading ? '불러오는 중…' : '아직 안 뽑았어!'}</p>
      )}
    </div>
  );
}
