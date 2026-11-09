import { useMemo, useState, type CSSProperties } from 'react';
import { personColor } from '../config';
import { Avatar } from '../components/Avatar';
import { MessageBubble } from '../components/MessageBubble';
import { formatShort, monthGrid, monthRange } from '../lib/date';
import { useLive } from '../lib/live';
import { loadRange, type Couple, type Profile } from '../lib/api';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

const NoteIcon = () => (
  <svg className="rec-mark" viewBox="0 0 12 12" width="10" height="10" aria-hidden>
    <path d="M2 2.5h8a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5.5L3 10.5V8.5H2a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z" fill="currentColor" />
  </svg>
);

export function Records({ couple, today }: { couple: Couple; today: string }) {
  const [ty, tm] = today.split('-').map(Number);
  const [ym, setYm] = useState({ y: ty, m: tm });
  const [selected, setSelected] = useState(today);
  const { from, to } = monthRange(ym.y, ym.m);
  const range = useLive(() => loadRange(from, to), [from, to]);
  const { me, partner } = couple;
  const people = [me, partner].filter(Boolean) as Profile[];
  const colorOf = (p: Profile) =>
    personColor(p.avatar_id, p.id === me.id ? partner?.avatar_id : me.avatar_id, p.id !== me.id);

  // date → who completed, and whether anything was written that day
  const byDate = useMemo(() => {
    const map = new Map<string, { written: boolean; done: Set<string> }>();
    const entry = (d: string) => map.get(d) ?? (map.set(d, { written: false, done: new Set() }), map.get(d)!);
    range.data?.messages.forEach((m) => { entry(m.date).written = true; });
    range.data?.notes.forEach((n) => { entry(n.date).written = true; });
    range.data?.checks.forEach((c) => { if (c.completed) entry(c.date).done.add(c.owner_id); });
    return map;
  }, [range.data]);

  const move = (delta: number) => {
    const d = new Date(Date.UTC(ym.y, ym.m - 1 + delta, 1));
    setYm({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 });
  };
  const isCurrentMonth = ym.y === ty && ym.m === tm;

  const dayMessage = range.data?.messages.find((m) => m.date === selected) ?? null;
  const dayChecks = range.data?.checks.filter((c) => c.date === selected) ?? [];
  const dayNotes = range.data?.notes.filter((n) => n.date === selected) ?? [];
  const selectedInMonth = selected >= from && selected <= to;

  return (
    <main className="screen with-nav">
      <h1 className="page-title">기록</h1>

      <section className="card calendar-card">
        <div className="month-head">
          <button className="icon-btn" onClick={() => move(-1)} aria-label="이전 달">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <b>{ym.y}년 {ym.m}월</b>
          <button className="icon-btn" onClick={() => move(1)} disabled={isCurrentMonth} aria-label="다음 달">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>

        <table className="calendar">
          <thead><tr>{WEEK.map((w) => <th key={w}>{w}</th>)}</tr></thead>
          <tbody>
            {monthGrid(ym.y, ym.m).map((week, i) => (
              <tr key={i}>
                {week.map((d, j) => {
                  if (!d) return <td key={j} />;
                  const future = d > today;
                  const info = byDate.get(d);
                  const both = !!partner && people.every((p) => info?.done.has(p.id));
                  return (
                    <td key={j}>
                      <button className={`day ${d === selected ? 'sel' : ''} ${d === today ? 'today' : ''} ${both ? 'both' : ''}`}
                        disabled={future} onClick={() => setSelected(d)} aria-pressed={d === selected}
                        aria-label={`${formatShort(d)}${future ? '' : ` · ${people.map((p) => `${p.nickname} ${info?.done.has(p.id) ? '완료' : '미완료'}`).join(', ')}`}`}>
                        <span className="num">{Number(d.slice(8))}</span>
                        {!future && (
                          <span className="dots">
                            {people.map((p) => (
                              <i key={p.id} className={`dot ${info?.done.has(p.id) ? 'on' : ''}`}
                                style={{ '--c': colorOf(p).line } as CSSProperties} />
                            ))}
                          </span>
                        )}
                        <span className="mark-slot">{info?.written && <NoteIcon />}</span>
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
            <span key={p.id}><i className="dot on" style={{ '--c': colorOf(p).line } as CSSProperties} />{p.nickname} 완료</span>
          ))}
          {partner && <span><i className="swatch" />둘 다 완료</span>}
          <span><NoteIcon />기록 있음</span>
        </div>
      </section>

      {selectedInMonth && (
        <section className="section">
          <div className="section-head"><h2>{formatShort(selected)}</h2></div>
          {!range.data ? <p className="muted small">불러오는 중…</p> : (
            <div className="card record-card">
              {dayMessage ? (
                <MessageBubble message={dayMessage} mine={dayMessage.author_id === me.id}
                  author={people.find((p) => p.id === dayMessage.author_id) ?? null} />
              ) : <p className="muted small">이 날은 오늘의 한마디가 없어요.</p>}
              {people.map((p) => {
                const goals = couple.goals.filter((g) => g.owner_id === p.id);
                const mine = dayChecks.filter((c) => c.owner_id === p.id);
                const shownGoals = goals.filter((g) => g.active || mine.some((c) => c.goal_id === g.id));
                const note = dayNotes.find((n) => n.owner_id === p.id);
                return (
                  <div key={p.id} className="record-row" style={{ '--c': colorOf(p).line, '--c-soft': colorOf(p).soft } as CSSProperties}>
                    <Avatar id={p.avatar_id} size={36} />
                    <div className="grow">
                      <div className="record-line">
                        <b>{p.nickname}</b>
                        {shownGoals.map((g) => {
                          const done = mine.some((c) => c.goal_id === g.id && c.completed);
                          return <span key={g.id} className={`chip ${done ? 'done' : ''}`}>{g.title} {done ? '완료' : '미완료'}</span>;
                        })}
                      </div>
                      {note ? <p className="note-text">{note.content}</p> : <p className="muted small">한줄평 없음</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
