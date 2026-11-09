import { avatarOf, avatarSrc } from '../config';

export function Avatar({ id, size = 48, alt = '' }: { id: string | undefined; size?: number; alt?: string }) {
  const a = avatarOf(id);
  return (
    <span className="avatar" style={{ width: size, height: size, background: a.soft, borderColor: a.line }}>
      <img src={avatarSrc(id)} alt={alt} width={size} height={size} draggable={false} />
    </span>
  );
}
