import { useEffect, useId, useRef, useState } from 'react';
import { Avatar } from './Avatar';
import { drawFortuneMore, MAX_DRAWS, selectFortune, type Couple, type DailyFortune, type FortuneCategory, type FortuneDraw, type Profile } from '../lib/api';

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

/** "오늘의 포춘쿠키" — one card each, side by side. Up to 3 cookies a day; the chosen one is shown. */
export function FortuneSection({ couple, today, fortunes, draws, loading, reload }: {
  couple: Couple; today: string; fortunes: DailyFortune[] | undefined; draws: FortuneDraw[] | undefined;
  loading: boolean; reload: () => Promise<void>;
}) {
  const dayOf = (p: Profile) => fortunes?.find((f) => f.profile_id === p.id && f.fortune_date === today);
  const drawsOf = (p: Profile) =>
    (draws ?? []).filter((d) => d.profile_id === p.id && d.fortune_date === today).sort((a, b) => a.draw_number - b.draw_number);
  return (
    <section className="section" aria-labelledby="h-fortune">
      <div className="section-head"><h2 id="h-fortune">오늘의 포춘쿠키</h2><span className="section-sub">하루 {MAX_DRAWS}번까지</span></div>
      <div className="fortune-grid">
        {/* keyed by day: at KST midnight both cards start over with fresh chances */}
        <FortuneCard key={`${couple.me.id}-${today}`} person={couple.me} isMe day={dayOf(couple.me)} draws={drawsOf(couple.me)} loading={loading} reload={reload} />
        {couple.partner ? (
          <FortuneCard key={`${couple.partner.id}-${today}`} person={couple.partner} isMe={false} day={dayOf(couple.partner)} draws={drawsOf(couple.partner)} loading={loading} reload={reload} />
        ) : (
          <div className="fortune-card waiting"><p className="muted small">상대방이 들어오면<br />같이 뽑을 수 있어요</p></div>
        )}
      </div>
    </section>
  );
}

type Phase = 'idle' | 'shaking' | 'opening' | 'revealed';

function FortuneCard({ person, isMe, day, draws, loading, reload }: {
  person: Profile; isMe: boolean; day: DailyFortune | undefined; draws: FortuneDraw[];
  loading: boolean; reload: () => Promise<void>;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [fresh, setFresh] = useState<FortuneDraw | null>(null);   // just opened, before the reload lands
  const [chooser, setChooser] = useState(false);
  const [error, setError] = useState('');

  const all = fresh && !draws.some((d) => d.id === fresh.id) ? [...draws, fresh] : draws;
  const used = all.length;
  const left = Math.max(0, MAX_DRAWS - used);
  // the chosen phrase: the day's selection, or (right after the first draw) the fresh one
  const chosen: { message_text: string; category: FortuneCategory } | null =
    day?.selected_draw_id ? day : fresh && fresh.draw_number === 1 ? fresh : null;
  const busy = phase === 'shaking' || phase === 'opening';
  // closed while shaking (a fresh cookie), cracked while opening and whenever a phrase is chosen
  const open = phase === 'opening' || (!busy && (phase === 'revealed' || !!chosen));

  const draw = async () => {
    if (!isMe || busy || left === 0) return;         // the server enforces the limit too
    const quick = reducedMotion();
    setError('');
    setPhase('shaking');                             // the cookie closes again, then shakes
    try {
      const [result] = await Promise.all([drawFortuneMore(), sleep(quick ? 0 : 750)]);
      setFresh(result);                              // saved on the server before anything is shown
      setPhase('opening');
      await sleep(quick ? 0 : 450);
      setPhase('revealed');
      await reload();
      if (result.draw_number >= 2) setChooser(true); // compare and pick
    } catch (e) {
      setPhase('idle');
      setError(e instanceof Error && e.message === 'no_draws_left' ? '오늘 기회를 모두 썼어요.' : '쿠키가 안 열렸어요. 다시 눌러 주세요.');
      reload();
    }
  };

  return (
    <article className={`fortune-card ${open ? 'is-open' : ''}`}>
      <header className="fortune-who">
        <Avatar id={person.avatar_id} size={24} alt="" />
        <b>{person.nickname}</b>{isMe && <span className="me-tag">나</span>}
      </header>

      {/* same element every time so the crack animation can play; only the first cookie opens by tap */}
      <button className="cookie-stage" onClick={draw} disabled={!isMe || used > 0 || busy || loading}
        aria-label={isMe ? '포춘쿠키 열기' : `${person.nickname}의 포춘쿠키`}>
        <FortuneCookie open={open} shaking={phase === 'shaking'} />
      </button>

      {chosen && !busy ? (
        <div className={`fortune-note ${phase === 'revealed' && fresh?.draw_number === 1 ? 'reveal' : ''}`} aria-live="polite">
          <span className={`fortune-cat cat-${chosen.category}`}>{CATEGORY[chosen.category]}</span>
          <p>{chosen.message_text}</p>
        </div>
      ) : busy ? (
        <div className="fortune-empty"><p className="muted">쿠키를 여는 중…</p></div>
      ) : isMe ? (
        <div className="fortune-empty">
          <p>오늘의 포춘쿠키를<br />뽑아보세요</p>
          <button className="btn primary small fortune-draw" onClick={draw} disabled={loading}>오늘의 운세 뽑기</button>
        </div>
      ) : (
        <div className="fortune-empty"><p className="muted">{loading ? '불러오는 중…' : '아직 안 뽑았어!'}</p></div>
      )}

      {isMe && used > 0 && !busy && (
        <div className="fortune-actions">
          <span className="fortune-left">{left > 0 ? `남은 기회 ${left}번` : '오늘 기회를 모두 썼어요'}</span>
          {left > 0 && <button className="btn ghost small fortune-more" onClick={draw}>한 번 더 뽑기</button>}
          {used >= 2 && <button className="text-btn fortune-rechoose" onClick={() => setChooser(true)}>다시 선택하기</button>}
        </div>
      )}
      {!isMe && used > 0 && <small className="fortune-left">오늘 {used}번 뽑았어요</small>}
      {error && <p className="error small">{error}</p>}

      {isMe && chooser && (
        <FortuneChooser draws={all} selectedId={day?.selected_draw_id ?? null}
          onClose={() => setChooser(false)}
          onPick={async (id) => { await selectFortune(id); await reload(); setChooser(false); }} />
      )}
    </article>
  );
}

const ORDINAL = ['첫 번째', '두 번째', '세 번째'];
const CIRCLED = ['①', '②', '③'];

/** Bottom sheet: compare today's cookies and keep one. Closing keeps the current choice. */
function FortuneChooser({ draws, selectedId, onPick, onClose }: {
  draws: FortuneDraw[]; selectedId: string | null; onPick: (id: string) => Promise<void>; onClose: () => void;
}) {
  const [pick, setPick] = useState(selectedId ?? draws[draws.length - 1]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sheet = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    sheet.current?.focus();                          // once, when the sheet opens
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const confirm = async () => {
    setBusy(true);
    setError('');
    try { await onPick(pick); } catch { setError('선택하지 못했어요. 다시 시도해 주세요.'); setBusy(false); }
  };

  return (
    <div className="chooser-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="chooser" role="dialog" aria-modal="true" aria-labelledby="chooser-title" tabIndex={-1} ref={sheet}>
        <h3 id="chooser-title">{draws.length >= 3 ? '오늘의 포춘쿠키를 골라줘! 🥠' : '오늘 마음에 드는 문구는? 💚'}</h3>
        <div className="choices" role="radiogroup" aria-label="오늘 뽑은 포춘쿠키">
          {draws.map((d, i) => (
            <button key={d.id} role="radio" aria-checked={pick === d.id} className={`choice ${pick === d.id ? 'on' : ''}`} onClick={() => setPick(d.id)}>
              <span className="choice-head">
                <span>{CIRCLED[i]} {ORDINAL[i]} 포춘쿠키</span>
                {d.id === selectedId && <em>지금 선택</em>}
              </span>
              <span className="fortune-cat">{CATEGORY[d.category]}</span>
              <span className="choice-text">{d.message_text}</span>
            </button>
          ))}
        </div>
        {error && <p className="error small">{error}</p>}
        <div className="chooser-actions">
          <button className="btn ghost" onClick={onClose} disabled={busy}>나중에 고를게요</button>
          <button className="btn primary" onClick={confirm} disabled={busy || !pick}>{busy ? '저장 중…' : '이 문구로 선택하기'}</button>
        </div>
      </div>
    </div>
  );
}
