/**
 * The reply deadline is a date. It runs to the end of that day, so the stored time is 23:59:59.
 * Dates use the browser's time zone, which is the event's time zone when the host sets it.
 */
const pad = (n: number) => String(n).padStart(2, '0');

/** YYYY-MM-DD for a date input, from a stored deadline. Empty when there is none. */
export function deadlineToDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The ISO time to store for a chosen day: the last second of that day. Null when no date is chosen. */
export function dateToDeadline(date: string): string | null {
  if (!date) return null;
  return new Date(`${date}T23:59:59`).toISOString();
}

/** Today as YYYY-MM-DD. */
export function todayDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Date part (YYYY-MM-DD) of a datetime-local value (YYYY-MM-DDTHH:mm). */
export const dayOf = (local: string) => local.slice(0, 10);
