import { useState } from 'react';
import { COPY, LOGO_TEXT, personColor, stickerSrc } from '../config';
import { Mascot } from '../components/Mascot';
import { Avatar } from '../components/Avatar';
import { RoutineCard } from '../components/RoutineCard';
import { FortuneSection } from '../components/Fortune';
import { Interpretation } from '../components/Interpretation';
import { formatLong, formatTime, weekOf } from '../lib/date';
import { useLive } from '../lib/live';
import { loadRange, postMessage, type Couple, type DailyMessage, type Profile } from '../lib/api';
import { quoteSavedAt, quoteSigner } from '../lib/quote';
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

      <FortuneSection couple={couple} today={today} fortunes={range.data?.fortunes} draws={range.data?.draws} loading={!range.data} reload={range.reload} />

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
            <RoutineCard key={p.id} person={p} isMe={p.id === me.id} meId={me.id} people={people} color={colorOf(p)} goals={goalsOf(couple.goals, p.id)}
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
  const [base, setBase] = useState(0);            // version the edit started from (0 = none yet)
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (loading) return <div className="card quote-card"><p className="muted small">불러오는 중…</p></div>;

  const people = [couple.me, couple.partner];
  // shown as the person who saved it last (same rule as the calendar)
  const signer = message ? quoteSigner(message, people) : null;

  // Editing REPLACES today's 명언: the box starts empty (the current text is only a
  // greyed hint), so a new phrase can't end up appended under the old one.
  const startEdit = () => {
    setDraft('');
    setBase(message?.version ?? 0);
    setConflict(false);
    setError('');
    setEditing(true);
  };

  const save = async () => {
    if (!draft.trim()) return;
    setBusy(true);
    setError('');
    // after a conflict the person has seen the newer text, so save on top of it
    const expected = conflict ? (message?.version ?? 0) : base;
    try {
      await postMessage(draft, expected);
      setEditing(false);
      setConflict(false);
    } catch (e) {
      if (e instanceof Error && e.message === 'conflict') {
        setConflict(true);
      } else {
        setError('저장하지 못했어요. 다시 시도해 주세요.');
      }
    } finally {
      setBusy(false);
      await onSaved();
    }
  };

  if (editing) {
    return (
      <div className="card quote-card stack">
        {conflict && message && (
          <div className="conflict-note" role="alert">
            <b>{quoteSigner(message, people)?.nickname ?? '상대방'}</b>이(가) 방금 명언을 고쳤어요.
            <p className="conflict-text">{message.content}</p>
            <span className="muted small">내 문장으로 바꾸려면 다시 저장을 눌러 주세요.</span>
          </div>
        )}
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={200} rows={3} autoFocus
          placeholder={message ? message.content : '오늘의 명언을 적어 줘. 예) 오늘도 포기하지 말고 한 걸음씩!'}
          aria-label="오늘의 명언" />
        {message && !draft && (
          <button type="button" className="text-btn quote-reuse" onClick={() => setDraft(message.content)}>
            지금 문구를 불러와서 고치기
          </button>
        )}
        <div className="row end">
          <small className="muted grow">{draft.length}/200</small>
          <button className="btn ghost small" onClick={() => setEditing(false)} disabled={busy}>취소</button>
          <button className="btn primary small" onClick={save} disabled={busy || !draft.trim()}>
            {busy ? '저장 중…' : message || conflict ? '저장' : '남기기'}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
      </div>
    );
  }

  if (!message) {
    return (
      <>
        <button className="card quote-empty" onClick={startEdit}>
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
        <Avatar id={signer?.avatar_id} size={40} alt="" />
        <div className="grow">
          <b className="who-name">{signer?.nickname ?? '알 수 없음'}</b>
          <small className="muted">{formatTime(quoteSavedAt(message))} {message.version > 1 ? '수정' : '작성'}</small>
        </div>
        <button className="text-btn" onClick={startEdit}>수정</button>
      </div>
      <p className="quote-text">{message.content}</p>
      <Interpretation message={message} people={people} editable onSaved={onSaved} />
    </div>
  );
}
