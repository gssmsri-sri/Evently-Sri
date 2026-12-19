import { Link } from 'react-router-dom';
import { ROUTES } from '../app/routes';
import { formatWhen } from '../lib/model';
import type { Commitment } from '../lib/overlap';

const STANDING: Record<Commitment['standing'], string> = {
  host: 'you are hosting it',
  accepted: 'you said yes',
  maybe: 'you said maybe',
  pending: 'you have not replied yet',
};

const timeRange = (c: Commitment) => {
  const end = c.endsAt && c.endsAt > c.startsAt ? c.endsAt : '';
  return end ? `${formatWhen(c.startsAt)} to ${formatWhen(end)}` : formatWhen(c.startsAt);
};

/** Warns that this event overlaps others the person is part of. It never blocks a reply. */
export function ConflictNotice({ conflicts }: { conflicts: Commitment[] }) {
  if (conflicts.length === 0) return null;
  return (
    <div role="status" style={{ border: '1px solid #f59f00', background: '#fff9db', borderRadius: '0.5rem', padding: '0.75rem 1rem', display: 'grid', gap: '0.5rem' }}>
      <strong>This overlaps with {conflicts.length === 1 ? 'another event' : `${conflicts.length} other events`}.</strong>
      <ul style={{ margin: 0, paddingLeft: '1.25rem', display: 'grid', gap: '0.25rem' }}>
        {conflicts.map((c) => (
          <li key={c.eventId}>
            <Link to={ROUTES.event(c.eventId)}>{c.title}</Link>: {timeRange(c)} ({STANDING[c.standing]})
          </li>
        ))}
      </ul>
    </div>
  );
}
