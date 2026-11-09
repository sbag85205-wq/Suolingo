import { useMemo, useState } from 'react';
import { avatarOf } from '../config';
import { Avatar } from '../components/Avatar';
import { MessageBubble } from '../components/MessageBubble';
import { formatShort, monthGrid, monthRange } from '../lib/date';
import { useLive } from '../lib/live';
import { loadRange, type Couple, type Profile } from '../lib/api';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

export function Records({ couple, today }: { couple: Couple; today: string }) {
  const [ty, tm] = today.split('-').map(Number);
  const [ym, setYm] = useState({ y: ty, m: tm });
  const [selected, setSelected] = useState(today);
  const { from, to } = monthRange(ym.y, ym.m);
  const range = useLive(() => loadRange(from, to), [from, to]);
  const people = [couple.me, couple.partner].filter(Boolean) as Profile[];

  // date → { profileId → completed all of their checked goals that day }
  const byDate = useMemo(() => {
    const map = new Map<string, { msg: boolean; done: Set<string> }>();
    const entry = (d: string) => map.get(d) ?? (map.set(d, { msg: false, done: new Set() }), map.get(d)!);
    range.data?.messages.forEach((m) => { entry(m.date).msg = true; });
    range.data?.notes.forEach((n) => { entry(n.date).msg = true; });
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
      <h2 className="title-sm">📅 우리의 기록</h2>

      <section className="card">
        <div className="month-head">
          <button className="icon-btn" onClick={() => move(-1)} aria-label="이전 달">‹</button>
          <b>{ym.y}년 {ym.m}월</b>
          <button className="icon-btn" onClick={() => move(1)} disabled={isCurrentMonth} aria-label="다음 달">›</button>
        </div>
        <div className="legend">
          {people.map((p) => (
            <span key={p.id}><i className="dot on" style={{ background: avatarOf(p.avatar_id).line }} />{p.nickname}</span>
          ))}
          <span>💬 한마디·한줄평</span>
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
                  return (
                    <td key={j}>
                      <button className={`day ${d === selected ? 'sel' : ''} ${d === today ? 'today' : ''}`}
                        disabled={future} onClick={() => setSelected(d)}>
                        <span className="num">{Number(d.slice(8))}</span>
                        {!future && (
                          <span className="dots">
                            {people.map((p) => (
                              <i key={p.id} className={`dot ${info?.done.has(p.id) ? 'on' : ''}`}
                                style={{ borderColor: avatarOf(p.avatar_id).line, background: info?.done.has(p.id) ? avatarOf(p.avatar_id).line : undefined }} />
                            ))}
                          </span>
                        )}
                        {info?.msg && <span className="msg-mark">💬</span>}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {selectedInMonth && (
        <section className="card">
          <h3 className="section-title">{formatShort(selected)}</h3>
          {!range.data ? <p className="muted">불러오는 중…</p> : (
            <div className="stack">
              {dayMessage ? (
                <MessageBubble message={dayMessage} mine={dayMessage.author_id === couple.me.id}
                  author={people.find((p) => p.id === dayMessage.author_id) ?? null} />
              ) : <p className="muted">이 날은 한마디가 없어요.</p>}
              {people.map((p) => {
                const goals = couple.goals.filter((g) => g.owner_id === p.id);
                const mine = dayChecks.filter((c) => c.owner_id === p.id);
                const shownGoals = goals.filter((g) => g.active || mine.some((c) => c.goal_id === g.id));
                return (
                  <div key={p.id} className="record-row">
                    <Avatar id={p.avatar_id} size={40} />
                    <div className="grow">
                      <b>{p.nickname}</b>
                      {shownGoals.map((g) => {
                        const done = mine.some((c) => c.goal_id === g.id && c.completed);
                        return <p key={g.id} className={`check-status small ${done ? 'done' : ''}`}>
                          <span className="box" aria-hidden>{done ? '✓' : ''}</span>{g.title} {done ? '완료' : '미완료'}
                        </p>;
                      })}
                      {dayNotes.filter((n) => n.owner_id === p.id).map((n) => (
                        <p key={n.id} className="note-text small">“{n.content}”</p>
                      ))}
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
