import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { AvatarId } from '../config';

export type Profile = { id: string; slot: 1 | 2; nickname: string; avatar_id: AvatarId };
export type Goal = { id: string; owner_id: string; title: string; active: boolean; sort_order: number };
export type DailyMessage = {
  id: string; date: string; author_id: string; content: string; created_at: string; updated_at: string;
};
export type DailyCheck = { id: string; goal_id: string; owner_id: string; date: string; completed: boolean };
/** 루틴 한줄평 — one per person per day, separate from 오늘의 명언 (daily_messages) and from the check. */
export type DailyNote = { id: string; owner_id: string; date: string; content: string; updated_at: string };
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
    await supabase.from('goals').select('id, owner_id, title, active, sort_order').order('sort_order').order('created_at'),
  ) as Goal[];
  const me = profiles.find((p) => p.id === meId);
  if (!me) return null;
  return { me, partner: profiles.find((p) => p.id !== meId) ?? null, goals };
}

export async function loadRange(from: string, to: string) {
  const [msgs, checks, notes] = await Promise.all([
    supabase.from('daily_messages').select('*').gte('date', from).lte('date', to),
    supabase.from('daily_checks').select('id, goal_id, owner_id, date, completed').gte('date', from).lte('date', to),
    supabase.from('daily_notes').select('id, owner_id, date, content, updated_at').gte('date', from).lte('date', to),
  ]);
  return {
    messages: check(msgs) as DailyMessage[],
    checks: check(checks) as DailyCheck[],
    notes: check(notes) as DailyNote[],
  };
}
export type RangeData = Awaited<ReturnType<typeof loadRange>>;

export async function postMessage(content: string): Promise<DailyMessage> {
  const res = await supabase.rpc('post_message', { p_content: content });
  if (res.error) throw new Error(res.error.message.includes('taken') ? 'taken' : res.error.message);
  return res.data;
}

/** Save today's 한줄평 (empty text clears it). */
export async function saveNote(content: string) {
  check(await supabase.rpc('save_note', { p_content: content }));
}

export async function setCheck(goalId: string, completed: boolean) {
  check(await supabase.rpc('set_check', { p_goal_id: goalId, p_completed: completed }));
}

export async function updateProfile(id: string, patch: { nickname?: string; avatar_id?: AvatarId }) {
  check(await supabase.from('profiles').update(patch).eq('id', id));
}

export async function updateGoalTitle(id: string, title: string) {
  check(await supabase.from('goals').update({ title }).eq('id', id));
}

export async function deviceCount(): Promise<number> {
  return check(await supabase.rpc('my_device_count')) as number;
}

export async function forgetOtherDevices(): Promise<number> {
  return check(await supabase.rpc('forget_other_devices')) as number;
}
