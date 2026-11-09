import { useState } from 'react';

/** Shows a freshly issued recovery code once, with a copy button. */
export function RecoveryCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* older browsers: the code is selectable text anyway */
    }
  };
  return (
    <div className="code-box">
      <code>{code}</code>
      <button className="btn small ghost" onClick={copy}>{copied ? '복사됐어요!' : '복사하기'}</button>
    </div>
  );
}
