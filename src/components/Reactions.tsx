import { useState } from 'react';
import { REACTIONS, setReaction, type Profile, type ReactionEmoji, type RoutineReaction } from '../lib/api';
import { reactionsOn } from '../lib/routines';

const labelOf = (e: string) => REACTIONS.find((r) => r.emoji === e)?.label ?? '';

/**
 * Under one 한줄평.
 *  - partner's 한줄평, today, canReact → the 5 small buttons (tap = choose, tap again = cancel)
 *  - otherwise → read-only chip of the reaction that was left (nothing if none)
 */
export function Reactions({ goalId, date, ownerId, meId, people, reactions, canReact, onChanged }: {
  goalId: string; date: string; ownerId: string; meId: string; people: (Profile | null | undefined)[];
  reactions: RoutineReaction[] | undefined; canReact: boolean; onChanged?: () => Promise<void>;
}) {
  const here = reactionsOn(reactions, goalId, date);
  const mine = here.find((r) => r.reactor_id === meId)?.emoji ?? null;
  const [optimistic, setOptimistic] = useState<{ v: ReactionEmoji | null } | null>(null);
  const [popped, setPopped] = useState<string | null>(null);
  const [error, setError] = useState('');
  const isOwn = ownerId === meId;
  const chosen = optimistic ? optimistic.v : mine;

  if (!isOwn && canReact) {
    const pick = async (e: ReactionEmoji) => {
      const next = chosen === e ? null : e;
      setOptimistic({ v: next });
      setPopped(next);
      setError('');
      try { await setReaction(goalId, date, next); await onChanged?.(); }
      catch { setError('반응을 저장하지 못했어요.'); }
      finally { setOptimistic(null); }
    };
    return (
      <div className="reactions">
        <div className="react-row" role="group" aria-label="한줄평에 반응 남기기">
          {REACTIONS.map((r) => (
            <button key={r.emoji} type="button" className={`react-btn ${chosen === r.emoji ? 'on' : ''} ${popped === r.emoji ? 'pop' : ''}`}
              aria-pressed={chosen === r.emoji} aria-label={`${r.emoji} ${r.label}${chosen === r.emoji ? ' (선택됨, 다시 누르면 취소)' : ''}`}
              title={r.label} onClick={() => pick(r.emoji)} onAnimationEnd={() => setPopped(null)}>
              <span aria-hidden>{r.emoji}</span>
            </button>
          ))}
        </div>
        {error && <small className="error">{error}</small>}
      </div>
    );
  }

  // read-only: on my own 한줄평 show what my partner left; on theirs (past days) show mine
  const shown = here.filter((r) => (isOwn ? r.reactor_id !== meId : r.reactor_id === meId));
  if (!shown.length) return null;
  return (
    <div className="reactions">
      {shown.map((r) => {
        const who = people.find((p) => p && p.id === r.reactor_id);
        return (
          <span key={r.id} className="react-chip" aria-label={`${isOwn ? `${who?.nickname ?? '상대방'}의 반응` : '내 반응'}: ${r.emoji} ${labelOf(r.emoji)}`}>
            <span aria-hidden>{r.emoji}</span>
            <small>{isOwn ? `${who?.nickname ?? '상대방'} · ${labelOf(r.emoji)}` : `내 반응 · ${labelOf(r.emoji)}`}</small>
          </span>
        );
      })}
    </div>
  );
}
