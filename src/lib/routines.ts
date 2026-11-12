// Which routines "count" on a given day, and how many were done.
// A routine counts from its start_date up to (not including) the KST day it was archived,
// so days before a routine existed — or after it was put away — are never shown as missed.
import { kstToday } from './date';
import type { DailyCheck, DailyNote, Goal, RoutineReaction } from './api';

export const kstDateOf = (iso: string) => kstToday(new Date(iso));

export function countsOn(goal: Goal, day: string) {
  if (day < goal.start_date) return false;
  if (goal.archived_at && day >= kstDateOf(goal.archived_at)) return false;
  return true;
}

export const goalsOf = (goals: Goal[], ownerId: string) => goals.filter((g) => g.owner_id === ownerId);

export const isDone = (checks: DailyCheck[] | undefined, goalId: string, day: string) =>
  !!checks?.some((c) => c.goal_id === goalId && c.date === day && c.completed);

/** Status of one person on one day across the routines that counted that day. */
export function dayStatus(goals: Goal[], checks: DailyCheck[] | undefined, ownerId: string, day: string) {
  const counted = goalsOf(goals, ownerId).filter((g) => countsOn(g, day));
  const done = counted.filter((g) => isDone(checks, g.id, day)).length;
  return { total: counted.length, done, all: counted.length > 0 && done === counted.length };
}

/** Name to show for a routine on a past day: the name it had then, if recorded. */
export function nameOn(goal: Goal, day: string, checks?: DailyCheck[], notes?: DailyNote[]) {
  return checks?.find((c) => c.goal_id === goal.id && c.date === day)?.goal_title
    ?? notes?.find((n) => n.goal_id === goal.id && n.date === day)?.goal_title
    ?? goal.title;
}

/**
 * Reactions are shown only while the routine is DONE and has a non-empty 한줄평
 * that day. The stored reaction is kept either way (un-checking or clearing the
 * 한줄평 just hides it; it reappears if both come back).
 */
export function reactionsVisible(checks: DailyCheck[] | undefined, notes: DailyNote[] | undefined, goalId: string, date: string) {
  return !!checks?.some((c) => c.goal_id === goalId && c.date === date && c.completed)
    && !!notes?.some((n) => n.goal_id === goalId && n.date === date && n.content.trim() !== '');
}

export const reactionsOn = (reactions: RoutineReaction[] | undefined, goalId: string, date: string) =>
  reactions?.filter((r) => r.goal_id === goalId && r.date === date) ?? [];
