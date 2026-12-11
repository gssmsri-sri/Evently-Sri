import type { EventItem } from './model';

/** Escapes text for an iCalendar value (RFC 5545 section 3.3.11). */
function icsText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** UTC timestamp in iCalendar form, e.g. 20261231T180000Z. */
function icsDate(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Builds an .ics file for one event (its first function's start and end). */
export function eventToIcs(event: EventItem, appUrl: string): string {
  const start = event.startsAt;
  const end = event.endsAt && event.endsAt !== '' ? event.endsAt : start;
  const location = [event.venueName, event.venueAddress].filter(Boolean).join(', ');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Event Workspace//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${event.id}@event-workspace`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(event.title)}`,
    ...(location ? [`LOCATION:${icsText(location)}`] : []),
    `URL:${appUrl}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.join('\r\n') + '\r\n';
}

/** Starts a download of the event as an .ics file. */
export function downloadIcs(event: EventItem): void {
  const blob = new Blob([eventToIcs(event, `${window.location.origin}/events/${event.id}`)], { type: 'text/calendar;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${event.title.replace(/[^a-z0-9]+/gi, '-')}.ics`;
  link.click();
  URL.revokeObjectURL(link.href);
}

/** Storage used as a share of the quota, 0 to 1 (0 when there is no quota). */
export function storageShare(event: Pick<EventItem, 'storageUsedBytes' | 'storageQuotaBytes'>): number {
  const quota = event.storageQuotaBytes ?? 0;
  return quota > 0 ? Math.min((event.storageUsedBytes ?? 0) / quota, 1) : 0;
}

/** True at 80% or more: the organisers should be warned (MEM-6). */
export const STORAGE_WARN_SHARE = 0.8;
