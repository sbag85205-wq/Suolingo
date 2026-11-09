import { useState, type FormEvent } from 'react';
import { AVATARS, COPY, type AvatarId } from '../config';
import { Avatar } from '../components/Avatar';
import { gate, gateMessage } from '../lib/api';

export function Setup({ onDone, onBack }: { onDone: (recoveryCode: string) => void; onBack: () => void }) {
  const [nickname, setNickname] = useState('');
  const [avatarId, setAvatarId] = useState<AvatarId>('green');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const valid = nickname.trim().length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(answer);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await gate({ action: 'join', nickname: nickname.trim(), avatarId, answer });
      onDone(res.recoveryCode);
    } catch (err) {
      setError(gateMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="screen">
      <button className="link back" onClick={onBack}>← 처음으로</button>
      <h2 className="title-sm">처음 한 번만 알려 줘!</h2>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>1. 별명</span>
          <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={12}
            placeholder="예) 수오" autoComplete="nickname" enterKeyHint="next" />
        </label>

        <fieldset className="field">
          <legend>2. 내 캐릭터</legend>
          <div className="avatar-grid">
            {AVATARS.map((a) => (
              <button type="button" key={a.id} className={`avatar-pick ${avatarId === a.id ? 'on' : ''}`}
                onClick={() => setAvatarId(a.id)} aria-pressed={avatarId === a.id} aria-label={a.label}>
                <Avatar id={a.id} size={68} />
                <small>{a.label}</small>
              </button>
            ))}
          </div>
        </fieldset>

        <label className="field">
          <span>3. {COPY.question}</span>
          <input type="date" value={answer} onChange={(e) => setAnswer(e.target.value)}
            min="1990-01-01" max="2099-12-31" placeholder="YYYY-MM-DD" />
        </label>

        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary big" disabled={!valid || busy}>{busy ? '확인 중…' : '우리 공간에 들어가기'}</button>
      </form>
    </main>
  );
}
