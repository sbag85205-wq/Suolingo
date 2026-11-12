import { useMemo, useState, type CSSProperties } from 'react';
import { personColor } from '../config';
import { Avatar } from '../components/Avatar';
import { formatLong, formatShort, formatTime, monthGrid, monthRange, pad } from '../lib/date';
import { useLive } from '../lib/live';
import { loadRange, type Couple, type DailyMessage, type Profile } from '../lib/api';
import { quoteSavedAt, quoteSigner } from '../lib/quote';
import { Interpretation } from '../components/Interpretation';
import { Reactions } from '../components/Reactions';
import { countsOn, dayStatus, goalsOf, isDone, nameOn, reactionsVisible } from '../lib/routines';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

/** Small speech bubble = "오늘의 명언 was written that day" (kept apart from the completion dots). */
const QuoteIcon = () => (
  <svg className="quote-mark" viewBox="0 0 12 12" width="11" height="11" aria-hidden>
    <path d="M2 2h8a1 1 0 0 1 1 1v4.2a1 1 0 0 1-1 1H5.6L3 10.6V8.2H2a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z" fill="currentColor" />
  </svg>
);

export function Records({ couple, today }: { couple: Couple; today: string }) {
  const [ty, tm] = today.split('-').map(Number);
  const [ym, setYm] = useState({ y: ty, m: tm });
  const [selected, setSelected] = useState(today);
  const [filter, setFilter] = useState<string>('all'); // 'all' or a routine id
  const { from, to } = monthRange(ym.y, ym.m);
  const range = useLive(() => loadRange(from, to), [from, to]);
  const { me, partner } = couple;
  const people = [me, partner].filter(Boolean) as Profile[];
  const colorOf = (p: Profile) =>
    personColor(p.avatar_id, p.id === me.id ? partner?.avatar_id : me.avatar_id, p.id !== me.id);

  const quoteDays = useMemo(() => new Set(range.data?.messages.map((m) => m.date)), [range.data]);
  const filterGoal = couple.goals.find((g) => g.id === filter) ?? null;

  /** Dot for one person on one day: 'on' all done · 'part' some · 'off' none · null = nothing counted that day. */
  const dotFor = (p: Profile, d: string): 'on' | 'part' | 'off' | null => {
    const checks = range.data?.checks;
    if (filterGoal) {
      if (filterGoal.owner_id !== p.id) return null;
      if (isDone(checks, filterGoal.id, d)) return 'on';
      return countsOn(filterGoal, d) ? 'off' : null;
    }
    const st = dayStatus(couple.goals, checks, p.id, d);
    if (!st.total) return checks?.some((c) => c.owner_id === p.id && c.date === d && c.completed) ? 'on' : null;
    return st.all ? 'on' : st.done ? 'part' : 'off';
  };

  const goTo = (y: number, m: number) => {
    const d = new Date(Date.UTC(y, m - 1, 1));
    setYm({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 });
  };
  const isCurrentMonth = ym.y === ty && ym.m === tm;
  const thisMonth = `${ty}-${pad(tm)}`;

  const dayMessage = range.data?.messages.find((m) => m.date === selected) ?? null;
  const dayChecks = range.data?.checks.filter((c) => c.date === selected) ?? [];
  const dayNotes = range.data?.notes.filter((n) => n.date === selected) ?? [];
  const selectedInMonth = selected >= from && selected <= to;

  return (
    <main className="screen with-nav">
      <h1 className="page-title">기록</h1>

      <section className="card calendar-card">
        <div className="month-head">
          <button className="icon-btn" onClick={() => goTo(ym.y, ym.m - 1)} aria-label="이전 달">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {/* tap the title to jump to any month (native month picker) */}
          <label className="month-pick">
            <b>{ym.y}년 {ym.m}월</b>
            <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <input type="month" aria-label="달 선택" value={`${ym.y}-${pad(ym.m)}`} max={thisMonth} min="2000-01"
              onChange={(e) => {
                const [y, m] = e.target.value.split('-').map(Number);
                if (y && m && e.target.value <= thisMonth) goTo(y, m);
              }} />
          </label>
          <button className="icon-btn" onClick={() => goTo(ym.y, ym.m + 1)} disabled={isCurrentMonth} aria-label="다음 달">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>

        <label className="routine-filter">
          <span className="muted small">루틴</span>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="루틴 선택">
            <option value="all">전체 루틴</option>
            {people.map((p) => (
              <optgroup key={p.id} label={p.nickname}>
                {goalsOf(couple.goals, p.id).map((g) => (
                  <option key={g.id} value={g.id}>{g.title}{g.active ? '' : ' (보관)'}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <table className="calendar">
          <thead><tr>{WEEK.map((w) => <th key={w}>{w}</th>)}</tr></thead>
          <tbody>
            {monthGrid(ym.y, ym.m).map((week, i) => (
              <tr key={i}>
                {week.map((d, j) => {
                  if (!d) return <td key={j} />;
                  const future = d > today;
                  const dots = people.map((p) => ({ p, s: future ? null : dotFor(p, d) }));
                  const both = !filterGoal && !!partner && dots.every((x) => x.s === 'on');
                  return (
                    <td key={j}>
                      <button className={`day ${d === selected ? 'sel' : ''} ${d === today ? 'today' : ''} ${both ? 'both' : ''}`}
                        disabled={future} onClick={() => setSelected(d)} aria-pressed={d === selected}
                        aria-label={`${formatShort(d)}${quoteDays.has(d) ? ' · 명언 있음' : ''}${dots.filter((x) => x.s).map((x) => ` · ${x.p.nickname} ${x.s === 'on' ? '완료' : x.s === 'part' ? '일부 완료' : '미완료'}`).join('')}`}>
                        <span className="num">{Number(d.slice(8))}</span>
                        <span className="dots">
                          {dots.map(({ p, s }) => (
                            <i key={p.id} className={`dot ${s ?? 'none'}`} style={{ '--c': colorOf(p).line } as CSSProperties} />
                          ))}
                        </span>
                        {quoteDays.has(d) && <QuoteIcon />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="legend">
          {people.map((p) => (
            <span key={p.id}><i className="dot on" style={{ '--c': colorOf(p).line } as CSSProperties} />{p.nickname}</span>
          ))}
          {!filterGoal && <span><i className="dot part" style={{ '--c': 'var(--muted)' } as CSSProperties} />일부</span>}
          {!filterGoal && partner && <span><i className="swatch" />둘 다 완료</span>}
          <span><QuoteIcon />명언 있음</span>
        </div>
      </section>

      {!selectedInMonth ? (
        <p className="muted small center-text">날짜를 누르면 그날의 명언과 기록을 볼 수 있어.</p>
      ) : (
        <section className="section" aria-label="선택한 날의 기록">
          <div className="section-head"><h2>{formatLong(selected)}</h2></div>
          {!range.data ? <p className="muted small">불러오는 중…</p> : (
            <div className="card record-card">
              <div className="record-block">
                <p className="record-label">오늘의 명언</p>
                {dayMessage ? (
                  <PastQuote message={dayMessage} people={people} meId={me.id} />
                ) : (
                  <p className="muted small">이날은 남긴 명언이 없어.</p>
                )}
              </div>

              <div className="record-block">
                <p className="record-label">루틴 기록</p>
                {people.map((p) => {
                  const shown = goalsOf(couple.goals, p.id)
                    .filter((g) => !filterGoal || g.id === filterGoal.id)
                    .filter((g) => countsOn(g, selected) || dayChecks.some((c) => c.goal_id === g.id) || dayNotes.some((n) => n.goal_id === g.id));
                  const legacy = filterGoal ? [] : dayNotes.filter((n) => n.owner_id === p.id && !n.goal_id);
                  if (filterGoal && !shown.length) return null;
                  return (
                    <div key={p.id} className="record-row" style={{ '--c': colorOf(p).line, '--c-soft': colorOf(p).soft } as CSSProperties}>
                      <Avatar id={p.avatar_id} size={36} />
                      <div className="grow">
                        <b className="record-name">{p.nickname}</b>
                        {!shown.length && !legacy.length && <p className="muted small">이날은 루틴이 없었어요.</p>}
                        <ul className="record-routines">
                          {shown.map((g) => {
                            const done = isDone(range.data?.checks, g.id, selected);
                            const note = dayNotes.find((n) => n.goal_id === g.id);
                            return (
                              <li key={g.id}>
                                <div className="record-line">
                                  <span className="record-routine">{nameOn(g, selected, dayChecks, dayNotes)}{!g.active && <em> · 보관</em>}</span>
                                  <span className={`chip ${done ? 'done' : ''}`}>{done ? '완료' : '미완료'}</span>
                                </div>
                                {note && <p className="note-text">{note.content}</p>}
                                {reactionsVisible(range.data?.checks, range.data?.notes, g.id, selected) && (
                                  <Reactions goalId={g.id} date={selected} ownerId={p.id} meId={me.id} people={people}
                                    reactions={range.data?.reactions} canReact={false} />
                                )}
                              </li>
                            );
                          })}
                          {legacy.map((n) => (
                            <li key={n.id}><span className="record-routine">한줄평</span><p className="note-text">{n.content}</p></li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

/** Read-only 명언 for any past (or today's) date: author character + nickname + date written. */
/** A past day's 명언: read-only, shown as the person who saved it last (same rule as Home). */
function PastQuote({ message, people, meId }: { message: DailyMessage; people: Profile[]; meId: string }) {
  const signer = quoteSigner(message, people);
  return (
    <div className="past-quote">
      <div className="quote-head">
        <Avatar id={signer?.avatar_id} size={36} alt="" />
        <div className="grow">
          <b className="who-name">{signer?.nickname ?? '알 수 없음'}{signer?.id === meId && <em> · 나</em>}</b>
          <small className="muted">
            <time dateTime={message.date}>{formatShort(message.date)}</time> · {formatTime(quoteSavedAt(message))} {message.version > 1 ? '수정' : '작성'}
          </small>
        </div>
      </div>
      <blockquote className="past-quote-text">{message.content}</blockquote>
      <Interpretation message={message} people={people} editable={false} />
    </div>
  );
}
