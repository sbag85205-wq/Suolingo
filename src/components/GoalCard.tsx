import { useState } from 'react';
import { Avatar } from './Avatar';
import type { DailyCheck, Goal, Profile } from '../lib/api';

export function GoalCard({ person, isMe, goals, checks, onToggle }: {
  person: Profile; isMe: boolean; goals: Goal[]; checks: DailyCheck[];
  onToggle: (goalId: string, value: boolean) => Promise<void>;
}) {
  return (
    <div className={`goal-card ${isMe ? 'me' : ''}`}>
      <div className="goal-who">
        <Avatar id={person.avatar_id} size={56} alt={person.nickname} />
        <b>{person.nickname}</b>
        {isMe && <span className="badge">나</span>}
      </div>
      {goals.length === 0 && <p className="muted">목표가 아직 없어요.</p>}
      {goals.map((g) => (
        <GoalRow key={g.id} goal={g} done={checks.some((c) => c.goal_id === g.id && c.completed)} editable={isMe} onToggle={onToggle} />
      ))}
    </div>
  );
}

function GoalRow({ goal, done, editable, onToggle }: {
  goal: Goal; done: boolean; editable: boolean; onToggle: (goalId: string, value: boolean) => Promise<void>;
}) {
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const [error, setError] = useState(false);
  const shown = optimistic ?? done;

  const toggle = async () => {
    const next = !shown;
    setOptimistic(next);
    setError(false);
    try {
      await onToggle(goal.id, next);
    } catch {
      setError(true);
    } finally {
      setOptimistic(null);
    }
  };

  return (
    <div className="goal-row">
      <p className="goal-title">오늘의 목표: <b>{goal.title}</b></p>
      {editable ? (
        <button className={`check-btn ${shown ? 'done' : ''}`} onClick={toggle} aria-pressed={shown}>
          <span className="box" aria-hidden>{shown ? '✓' : ''}</span>
          {shown ? '완료했어요!' : '완료하기'}
        </button>
      ) : (
        <p className={`check-status ${shown ? 'done' : ''}`}>
          <span className="box" aria-hidden>{shown ? '✓' : ''}</span>
          {shown ? '완료했어요!' : '아직이에요'}
        </p>
      )}
      {error && <p className="error">저장하지 못했어요. 다시 눌러 줘.</p>}
    </div>
  );
}
