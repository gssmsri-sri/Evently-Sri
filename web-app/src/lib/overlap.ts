import type { EventItem } from './model';
import { supabase } from './supabase';

/** Another event of the same person, with the time it takes place and how they stand with it. */
export interface Commitment {
  eventId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  /** host: they run it. accepted or maybe: they replied. pending: invited, no reply yet. */
  standing: 'host' | 'accepted' | 'maybe' | 'pending';
}

/** When an event has no end time it counts as three hours long, as the database does. */
const DEFAULT_LENGTH_MS = 3 * 60 * 60 * 1000;
const endOf = (startsAt: string, endsAt: string | null | undefined) =>
  endsAt && endsAt > startsAt ? new Date(endsAt).getTime() : new Date(startsAt).getTime() + DEFAULT_LENGTH_MS;

/** Commitments that overlap the given time span. Back-to-back events (one ends as the next starts) do not overlap. */
export function overlapping(startsAt: string, endsAt: string | null | undefined, others: Commitment[]): Commitment[] {
  const s = new Date(startsAt).getTime();
  const e = endOf(startsAt, endsAt);
  return others
    .filter((o) => new Date(o.startsAt).getTime() < e && s < endOf(o.startsAt, o.endsAt))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** The person's other live events, from the workspace. Declined, cancelled, archived and draft events are left out. */
export function commitmentsFromEvents(events: EventItem[], me: string): Commitment[] {
  const list: Commitment[] = [];
  for (const e of events) {
    if (e.status !== 'active' && e.status !== 'postponed') continue;
    const mine = e.members.find((m) => m.userId === me);
    if (!mine || mine.rsvp === 'declined') continue;
    const standing: Commitment['standing'] =
      e.createdBy === me ? 'host' : mine.rsvp === 'accepted' ? 'accepted' : mine.rsvp === 'maybe' ? 'maybe' : 'pending';
    list.push({ eventId: e.id, title: e.title, startsAt: e.startsAt, endsAt: e.endsAt, standing });
  }
  return list;
}

/** Events that overlap the given event for this person (the event itself is excluded). */
export function conflictsFor(event: EventItem, events: EventItem[], me: string): Commitment[] {
  const mine = event.members.find((m) => m.userId === me);
  if (mine?.rsvp === 'declined') return [];
  return overlapping(event.startsAt, event.endsAt, commitmentsFromEvents(events.filter((e) => e.id !== event.id), me));
}

interface Row { [k: string]: any } // eslint-disable-line @typescript-eslint/no-explicit-any

/** For the invitation page, which has no workspace: reads the signed-in person's events directly. */
export async function loadMyCommitments(me: string): Promise<Commitment[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('events')
    .select('id,title,status,created_by,event_functions(id,starts_at,ends_at,position),event_members(id,user_id,left_at),rsvps(member_id,function_id,status)')
    .is('deleted_at', null);
  if (error || !data) return [];
  const list: Commitment[] = [];
  for (const e of data as Row[]) {
    if (e.status !== 'active' && e.status !== 'postponed') continue;
    const fns = [...(e.event_functions ?? [])].sort((a: Row, b: Row) => a.position - b.position);
    const main = fns[0];
    const member = (e.event_members ?? []).find((m: Row) => m.user_id === me && !m.left_at);
    if (!main || !member) continue;
    const reply = (e.rsvps ?? []).find((r: Row) => r.member_id === member.id && r.function_id === main.id)?.status as string | undefined;
    if (reply === 'declined') continue;
    const standing: Commitment['standing'] =
      e.created_by === me ? 'host' : reply === 'accepted' ? 'accepted' : reply === 'maybe' ? 'maybe' : 'pending';
    list.push({ eventId: e.id, title: e.title, startsAt: main.starts_at, endsAt: main.ends_at, standing });
  }
  return list;
}
