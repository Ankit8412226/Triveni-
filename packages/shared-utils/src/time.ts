/** The store runs on India time, whatever timezone the server or phone uses. IST has no daylight saving. */
export const STORE_TIMEZONE = 'Asia/Kolkata';
const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" of the given instant in IST. */
export const istDateKey = (d: Date = new Date()): string => new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
export const istDayStart = (dateKey: string): Date => new Date(new Date(`${dateKey}T00:00:00.000Z`).getTime() - IST_OFFSET_MS);
/** Exclusive end of the IST day. */
export const istDayEnd = (dateKey: string): Date => new Date(istDayStart(dateKey).getTime() + DAY_MS);
export const istMonthStart = (d: Date = new Date()): Date => istDayStart(`${istDateKey(d).slice(0, 7)}-01`);
export const addDays = (dateKey: string, days: number): string =>
  new Date(new Date(`${dateKey}T00:00:00.000Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
export const istTimeOfDay = (d: Date = new Date()): string => new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(11, 16);

/** Supports windows that cross midnight, e.g. 18:00-02:00. */
export function isWithinHours(now: string, open: string, close: string): boolean {
  if (open === close) return true;
  return open < close ? now >= open && now < close : now >= open || now < close;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function formatDateTime(iso: string | Date): string {
  const d = new Date(new Date(iso).getTime() + IST_OFFSET_MS);
  const h = d.getUTCHours();
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
