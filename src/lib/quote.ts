import type { DailyMessage, Profile } from './api';

/**
 * Who a 명언 is shown as: the person who saved it LAST (last_editor_id).
 * A 명언 never edited after it was written has last_editor_id = author_id, so it
 * shows the writer. author_id stays in the DB (first writer) but is not displayed.
 * Used by both Home (today) and Records (past days) so they never disagree.
 */
export function quoteSigner(message: DailyMessage, people: (Profile | null | undefined)[]): Profile | null {
  const id = message.last_editor_id ?? message.author_id;
  return people.find((p) => p?.id === id) ?? null;
}

/** When the 명언 was last saved (updated_at follows every save). */
export const quoteSavedAt = (message: DailyMessage) => message.updated_at ?? message.created_at;

/** Who last saved the 명언 해석 (tracked separately from the 명언 itself). */
export function interpretationEditor(message: DailyMessage, people: (Profile | null | undefined)[]): Profile | null {
  return people.find((p) => p && p.id === message.interpretation_editor_id) ?? null;
}
