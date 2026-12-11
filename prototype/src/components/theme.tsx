import type { EventItem } from '../types';
import { useStore } from '../store/store';
import { findMember } from '../store/rules';

const TINTS: Record<string, string> = {
  Birthday: 'bg-peach', Wedding: 'bg-rose', Anniversary: 'bg-rose', Housewarming: 'bg-mint', Religious: 'bg-peach',
  Graduation: 'bg-lavender', Corporate: 'bg-sky', Family: 'bg-mint', Trip: 'bg-sky', 'School/College': 'bg-lavender',
  Sports: 'bg-mint', Party: 'bg-lavender', Conference: 'bg-sky', Other: 'bg-rose',
};

/** Each event type keeps one pastel colour across the app. */
export const tint = (e: EventItem) => TINTS[e.type] ?? 'bg-rose';

export const Tag = ({ children }: { children: string }) => (
  <span className="inline-block rounded-full border border-ink px-3 py-0.5 text-xs">{children}</span>
);

const FACES = ['bg-orange-200', 'bg-pink-200', 'bg-violet-200'];

/** Overlapping initials of the people who accepted. */
export function Going({ event }: { event: EventItem }) {
  const { state } = useStore();
  const going = event.members.filter((m) => m.rsvp === 'accepted' && m.approved && findMember(event, m.userId));
  if (!going.length) return <span className="text-sm text-muted">No replies yet</span>;
  const rest = going.length - FACES.length;
  return (
    <span className="flex items-center gap-2 text-sm text-muted">
      <span aria-hidden className="flex -space-x-2">
        {going.slice(0, FACES.length).map((m, i) => (
          <span key={m.userId} className={`flex size-8 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-ink ${FACES[i]}`}>
            {state.users.find((u) => u.id === m.userId)?.name[0]}
          </span>
        ))}
        {rest > 0 && <span className="flex size-8 items-center justify-center rounded-full border-2 border-white bg-white text-xs text-ink">+{rest}</span>}
      </span>
      {going.length} going
    </span>
  );
}
