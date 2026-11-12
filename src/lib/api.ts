import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { AvatarId } from '../config';

export type Profile = { id: string; slot: 1 | 2; nickname: string; avatar_id: AvatarId };
/** A routine. start_date/archived_at decide which days it counts on (see lib/routines.ts). */
export type Goal = {
  id: string; owner_id: string; title: string; active: boolean; sort_order: number;
  start_date: string; archived_at: string | null;
};
/** 오늘의 명언 — one per couple per day; either of us can edit today's. */
export type DailyMessage = {
  id: string; date: string; author_id: string; last_editor_id: string | null; version: number;
  content: string; created_at: string; updated_at: string;
  /** 명언 해석 — shared, saved separately (own editor/time/version; never changes the 명언 fields). */
  interpretation: string | null; interpretation_editor_id: string | null;
  interpretation_updated_at: string | null; interpretation_version: number;
};
/** 오늘의 포춘쿠키 — one row per person per day holding the SELECTED phrase (message_text/category). */
export type FortuneCategory = 'cheer' | 'quote' | 'advice';
export type DailyFortune = {
  id: string; profile_id: string; fortune_date: string; selected_draw_id: string | null;
  message_text: string; category: FortuneCategory; created_at: string;
};
/** One of up to 3 cookies a person opened that day. */
export type FortuneDraw = {
  id: string; daily_fortune_id: string; profile_id: string; fortune_date: string; draw_number: 1 | 2 | 3;
  message_text: string; category: FortuneCategory; created_at: string;
};
export const MAX_DRAWS = 3;
/** goal_title = the routine's name when the record was written. */
export type DailyCheck = { id: string; goal_id: string; owner_id: string; date: string; completed: boolean; goal_title: string | null };
/** 루틴 한줄평 — one per routine per day (goal_id null = legacy one-per-person note), separate from
 *  오늘의 명언 (daily_messages) and from the check. */
export type DailyNote = {
  id: string; owner_id: string; goal_id: string | null; goal_title: string | null; date: string; content: string; updated_at: string;
};
/** Emoji reaction to the partner's 한줄평 for one routine on one day (one per reactor). */
export const REACTIONS = [
  { emoji: '❤️', label: '사랑해' },
  { emoji: '👏', label: '잘했어' },
  { emoji: '🔥', label: '대단해' },
  { emoji: '🥹', label: '감동이야' },
  { emoji: '💚', label: '응원해' },
] as const;
export type ReactionEmoji = (typeof REACTIONS)[number]['emoji'];
export type RoutineReaction = {
  id: string; goal_id: string; note_owner_id: string; date: string; reactor_id: string; emoji: ReactionEmoji; updated_at: string;
};
export type Couple = { me: Profile; partner: Profile | null; goals: Goal[] };

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

// ------------------------------------------------------------- session / gate

/** Uses the stored session, or creates an anonymous one (only when needed). */
export async function ensureSession() {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;
  const res = await supabase.auth.signInAnonymously();
  if (res.error) throw new Error('anon_disabled');
  return res.data.session!;
}

export async function myProfileId(): Promise<string | null> {
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return null;
  return check(await supabase.rpc('my_profile_id')) as string | null;
}

type GateBody =
  | { action: 'join'; nickname: string; avatarId: AvatarId; answer: string }
  | { action: 'recover'; code: string }
  | { action: 'rotate' };

/** Calls the `gate` Edge Function. Throws Error(code) e.g. 'wrong_answer'. */
export async function gate(body: GateBody): Promise<{ recoveryCode: string }> {
  await ensureSession();
  const { data, error } = await supabase.functions.invoke('gate', { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => ({}));
      throw new Error(payload.error ?? 'server_error');
    }
    throw new Error('network');
  }
  return data;
}

export const GATE_ERRORS: Record<string, string> = {
  wrong_answer: '앗, 날짜가 달라요. 다시 생각해 볼까?',
  locked: '시도가 너무 많아서 잠시 잠겼어요. 한 시간 뒤에 다시 해 줘.',
  couple_full: '이미 두 사람이 모두 등록했어요. 원래 쓰던 사람이라면 복구 코드로 들어와 줘.',
  already_member: '이 브라우저는 이미 다른 프로필과 연결돼 있어요.',
  invalid_code: '복구 코드가 맞지 않아요. 다시 확인해 줘.',
  bad_nickname: '별명은 1~12자로 지어 줘.',
  bad_answer_format: '날짜를 YYYY-MM-DD 형식으로 입력해 줘.',
  not_configured: '서버에 기념일이 아직 설정되지 않았어요 (COUPLE_ANNIVERSARY).',
  anon_disabled: 'Supabase에서 익명 로그인(Anonymous sign-ins)이 꺼져 있어요.',
  no_session: '세션이 만료됐어요. 새로고침 후 다시 시도해 줘.',
  network: '네트워크 연결을 확인해 줘.',
};
export const gateMessage = (e: unknown) =>
  GATE_ERRORS[e instanceof Error ? e.message : ''] ?? '잠시 문제가 생겼어요. 다시 시도해 줘.';

// --------------------------------------------------------------------- data

export async function loadCouple(): Promise<Couple | null> {
  const meId = await myProfileId();
  if (!meId) return null;
  const profiles = check(await supabase.from('profiles').select('id, slot, nickname, avatar_id').order('slot')) as Profile[];
  const goals = check(
    await supabase.from('goals').select('id, owner_id, title, active, sort_order, start_date, archived_at').order('sort_order').order('created_at'),
  ) as Goal[];
  const me = profiles.find((p) => p.id === meId);
  if (!me) return null;
  return { me, partner: profiles.find((p) => p.id !== meId) ?? null, goals };
}

export async function loadRange(from: string, to: string) {
  const [msgs, checks, notes, fortunes, draws, reactions] = await Promise.all([
    supabase.from('daily_messages').select('*').gte('date', from).lte('date', to),
    supabase.from('daily_checks').select('id, goal_id, owner_id, date, completed, goal_title').gte('date', from).lte('date', to),
    supabase.from('daily_notes').select('id, owner_id, goal_id, goal_title, date, content, updated_at').gte('date', from).lte('date', to),
    supabase.from('daily_fortunes').select('id, profile_id, fortune_date, selected_draw_id, message_text, category, created_at').gte('fortune_date', from).lte('fortune_date', to),
    supabase.from('fortune_draws').select('id, daily_fortune_id, profile_id, fortune_date, draw_number, message_text, category, created_at').gte('fortune_date', from).lte('fortune_date', to).order('draw_number'),
    supabase.from('routine_reactions').select('id, goal_id, note_owner_id, date, reactor_id, emoji, updated_at').gte('date', from).lte('date', to),
  ]);
  return {
    messages: check(msgs) as DailyMessage[],
    checks: check(checks) as DailyCheck[],
    notes: check(notes) as DailyNote[],
    fortunes: check(fortunes) as DailyFortune[],
    draws: check(draws) as FortuneDraw[],
    reactions: check(reactions) as RoutineReaction[],
  };
}
export type RangeData = Awaited<ReturnType<typeof loadRange>>;

/** Write/edit today's 명언. expectedVersion = version the edit started from (0 = none yet).
 *  Throws Error('conflict') if the other person saved in between (nothing is overwritten). */
export async function postMessage(content: string, expectedVersion: number): Promise<DailyMessage> {
  const res = await supabase.rpc('post_message', { p_content: content, p_expected_version: expectedVersion });
  if (res.error) throw new Error(res.error.message.includes('conflict') ? 'conflict' : res.error.message);
  return res.data;
}

/** Write/edit today's 명언 해석. expectedVersion = interpretation_version the edit started from.
 *  Throws Error('conflict') if the other person saved in between, Error('no_message') if there's no 명언 yet. */
export async function saveInterpretation(text: string, expectedVersion: number): Promise<DailyMessage> {
  const res = await supabase.rpc('save_interpretation', { p_text: text, p_expected_version: expectedVersion });
  if (res.error) {
    const m = res.error.message;
    throw new Error(m.includes('conflict') ? 'conflict' : m.includes('no_message') ? 'no_message' : m);
  }
  return res.data;
}

/** React to the partner's 한줄평 today (emoji = set/replace, null = remove mine). */
export async function setReaction(goalId: string, date: string, emoji: ReactionEmoji | null) {
  check(await supabase.rpc('set_reaction', { p_goal_id: goalId, p_date: date, p_emoji: emoji }));
}

/** Open one more cookie today (server picks; max 3 a day, the 1st is auto-selected).
 *  Throws Error('no_draws_left') after 3. */
export async function drawFortuneMore(): Promise<FortuneDraw> {
  const res = await supabase.rpc('draw_fortune_more');
  if (res.error) throw new Error(res.error.message.includes('no_draws_left') ? 'no_draws_left' : res.error.message);
  return res.data as FortuneDraw;
}

/** Make one of today's own draws the day's cookie (costs no draw). */
export async function selectFortune(drawId: string): Promise<DailyFortune> {
  return check(await supabase.rpc('select_fortune', { p_draw_id: drawId })) as DailyFortune;
}

/** Save today's 한줄평 for one routine (empty text clears it). */
export async function saveGoalNote(goalId: string, content: string) {
  check(await supabase.rpc('save_goal_note', { p_goal_id: goalId, p_content: content }));
}

const routineError = (message: string) =>
  message.includes('goals_owner_active_title_key') ? '이미 같은 이름의 루틴이 있어요.'
  : message.includes('too_many_routines') ? '루틴은 20개까지 만들 수 있어요.'
  : message.includes('check constraint') ? '루틴 이름은 1~30자로 적어 주세요.'
  : '저장하지 못했어요. 다시 시도해 주세요.';

async function routineCall<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>) {
  const res = await p;
  if (res.error) throw new Error(routineError(res.error.message));
  return res.data;
}

export const addGoal = (title: string) => routineCall(supabase.rpc('add_goal', { p_title: title }));
export const renameGoal = (id: string, title: string) => routineCall(supabase.from('goals').update({ title }).eq('id', id));
/** Archive (active=false) or restore. Records are never deleted. */
export const setGoalActive = (id: string, active: boolean) => routineCall(supabase.from('goals').update({ active }).eq('id', id));

export async function setCheck(goalId: string, completed: boolean) {
  check(await supabase.rpc('set_check', { p_goal_id: goalId, p_completed: completed }));
}

export async function updateProfile(id: string, patch: { nickname?: string; avatar_id?: AvatarId }) {
  check(await supabase.from('profiles').update(patch).eq('id', id));
}

export async function deviceCount(): Promise<number> {
  return check(await supabase.rpc('my_device_count')) as number;
}

export async function forgetOtherDevices(): Promise<number> {
  return check(await supabase.rpc('forget_other_devices')) as number;
}
