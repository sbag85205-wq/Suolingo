import { useState, type CSSProperties } from 'react';
import { notePlaceholder, type AVATARS } from '../config';
import { Avatar } from './Avatar';
import { formatShort, weekdayKo } from '../lib/date';
import { addGoal, renameGoal, saveGoalNote, setCheck, setGoalActive, type Goal, type Profile, type RangeData } from '../lib/api';
import { countsOn, dayStatus, isDone, nameOn, reactionsOn, reactionsVisible } from '../lib/routines';
import { notifyChange } from '../lib/live';
import { Reactions } from './Reactions';

/** Routine list lives in the couple data, so changes to routines refresh everything. */
const refreshAll = async (reload: () => Promise<void>) => { notifyChange(); await reload(); };

type Color = (typeof AVATARS)[number];

const Icon = ({ d, size = 16 }: { d: string; size?: number }) => (
  <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden>
    <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const PENCIL = 'M10.5 2.5l3 3L6 13H3v-3z M9 4l3 3';
const BOX = 'M2.5 4.5h11v2h-11z M3.5 6.5v7h9v-7 M6.5 9h3';
const CHEVRON = 'M4 6l4 4 4-4';
const CHECK = 'M3.5 8.5l3 3 6-7';

/** One person's routines for today: check each, expand one to see its week + 한줄평. */
export function RoutineCard({ person, isMe, meId, people, color, goals, week, today, data, reload }: {
  person: Profile; isMe: boolean; meId: string; people: (Profile | null | undefined)[]; color: Color; goals: Goal[];
  week: string[]; today: string; data: RangeData | undefined; reload: () => Promise<void>;
}) {
  const active = goals.filter((g) => g.active);
  const archived = goals.filter((g) => !g.active);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [msg, setMsg] = useState('');
  const status = dayStatus(goals, data?.checks, person.id, today);

  const restore = async (g: Goal) => {
    setMsg('');
    try { await setGoalActive(g.id, true); await refreshAll(reload); } catch (e) { setMsg((e as Error).message); }
  };

  return (
    <article className="card routine-card" style={{ '--c': color.line, '--c-soft': color.soft } as CSSProperties}>
      <header className="week-head">
        <Avatar id={person.avatar_id} size={40} alt="" />
        <div className="grow">
          <b className="who-name">{person.nickname}{isMe && <em> · 나</em>}</b>
          <span className="muted small">
            {status.total ? `오늘 ${status.done}/${status.total} 완료` : '오늘 진행 중인 루틴이 없어요'}
          </span>
        </div>
      </header>

      {active.length === 0 && !adding && (
        <p className="muted small">{isMe ? '아래 버튼으로 첫 루틴을 추가해 봐요.' : '아직 루틴이 없어요.'}</p>
      )}

      <ul className="routine-list">
        {active.map((g) => (
          <RoutineItem key={g.id} goal={g} isMe={isMe} ownerId={person.id} meId={meId} people={people} open={openId === g.id}
            onToggleOpen={() => setOpenId(openId === g.id ? null : g.id)}
            week={week} today={today} data={data} reload={reload} />
        ))}
      </ul>

      {isMe && (adding ? (
        <TitleForm submitLabel="추가" placeholder="예) 영양제 먹기"
          onCancel={() => setAdding(false)}
          onSubmit={async (title) => { const g = await addGoal(title); await refreshAll(reload); setAdding(false); setOpenId(g.id); }} />
      ) : (
        <button className="add-routine" onClick={() => setAdding(true)}>
          <Icon d="M8 3v10M3 8h10" size={14} /> 루틴 추가
        </button>
      ))}

      {isMe && archived.length > 0 && (
        <div className="archived">
          <button className="text-btn archived-toggle" onClick={() => setShowArchived(!showArchived)} aria-expanded={showArchived}>
            보관한 루틴 {archived.length}개 <span className={`chev ${showArchived ? 'up' : ''}`}><Icon d={CHEVRON} size={12} /></span>
          </button>
          {showArchived && (
            <ul className="archived-list">
              {archived.map((g) => (
                <li key={g.id}>
                  <span className="grow">{g.title}</span>
                  <button className="btn ghost small" onClick={() => restore(g)}>다시 사용</button>
                </li>
              ))}
            </ul>
          )}
          {msg && <p className="error">{msg}</p>}
        </div>
      )}
    </article>
  );
}

function RoutineItem({ goal, isMe, ownerId, meId, people, open, onToggleOpen, week, today, data, reload }: {
  goal: Goal; isMe: boolean; ownerId: string; meId: string; people: (Profile | null | undefined)[]; open: boolean; onToggleOpen: () => void;
  week: string[]; today: string; data: RangeData | undefined; reload: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState(today);
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const doneToday = optimistic ?? isDone(data?.checks, goal.id, today);
  const selected = week.includes(picked) && picked <= today ? picked : today;
  const noteOn = (d: string) => data?.notes.find((n) => n.goal_id === goal.id && n.date === d);
  const showReactions = (d: string) => reactionsVisible(data?.checks, data?.notes, goal.id, d);
  const todayReaction = showReactions(today) ? reactionsOn(data?.reactions, goal.id, today)[0] : undefined;

  const toggle = async () => {
    const next = !doneToday;
    setOptimistic(next);
    setError('');
    try { await setCheck(goal.id, next); await reload(); } catch { setError('저장하지 못했어요. 다시 눌러 주세요.'); } finally { setOptimistic(null); }
  };
  const archive = async () => {
    if (!confirm(`'${goal.title}' 루틴을 보관할까요?\n오늘 체크리스트에서 빠지고, 지난 기록과 한줄평은 그대로 남아요.`)) return;
    try { await setGoalActive(goal.id, false); await refreshAll(reload); } catch (e) { setError((e as Error).message); }
  };

  if (editing) {
    return (
      <li className="routine-item">
        <TitleForm initial={goal.title} submitLabel="저장" onCancel={() => setEditing(false)}
          onSubmit={async (title) => { await renameGoal(goal.id, title); await refreshAll(reload); setEditing(false); }} />
      </li>
    );
  }

  return (
    <li className={`routine-item ${open ? 'open' : ''}`}>
      <div className="routine-row">
        {isMe ? (
          <button className={`tick ${doneToday ? 'done' : ''}`} onClick={toggle} aria-pressed={doneToday}
            aria-label={`${goal.title} ${doneToday ? '완료 취소' : '완료하기'}`}>
            <Icon d={CHECK} size={14} />
          </button>
        ) : (
          <span className={`tick static ${doneToday ? 'done' : ''}`} aria-label={doneToday ? '완료' : '아직'}><Icon d={CHECK} size={14} /></span>
        )}
        <button className="routine-name" onClick={onToggleOpen} aria-expanded={open}>
          <span className={doneToday ? 'is-done' : ''}>{goal.title}</span>
          {noteOn(today) && <i className="note-dot" aria-label="오늘 한줄평 있음" />}
          {todayReaction && <span className="react-mini" aria-label={`오늘 받은 반응 ${todayReaction.emoji}`}>{todayReaction.emoji}</span>}
          <span className={`chev ${open ? 'up' : ''}`}><Icon d={CHEVRON} size={12} /></span>
        </button>
        {isMe && (
          <span className="routine-tools">
            <button className="icon-mini" onClick={() => setEditing(true)} aria-label={`${goal.title} 이름 수정`}><Icon d={PENCIL} size={15} /></button>
            <button className="icon-mini" onClick={archive} aria-label={`${goal.title} 보관`}><Icon d={BOX} size={15} /></button>
          </span>
        )}
      </div>
      {error && <p className="error">{error}</p>}

      {open && (
        <div className="routine-detail">
          <ol className="days" aria-label={`${goal.title} 이번 주`}>
            {week.map((d, i) => {
              const future = d > today;
              const counts = countsOn(goal, d);
              const done = isDone(data?.checks, goal.id, d);
              return (
                <li key={d}>
                  <span className={`wd ${d === today ? 'is-today' : ''}`}>{d === today ? '오늘' : weekdayKo(i)}</span>
                  <button
                    className={`day-dot ${done ? 'done' : ''} ${d === today ? 'today' : ''} ${d === selected ? 'sel' : ''} ${!counts && !done ? 'na' : ''}`}
                    disabled={future} onClick={() => setPicked(d)} aria-pressed={d === selected}
                    aria-label={`${formatShort(d)} ${future ? '' : done ? '완료' : counts ? '미완료' : '루틴 시작 전'}`}>
                    {Number(d.slice(8))}
                  </button>
                  <i className={`note-mark ${noteOn(d) ? 'on' : ''}`} aria-hidden />
                </li>
              );
            })}
          </ol>
          <div className="note-area">
            <div className="note-head">
              <span>{formatShort(selected)} · {nameOn(goal, selected, data?.checks, data?.notes)}</span>
              <span className={`chip ${isDone(data?.checks, goal.id, selected) ? 'done' : ''}`}>
                {isDone(data?.checks, goal.id, selected) ? '완료' : !countsOn(goal, selected) ? '시작 전' : selected === today ? '진행 중' : '미완료'}
              </span>
            </div>
            {isMe && selected === today ? (
              data ? <NoteEditor key={today} goalId={goal.id} saved={noteOn(today)?.content ?? ''} placeholder={notePlaceholder(goal.title)} onSaved={reload} />
                : <p className="muted small">불러오는 중…</p>
            ) : noteOn(selected) ? (
              <p className="note-text">{noteOn(selected)!.content}</p>
            ) : (
              <p className="muted small">이 날은 한줄평이 없어요.</p>
            )}
            {showReactions(selected) && (
              <Reactions goalId={goal.id} date={selected} ownerId={ownerId} meId={meId} people={people}
                reactions={data?.reactions} canReact={selected === today} onChanged={reload} />
            )}
          </div>
        </div>
      )}
    </li>
  );
}

function TitleForm({ initial = '', placeholder, submitLabel, onSubmit, onCancel }: {
  initial?: string; placeholder?: string; submitLabel: string;
  onSubmit: (title: string) => Promise<void>; onCancel: () => void;
}) {
  const [title, setTitle] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    setError('');
    try { await onSubmit(title.trim()); } catch (err) { setError((err as Error).message); setBusy(false); }
  };
  return (
    <form className="title-form" onSubmit={submit}>
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={30} placeholder={placeholder}
        aria-label="루틴 이름" autoFocus enterKeyHint="done" />
      <div className="row end">
        {error && <small className="error grow">{error}</small>}
        <button type="button" className="btn ghost small" onClick={onCancel} disabled={busy}>취소</button>
        <button className="btn primary small" disabled={busy || !title.trim() || title.trim() === initial}>{busy ? '저장 중…' : submitLabel}</button>
      </div>
    </form>
  );
}

function NoteEditor({ goalId, saved, placeholder, onSaved }: { goalId: string; saved: string; placeholder: string; onSaved: () => Promise<void> }) {
  const [draft, setDraft] = useState(saved);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const dirty = draft.trim() !== saved.trim();

  const save = async () => {
    setStatus('saving');
    try { await saveGoalNote(goalId, draft); setStatus('saved'); await onSaved(); } catch { setStatus('error'); }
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
