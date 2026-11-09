import { MASCOT_SRC } from '../config';

/** Main character (tidied sticker version of the original drawing). */
export function Mascot({ size = 200, className = '' }: { size?: number; className?: string }) {
  return (
    <img className={`mascot ${className}`} src={MASCOT_SRC} alt="수오링고 캐릭터" style={{ width: size }} draggable={false} />
  );
}
