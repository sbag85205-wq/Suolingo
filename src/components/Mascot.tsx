import { MASCOT_SRC } from '../config';

/** The original hand drawing, shown as-is (white paper blends into the page). */
export function Mascot({ size = 200, className = '' }: { size?: number; className?: string }) {
  return (
    <img className={`mascot ${className}`} src={MASCOT_SRC} alt="초록 캐릭터" style={{ width: size }} draggable={false} />
  );
}
