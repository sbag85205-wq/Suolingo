import { useId, useState } from 'react';
import { saveInterpretation, type DailyMessage, type Profile } from '../lib/api';
import { formatTime } from '../lib/date';
import { interpretationEditor } from '../lib/quote';

const Chevron = () => (
  <svg viewBox="0 0 16 16" width={12} height={12} aria-hidden>
    <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * "명언 해석 보기 ▾" under a 명언: folded by default, opens to the shared 해석.
 * editable = today's 명언 on Home (either of us can write/edit); otherwise read-only.
 * The 해석 is saved on its own (save_interpretation) — the 명언 text/author never change.
 */
export function Interpretation({ message, people, editable, onSaved }: {
  message: DailyMessage; people: (Profile | null | undefined)[]; editable: boolean; onSaved?: () => Promise<void>;
}) {
  const bodyId = useId();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [base, setBase] = useState(0);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const text = message.interpretation;
  const editor = interpretationEditor(message, people);

  const startEdit = () => {
    setDraft('');                      // replace, never append (current text is only the hint)
    setBase(message.interpretation_version);
    setConflict(false);
    setError('');
    setEditing(true);
  };

  const save = async () => {
    if (!draft.trim()) return;
    setBusy(true);
    setError('');
    const expected = conflict ? message.interpretation_version : base;
    try {
      await saveInterpretation(draft, expected);
      setEditing(false);
      setConflict(false);
    } catch (e) {
      const m = e instanceof Error ? e.message : '';
      if (m === 'conflict') setConflict(true);
      else setError(m === 'no_message' ? '명언이 먼저 있어야 해석을 남길 수 있어요.' : '저장하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setBusy(false);
      await onSaved?.();
    }
  };

  return (
    <div className="interp">
      <button type="button" className="interp-toggle" aria-expanded={open} aria-controls={bodyId}
        onClick={() => { setOpen(!open); setEditing(false); }}>
        명언 해석 보기 <span className={`chev ${open ? 'up' : ''}`}><Chevron /></span>
      </button>

      {open && (
        <div className="interp-body" id={bodyId}>
          {editing ? (
            <div className="stack">
              {conflict && (
                <div className="conflict-note" role="alert">
                  <b>{editor?.nickname ?? '상대방'}</b>이(가) 방금 해석을 고쳤어요.
                  <p className="conflict-text">{text}</p>
                  <span className="muted small">내 해석으로 바꾸려면 다시 저장을 눌러 주세요.</span>
                </div>
              )}
              <textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={300} rows={3} autoFocus
                placeholder={text ?? '이 명언을 어떻게 이해했는지 적어 줘. 예) 스스로에게 변명하지 말자는 뜻'}
                aria-label="명언 해석" />
              {text && !draft && (
                <button type="button" className="text-btn quote-reuse" onClick={() => setDraft(text)}>지금 해석을 불러와서 고치기</button>
              )}
              <div className="row end">
                <small className="muted grow">{draft.length}/300</small>
                <button className="btn ghost small" onClick={() => setEditing(false)} disabled={busy}>취소</button>
                <button className="btn primary small" onClick={save} disabled={busy || !draft.trim()}>{busy ? '저장 중…' : '저장'}</button>
              </div>
              {error && <p className="error">{error}</p>}
            </div>
          ) : text ? (
            <>
              <p className="interp-text">{text}</p>
              <div className="interp-meta">
                <small className="muted grow">
                  {editor?.nickname ?? '알 수 없음'}
                  {message.interpretation_updated_at && <> · {formatTime(message.interpretation_updated_at)} {message.interpretation_version > 1 ? '수정' : '작성'}</>}
                </small>
                {editable && <button type="button" className="text-btn" onClick={startEdit}>수정</button>}
              </div>
            </>
          ) : (
            <div className="interp-meta">
              <span className="muted small grow">아직 남긴 해석이 없어요</span>
              {editable && <button type="button" className="text-btn interp-write" onClick={startEdit}>해석 쓰기</button>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
