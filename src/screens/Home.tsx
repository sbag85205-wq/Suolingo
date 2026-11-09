import { useState } from 'react';
import { COPY, LOGO_TEXT, personColor, stickerSrc } from '../config';
import { Mascot } from '../components/Mascot';
import { Avatar } from '../components/Avatar';
import { RoutineCard } from '../components/RoutineCard';
import { formatLong, formatTime, weekOf } from '../lib/date';
import { useLive } from '../lib/live';
import { loadRange, postMessage, type Couple, type DailyMessage, type Profile } from '../lib/api';
import { dayStatus, goalsOf } from '../lib/routines';

/** Home: logo → 오늘의 명언 (daily_messages) → Weekly Goal → each person's week + 한줄평. */
export function Home({ couple, today }: { couple: Couple; today: string }) {
  const week = weekOf(today);
  const range = useLive(() => loadRange(week[0], week[6]), [week[0]]);
  const { me, partner } = couple;
  const message = range.data?.messages.find((m) => m.date === today) ?? null;

  const people = [me, partner].filter(Boolean) as Profile[];
  const colorOf = (p: Profile) =>
    personColor(p.avatar_id, p.id === me.id ? partner?.avatar_id : me.avatar_id, p.id !== me.id);
  const status = (p: Profile, d: string) => dayStatus(couple.goals, range.data?.checks, p.id, d);
  // this week so far: completed routine-days / routine-days that counted (future days excluded)
  const weekTotals = (p: Profile) => week.filter((d) => d <= today).map((d) => status(p, d))
    .reduce((a, s) => ({ done: a.done + s.done, total: a.total + s.total }), { done: 0, total: 0 });
  // celebrate only when BOTH have at least one routine today and finished all of them
  const bothDone = !!partner && people.every((p) => status(p, today).all);
  const md = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8))}`;

  return (
    <main className="screen with-nav home">
      <header className="home-head">
        <Mascot size={64} />
        <div>
          <h1 className="logo">{LOGO_TEXT}</h1>
          <p className="home-date">{formatLong(today)}</p>
        </div>
      </header>

      <section className="section" aria-labelledby="h-msg">
        <div className="section-head"><h2 id="h-msg">오늘의 명언</h2></div>
        <TodayMessage couple={couple} message={message} loading={!range.data} onSaved={range.reload} />
      </section>

      <section className="section" aria-labelledby="h-goal">
        <div className="section-head">
          <h2 id="h-goal">Weekly Goal</h2>
          <span className="section-sub">{md(week[0])} – {md(week[6])}</span>
        </div>
        <ul className="card goal-list">
          {people.map((p) => {
            const t = status(p, today);
            const w = weekTotals(p);
            return (
              <li key={p.id}>
                <Avatar id={p.avatar_id} size={32} />
                <div className="goal-text">
                  <b>{p.nickname}</b>
                  <span>{t.total ? `오늘 ${t.done}/${t.total}개 완료` : '오늘 루틴 없음'}</span>
                </div>
                <div className="goal-count" aria-label={`이번 주 ${w.total}번 중 ${w.done}번 완료`}>
                  <span className="bar"><i style={{ width: `${w.total ? (w.done / w.total) * 100 : 0}%`, background: colorOf(p).line }} /></span>
                  <b>{w.done}</b><span>/{w.total}</span>
                </div>
              </li>
            );
          })}
          {!partner && <li className="muted small">상대방이 들어오면 여기에 함께 보여요.</li>}
        </ul>
      </section>

      {bothDone && (
        <div className="cheer" role="status">
          <img src={stickerSrc('yay')} alt="" />
          <p>{COPY.bothDone}</p>
        </div>
      )}

      <section className="section" aria-labelledby="h-week">
        <div className="section-head"><h2 id="h-week">오늘의 루틴</h2><span className="section-sub">루틴을 누르면 이번 주 기록</span></div>
        <div className="stack gap-lg">
          {people.map((p) => (
            <RoutineCard key={p.id} person={p} isMe={p.id === me.id} color={colorOf(p)} goals={goalsOf(couple.goals, p.id)}
              week={week} today={today} data={range.data} reload={range.reload} />
          ))}
        </div>
      </section>
    </main>
  );
}

function TodayMessage({ couple, message, loading, onSaved }: {
  couple: Couple; message: DailyMessage | null; loading: boolean; onSaved: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (loading) return <div className="card quote-card"><p className="muted small">불러오는 중…</p></div>;

  const mine = message?.author_id === couple.me.id;
  const author = message ? (mine ? couple.me : couple.partner) : couple.me;

  const save = async () => {
    if (!draft.trim()) return;
    setBusy(true);
    setError('');
    try {
      await postMessage(draft);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error && e.message === 'taken'
        ? '방금 상대방이 먼저 명언을 남겼어요. 오늘은 그 명언을 읽어 볼까요?'
        : '저장하지 못했어요. 다시 시도해 주세요.');
      setEditing(false);
    } finally {
      setBusy(false);
      await onSaved();
    }
  };

  if (editing) {
    return (
      <div className="card quote-card stack">
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={200} rows={3} autoFocus
          placeholder="오늘의 명언을 적어 줘. 예) 오늘도 포기하지 말고 한 걸음씩!" aria-label="오늘의 명언" />
        <div className="row end">
          <small className="muted grow">{draft.length}/200</small>
          <button className="btn ghost small" onClick={() => setEditing(false)} disabled={busy}>취소</button>
          <button className="btn primary small" onClick={save} disabled={busy || !draft.trim()}>
            {busy ? '저장 중…' : mine ? '수정' : '남기기'}
          </button>
        </div>
      </div>
    );
  }

  if (!message) {
    return (
      <>
        <button className="card quote-empty" onClick={() => { setDraft(''); setEditing(true); }}>
          <Avatar id={couple.me.avatar_id} size={40} />
          <span className="grow">{COPY.emptyMessage}</span>
          <span className="pill">남기기</span>
        </button>
        {error && <p className="error">{error}</p>}
      </>
    );
  }

  return (
    <div className="card quote-card">
      <div className="quote-head">
        <Avatar id={author?.avatar_id} size={40} alt="" />
        <div className="grow">
          <b className="who-name">{author?.nickname}</b>
          <small className="muted">
            {formatTime(message.created_at)}{message.updated_at !== message.created_at && ' · 수정됨'}
          </small>
        </div>
        {mine && (
          <button className="text-btn" onClick={() => { setDraft(message.content); setEditing(true); }}>수정</button>
        )}
      </div>
      <p className="quote-text">{message.content}</p>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
