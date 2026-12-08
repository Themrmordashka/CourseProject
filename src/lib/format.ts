// shortcut: Belarus is fixed at UTC+3 with no daylight saving; use a timezone library if other offices join.
export const TIME_ZONE = 'Europe/Minsk';
const OFFSET = '+03:00';

const dateTime = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, dateStyle: 'medium', timeStyle: 'short' });
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));

// <input type="datetime-local"> values are Minsk local time.
export const fromLocalInput = (value: string) => new Date(`${value}:00${OFFSET}`).toISOString();
export function toLocalInput(iso: string) {
  const shifted = new Date(new Date(iso).getTime() + 3 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 16);
}

export function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
}
