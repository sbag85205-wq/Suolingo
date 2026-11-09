import { useState } from 'react';
import { COPY, LOGO_TEXT, expressionSrc, personColor } from '../config';
import { Mascot } from '../components/Mascot';
import { Avatar } from '../components/Avatar';
import { HandLine } from '../components/HandLine';
import { WeekRow } from '../components/WeekRow';
import { formatLong, formatTime, weekOf } from '../lib/date';
import { useLive } from '../lib/live';
import { loadRange, postMessage, type Couple, type DailyMessage, type Profile } from '../lib/api';

/** Home, laid out after the hand-drawn wireframe:
 *  logo → 오늘의 한마디 → Weekly Goal → each person's Mon–Sun row + 한줄평. */
export function Home({ couple, today }: { couple: Couple; today: string }) {
  const week = weekOf(today);
  const range = useLive(() => loadRange(week[0], week[6]), [week[0]]);
  const { me, partner } = couple;
  const message = range.data?.messages.find((m) => m.date === today) ?? null;

  const people = [me, partner].filter(Boolean) as Profile[];
  const colorOf = (p: Profile) =>
    personColor(p.avatar_id, p.id === me.id ? partner?.avatar_id : me.avatar_id, p.id !== me.id);
  const goalOf = (p: Profile) => couple.goals.find((g) => g.owner_id === p.id && g.active);
  const doneOn = (p: Profile, d: string) =>
    !!range.data?.checks.some((c) => c.owner_id === p.id && c.date === d && c.completed);
  const bothDone = !!partner && people.every((p) => doneOn(p, today));

  return (
    <main className="screen with-nav diary">
      <header className="logo-head">
        <div className="logo-line">
          <Mascot size={74} className="bob logo-mascot" />
          <h1 className="logo"><span className="highlight">{LOGO_TEXT}</span></h1>
        </div>
        <p className="logo-date">{formatLong(today)}</p>
      </header>

      <section aria-label="오늘의 한마디">
        <p className="label">오늘의 한마디</p>
        <TodayMessage couple={couple} message={message} loading={!range.data} onSaved={range.reload} />
      </section>

      <section className="weekly-band" aria-label="Weekly Goal">
        <h2>Weekly Goal</h2>
        <ul>
          {people.map((p) => (
            <li key={p.id}>
              <i className="dot on" style={{ background: colorOf(p).line }} />
              <b>{p.nickname}</b> · {goalOf(p)?.title ?? '목표 없음'}
              <small> {week.filter((d) => doneOn(p, d)).length}/7</small>
            </li>
          ))}
          {!partner && <li className="muted">상대방을 기다리는 중 💌</li>}
        </ul>
      </section>

      {bothDone && (
        <div className="both-done" role="status">
          <img className="mascot pop-in" src={expressionSrc('yay')} alt="" />
          <p>{COPY.bothDone}</p>
        </div>
      )}

      <section className="week-rows" aria-label="주간 루틴">
        {people.map((p) => (
          <WeekRow key={p.id} person={p} isMe={p.id === me.id} color={colorOf(p)} goal={goalOf(p)}
            week={week} today={today} data={range.data} reload={range.reload} />
        ))}
        {!partner && (
          <p className="muted center-text">상대방이 사이트에 들어와 프로필을 만들면 여기에 나타나요.</p>
        )}
      </section>

      <HandLine />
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

  if (loading) return <p className="muted">불러오는 중…</p>;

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
        ? '앗, 방금 상대방이 먼저 남겼어요! 오늘은 그 한마디를 읽어 볼까?'
        : '저장하지 못했어요. 다시 시도해 줘.');
      setEditing(false);
    } finally {
      setBusy(false);
      await onSaved();
    }
  };

  return (
    <div className="quote-row">
      <div className="who">
        <Avatar id={author?.avatar_id} size={60} alt="" />
        <span className="who-name">{message ? author?.nickname : couple.me.nickname}</span>
      </div>
      <div className="quote-side">
        {editing ? (
          <div className="stack">
            <textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={200} rows={3} autoFocus
              placeholder="예) 오늘도 포기하지 말고 한 걸음씩!" aria-label="오늘의 한마디" />
            <div className="row end">
              <small className="muted grow">{draft.length}/200</small>
              <button className="btn ghost small" onClick={() => setEditing(false)} disabled={busy}>취소</button>
              <button className="btn primary small" onClick={save} disabled={busy || !draft.trim()}>
                {busy ? '저장 중…' : mine ? '수정하기' : '남기기'}
              </button>
            </div>
          </div>
        ) : message ? (
          <>
            <p className="memo">{message.content}</p>
            <div className="row memo-meta">
              <small className="muted grow">
                {formatTime(message.created_at)}{message.updated_at !== message.created_at && ' · 수정됨'}
              </small>
              {mine && (
                <button className="btn ghost small" onClick={() => { setDraft(message.content); setEditing(true); }}>✏️ 수정</button>
              )}
            </div>
          </>
        ) : (
          <button className="memo empty" onClick={() => { setDraft(''); setEditing(true); }}>
            {COPY.emptyMessage} <u>✏️ 남기기</u>
          </button>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}
