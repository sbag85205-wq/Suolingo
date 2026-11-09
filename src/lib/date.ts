// All "which day is it" logic uses Korea time, whatever the phone is set to.
// Dates are passed around as 'YYYY-MM-DD' strings.
const TZ = 'Asia/Seoul';

const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const longKo = new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
const shortKo = new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, month: 'long', day: 'numeric', weekday: 'short' });
const timeKo = new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });

export const kstToday = (now = new Date()) => ymd.format(now);

const noonKst = (d: string) => new Date(`${d}T12:00:00+09:00`);
export const formatLong = (d: string) => longKo.format(noonKst(d)); // 2026년 11월 9일 월요일
export const formatShort = (d: string) => shortKo.format(noonKst(d)); // 11월 9일 (월)
export const formatTime = (iso: string) => timeKo.format(new Date(iso)); // 오후 3:12

export const pad = (n: number) => String(n).padStart(2, '0');
export const toYmd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Weeks of a month (Sunday first). Empty cells are null. m is 1–12. */
export function monthGrid(y: number, m: number): (string | null)[][] {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array(first).fill(null);
  for (let d = 1; d <= days; d++) cells.push(toYmd(y, m, d));
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export const monthRange = (y: number, m: number) => ({
  from: toYmd(y, m, 1),
  to: toYmd(y, m, new Date(Date.UTC(y, m, 0)).getUTCDate()),
});

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
export const weekdayKo = (i: number) => WEEKDAYS[i];

/** Monday → Sunday dates of the KST week that contains `today` ('YYYY-MM-DD'). */
export function weekOf(today: string): string[] {
  const [y, m, d] = today.split('-').map(Number);
  const mondayOffset = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // Mon = 0 … Sun = 6
  return Array.from({ length: 7 }, (_, i) => {
    const t = new Date(Date.UTC(y, m - 1, d - mondayOffset + i));
    return toYmd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  });
}
