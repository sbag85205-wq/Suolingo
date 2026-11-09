// Everything you might want to rename or tweak lives here.
export const APP_NAME: string = import.meta.env.VITE_APP_NAME || '수오링고';
/** Hand-lettered logo on the home screen (the sketch writes it in English). */
export const LOGO_TEXT: string = import.meta.env.VITE_APP_LOGO || 'Suolingo';

export const COPY = {
  tagline: '우리 둘의 작은 하루',
  welcome: '오늘도 함께 기록해 볼까?',
  homeGreeting: '오늘도 우리의 하루를 기록해 보자!',
  question: '우리가 처음 사귄 날짜는?',
  emptyMessage: '오늘은 어떤 말을 남겨 볼까?',
  bothDone: '오늘도 둘 다 성공! 💚',
};

export const MASCOT_SRC = '/characters/original.png';

export type AvatarId = 'green' | 'pink' | 'sky' | 'yellow' | 'lavender' | 'lime';

export const AVATARS: { id: AvatarId; label: string; line: string; soft: string }[] = [
  { id: 'green', label: '기본 초록', line: '#35B86B', soft: '#E4F6E9' },
  { id: 'pink', label: '연분홍', line: '#F078A0', soft: '#FFE8EF' },
  { id: 'sky', label: '하늘', line: '#46A5E6', soft: '#E3F2FC' },
  { id: 'yellow', label: '노랑', line: '#E1A01E', soft: '#FFF4CC' },
  { id: 'lavender', label: '연보라', line: '#A07DE1', soft: '#EFE8FB' },
  { id: 'lime', label: '연두', line: '#87C837', soft: '#EEF8DD' },
];

/** Row colours for the two people: each person's character colour; if both picked
 *  the same one, the partner gets green/pink so the rows stay distinguishable. */
export function personColor(avatarId: string, otherAvatarId?: string, isPartner = false) {
  const own = avatarOf(avatarId);
  if (!isPartner || !otherAvatarId || own.id !== avatarOf(otherAvatarId).id) return own;
  return avatarOf(own.id === 'pink' ? 'green' : 'pink');
}

/** Placeholder for the 한줄평 box, guessed from the goal title. */
export function notePlaceholder(goalTitle: string | undefined) {
  const t = goalTitle ?? '';
  if (/책|독서|읽/.test(t)) return '오늘 읽은 내용, 인상 깊었던 부분, 느낀 점을 남겨 봐';
  if (/운동|헬스|푸시업|윗몸|달리|러닝|요가|필라테스|산책/.test(t)) return '운동 종류, 윗몸일으키기·푸시업 개수, 오늘의 소감!';
  return '오늘의 한줄평을 남겨 봐';
}

export const avatarOf = (id: string | undefined) => AVATARS.find((a) => a.id === id) ?? AVATARS[0];
export const avatarSrc = (id: string | undefined) => `/characters/avatars/${avatarOf(id).id}.png`;

// Emotion drawings (public/characters/expressions/*.png) — see manifest.json there.
export const expressionSrc = (id: string) => `/characters/expressions/${id}.png`;
