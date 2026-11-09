import { useState, type FormEvent } from 'react';
import { gate, gateMessage } from '../lib/api';

export function Recover({ onDone, onBack }: { onDone: (newCode: string) => void; onBack: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await gate({ action: 'recover', code });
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
      <h2 className="title-sm">복구 코드로 돌아가기</h2>
      <p className="muted">
        브라우저 데이터가 지워졌거나 새 휴대폰이라면, 처음 가입할 때 받은 복구 코드를 입력해 줘.
        기념일만으로는 이미 만든 프로필에 들어갈 수 없어요.
      </p>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>복구 코드</span>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="XXXX-XXXX-XXXX-XXXX"
            autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={24} className="mono" />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary big" disabled={busy || code.replace(/[^A-Za-z0-9]/g, '').length !== 16}>
          {busy ? '확인 중…' : '돌아가기'}
        </button>
      </form>
    </main>
  );
}
