import { useState, type CSSProperties } from 'react';
import { notePlaceholder, type AVATARS } from '../config';
import { Avatar } from './Avatar';
import { formatShort, weekdayKo } from '../lib/date';
import { saveNote, setCheck, type Goal, type Profile, type RangeData } from '../lib/api';

type Color = (typeof AVATARS)[number];

/** One person's card: header, Mon–Sun circles, and the selected day's 한줄평. */
export function WeekRow({ person, isMe, color, goal, week, today, data, reload }: {
  person: Profile; isMe: boolean; color: Color; goal: Goal | undefined;
  week: string[]; today: string; data: RangeData | undefined; reload: () => Promise<void>;
}) {
  const [picked, setPicked] = useState(today);
  const selected = week.includes(picked) && picked <= today ? picked : today;

  const doneOn = (d: string) => !!data?.checks.some((c) => c.owner_id === person.id && c.date === d && c.completed);
  const noteOn = (d: string) => data?.notes.find((n) => n.owner_id === person.id && n.date === d);
  const note = noteOn(selected);
  const editable = isMe && selected === today;
  const done = doneOn(selected);

  return (
    <article className="card week-card" style={{ '--c': color.line, '--c-soft': color.soft } as CSSProperties}>
      <header className="week-head">
        <Avatar id={person.avatar_id} size={40} alt="" />
        <div className="grow">
          <b className="who-name">{person.nickname}{isMe && <em> · 나</em>}</b>
          <span className="muted small">{goal?.title ?? '목표 없음'}</span>
        </div>
      </header>

      <ol className="days" aria-label={`${person.nickname}의 이번 주`}>
        {week.map((d, i) => {
          const future = d > today;
          const isDone = doneOn(d);
          return (
            <li key={d}>
              <span className={`wd ${d === today ? 'is-today' : ''}`}>{d === today ? '오늘' : weekdayKo(i)}</span>
              <button
                className={`day-dot ${isDone ? 'done' : ''} ${d === today ? 'today' : ''} ${d === selected ? 'sel' : ''}`}
                disabled={future} onClick={() => setPicked(d)} aria-pressed={d === selected}
                aria-label={`${formatShort(d)} ${future ? '' : isDone ? '완료' : '미완료'}${noteOn(d) ? ', 한줄평 있음' : ''}`}>
                {Number(d.slice(8))}
              </button>
              <i className={`note-mark ${noteOn(d) ? 'on' : ''}`} aria-hidden />
            </li>
          );
        })}
      </ol>

      <div className="note-area">
        <div className="note-head">
          <span>{formatShort(selected)}</span>
          <span className={`chip ${done ? 'done' : ''}`}>{done ? '완료' : selected === today ? '진행 중' : '미완료'}</span>
        </div>

        {editable && !data ? (
          <p className="muted small">불러오는 중…</p>
        ) : editable ? (
          // mounted only after data arrives, so the editor starts from the saved note
          <>
            {goal && <CheckToggle goalId={goal.id} title={goal.title} done={doneOn(today)} onSaved={reload} />}
            <NoteEditor key={today} saved={note?.content ?? ''} placeholder={notePlaceholder(goal?.title)} onSaved={reload} />
          </>
        ) : note ? (
          <p className="note-text">{note.content}</p>
        ) : (
          <p className="muted small">{data ? '이 날은 한줄평이 없어요.' : '불러오는 중…'}</p>
        )}
      </div>
    </article>
  );
}

function CheckToggle({ goalId, title, done, onSaved }: { goalId: string; title: string; done: boolean; onSaved: () => Promise<void> }) {
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const [error, setError] = useState(false);
  const shown = optimistic ?? done;

  const toggle = async () => {
    const next = !shown;
    setOptimistic(next);
    setError(false);
    try {
      await setCheck(goalId, next);
      await onSaved();
    } catch {
      setError(true);
    } finally {
      setOptimistic(null);
    }
  };

  return (
    <>
      <button className={`check-btn ${shown ? 'done' : ''}`} onClick={toggle} aria-pressed={shown}>
        <span className="box" aria-hidden>
          <svg viewBox="0 0 16 16" width="14" height="14"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        {shown ? `오늘 ${title} 완료했어요` : `오늘 ${title} 완료하기`}
      </button>
      {error && <p className="error">저장하지 못했어요. 다시 눌러 주세요.</p>}
    </>
  );
}

function NoteEditor({ saved, placeholder, onSaved }: { saved: string; placeholder: string; onSaved: () => Promise<void> }) {
  const [draft, setDraft] = useState(saved);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const dirty = draft.trim() !== saved.trim();

  const save = async () => {
    setStatus('saving');
    try {
      await saveNote(draft);
      setStatus('saved');
      await onSaved();
    } catch {
      setStatus('error');
    }
  };

  return (
    <div className="note-editor">
      <textarea value={draft} maxLength={300} rows={2} placeholder={placeholder} aria-label="오늘의 한줄평"
        onChange={(e) => { setDraft(e.target.value); if (status !== 'saving') setStatus('idle'); }} />
      <div className="row end">
        <small className={`grow ${status === 'error' ? 'error' : 'muted'}`} role="status">
          {status === 'saving' ? '저장 중…'
            : status === 'saved' && !dirty ? '저장했어요 ✓'
            : status === 'error' ? '저장하지 못했어요. 다시 시도해 주세요.'
            : `${draft.length}/300`}
        </small>
        <button className="btn primary small" onClick={save} disabled={!dirty || status === 'saving'}>
          {saved && !draft.trim() ? '지우기' : '한줄평 저장'}
        </button>
      </div>
    </div>
  );
}
