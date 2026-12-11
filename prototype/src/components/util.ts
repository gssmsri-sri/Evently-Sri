import type { EventItem } from '../types';
import { DAY, mainFunction } from '../store/rules';

export const fmtDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00` : iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export const fmtWhen = (e: EventItem) => {
  const f = mainFunction(e);
  return `${fmtDate(f.startsAt)} · ${fmtTime(f.startsAt)}`;
};

export function countdown(startsAt: string, now: string) {
  const days = Math.round((Date.parse(startsAt.slice(0, 10)) - Date.parse(now.slice(0, 10))) / DAY);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return days > 0 ? `In ${days} days` : `${-days} day${days === -1 ? '' : 's'} ago`;
}

export const fmtSize = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;

export const mapUrl = (e: EventItem) => {
  const { name, address, lat, lng } = mainFunction(e).venue;
  const q = lat !== undefined && lng !== undefined ? `${lat},${lng}` : `${name} ${address}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
};

export function downloadUrl(href: string, name: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
}

/** PLN-1: calendar file in local ("floating") time. */
export function downloadIcs(e: EventItem) {
  const f = mainFunction(e);
  const stamp = (s: string) => `${s.replace(/[-:]/g, '').slice(0, 13)}00`;
  const text = (s: string) => s.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Event Workspace//Prototype//EN', 'BEGIN:VEVENT',
    `UID:${f.id}@prototype`, `DTSTAMP:${stamp(new Date().toISOString())}Z`,
    `DTSTART:${stamp(f.startsAt)}`, `DTEND:${stamp(f.endsAt)}`, `SUMMARY:${text(e.title)}`,
    `LOCATION:${text(`${f.venue.name}, ${f.venue.address}`)}`, 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  downloadUrl(`data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`, 'event.ics');
}

export const MAX_PHOTOS = 30;
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;

/** Resizes through a canvas, which also drops location metadata (MEM-2). */
export async function readPhoto(file: File, max = 640): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.72);
}
