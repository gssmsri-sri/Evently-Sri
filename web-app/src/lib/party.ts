import type { EventItem } from './model';

/** How many people are expected: everyone who said yes, plus the people they are bringing. */
export function partyTotals(event: EventItem): { people: number; adults: number; kids: number; counted: number } {
  let people = 0;
  let adults = 0;
  let kids = 0;
  let counted = 0;
  for (const m of event.members) {
    if (m.rsvp !== 'accepted') continue;
    people += 1 + (m.guests ?? 0);
    if (m.adults != null) {
      adults += m.adults;
      kids += m.kids ?? 0;
      counted += 1;
    } else {
      adults += 1 + (m.guests ?? 0); // replied before the host asked: count the replier (and any extras) as adults
    }
  }
  return { people, adults, kids, counted };
}

/** Short text for one person's party, for example "2 adults, 2 kids" or "+1 guest". Empty when there is nothing extra. */
export function partyText(m: { adults?: number | null; kids?: number | null; guests?: number }): string {
  if (m.adults != null) {
    const a = `${m.adults} ${m.adults === 1 ? 'adult' : 'adults'}`;
    return m.kids ? `${a}, ${m.kids} ${m.kids === 1 ? 'kid' : 'kids'}` : a;
  }
  if (m.guests) return `+${m.guests} ${m.guests === 1 ? 'guest' : 'guests'}`;
  return '';
}
