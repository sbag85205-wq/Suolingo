import { useState } from 'react';
import { COPY } from '../config';
import { Mascot } from '../components/Mascot';
import { MessageBubble } from '../components/MessageBubble';
import { GoalCard } from '../components/GoalCard';
import { formatLong } from '../lib/date';
import { useLive } from '../lib/live';
import { loadDay, postMessage, setCheck, type Couple } from '../lib/api';

export function Home({ couple, today }: { couple: Couple; today: string }) {
  const day = useLive(() => loadDay(today), [today]);
  const message = day.data?.message ?? null;
  const people = [couple.me, couple.partner];

  return (
    <main className="screen with-nav">
      <header className="home-head">
        <Mascot size={150} className="bob" />
        <div>
          <p className="date">{formatLong(today)}</p>
          <p className="greet">{COPY.homeGreeting}</p>
        </div>
      </header>

      <section className="card">
        <h3 className="section-title">💬 오늘의 한마디</h3>
        <TodayMessage couple={couple} message={message} loading={!day.data} onSaved={day.reload} />
      </section>

      <section className="card">
        <h3 className="section-title">🌱 오늘의 목표</h3>
        <div className="stack">
          {people.map((p, i) =>
            p ? (
              <GoalCard key={p.id} person={p} isMe={i === 0} goals={couple.goals.filter((g) => g.owner_id === p.id && g.active)}
                checks={day.data?.checks ?? []}
                onToggle={async (goalId, value) => { await setCheck(goalId, value); await day.reload(); }} />
            ) : (
              <div key="waiting" className="goal-card waiting">
                <p>아직 한 사람이 기다리고 있어요 💌</p>
                <small className="muted">상대방이 이 사이트에 들어와서 프로필을 만들면 여기에 나타나요.</small>
              </div>
            ),
          )}
        </div>
      </section>
    </main>
  );
}

function TodayMessage({ couple, message, loading, onSaved }: {
  couple: Couple; message: import('../lib/api').DailyMessage | null; loading: boolean; onSaved: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (loading) return <p className="muted">불러오는 중…</p>;

  const mine = message?.author_id === couple.me.id;
  const author = message ? (mine ? couple.me : couple.partner) : null;

  const save = async () => {
    if (!draft.trim()) return;
    setBusy(true);
    setError('');
    try {
      await postMessage(draft);
      setEditing(false);
      await onSaved();
    } catch (e) {
      setError(e instanceof Error && e.message === 'taken'
        ? '앗, 방금 상대방이 먼저 남겼어요! 오늘은 그 한마디를 읽어 볼까?'
        : '저장하지 못했어요. 다시 시도해 줘.');
      await onSaved();
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <div className="stack">
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={200} rows={3} autoFocus
          placeholder="예) 오늘도 포기하지 말고 한 걸음씩!" />
        <div className="row end">
          <small className="muted grow">{draft.length}/200</small>
          <button className="btn ghost" onClick={() => setEditing(false)} disabled={busy}>취소</button>
          <button className="btn primary" onClick={save} disabled={busy || !draft.trim()}>{busy ? '저장 중…' : mine ? '수정하기' : '남기기'}</button>
        </div>
      </div>
    );
  }

  if (!message) {
    return (
      <div className="empty-msg">
        <p>{COPY.emptyMessage}</p>
        {error && <p className="error">{error}</p>}
        <button className="btn primary" onClick={() => { setDraft(''); setEditing(true); }}>✏️ 한마디 남기기</button>
      </div>
    );
  }

  return (
    <div className="stack">
      <MessageBubble message={message} author={author} mine={mine} />
      {error && <p className="error">{error}</p>}
      {mine && (
        <button className="btn ghost small self-end" onClick={() => { setDraft(message.content); setEditing(true); }}>✏️ 수정</button>
      )}
    </div>
  );
}
