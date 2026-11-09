// Everything you might want to rename or tweak lives here.
export const APP_NAME: string = import.meta.env.VITE_APP_NAME || '수오링고';

export const COPY = {
  tagline: '우리 둘의 작은 하루',
  welcome: '오늘도 함께 기록해 볼까?',
  homeGreeting: '오늘도 우리의 하루를 기록해 보자!',
  question: '우리가 처음 사귄 날짜는?',
  emptyMessage: '오늘은 어떤 말을 남겨 볼까?',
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

export const avatarOf = (id: string | undefined) => AVATARS.find((a) => a.id === id) ?? AVATARS[0];
export const avatarSrc = (id: string | undefined) => `/characters/avatars/${avatarOf(id).id}.png`;

// Emotion drawings (public/characters/expressions/*.png) — see manifest.json there.
export const expressionSrc = (id: string) => `/characters/expressions/${id}.png`;
