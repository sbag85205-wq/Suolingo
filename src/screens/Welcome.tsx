import { APP_NAME, COPY } from '../config';
import { Mascot } from '../components/Mascot';

export function Welcome({ onStart, onRecover, notice }: { onStart: () => void; onRecover: () => void; notice?: string }) {
  return (
    <main className="screen center welcome">
      <Mascot size={260} className="bob" />
      <h1 className="title">{APP_NAME}</h1>
      <p className="tagline">{COPY.tagline}</p>
      <p className="muted">{COPY.welcome}</p>
      {notice && <p className="notice">{notice}</p>}
      <button className="btn primary big" onClick={onStart}>시작하기</button>
      <button className="link" onClick={onRecover}>원래 쓰던 사람이에요 (복구 코드)</button>
    </main>
  );
}
