import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { TINT, formatWhen, memberCount, daysUntil, type EventItem } from '../../lib/model';
import { useWorkspace } from '../../lib/workspace';

type Filter = 'Upcoming' | 'Drafts' | 'Past';
const FILTERS: Filter[] = ['Upcoming', 'Drafts', 'Past'];

function matches(e: EventItem, f: Filter) {
  if (f === 'Drafts') return e.status === 'draft';
  if (f === 'Past') return daysUntil(e.startsAt) < 0 || e.status === 'archived';
  return (e.status === 'active' || e.status === 'postponed') && daysUntil(e.startsAt) >= 0;
}

/** S03: events grouped by the filter chosen. Cards use the event-type tint. */
export default function EventsPage() {
  const { events, canSeeAttendees } = useWorkspace();
  const [filter, setFilter] = useState<Filter>('Upcoming');
  const list = events.filter((e) => matches(e, filter)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  return (
    <div className="stack">
      <div className="section-title">
        <h1>Events</h1>
        <Link to={ROUTES.createEvent} className="btn btn-primary">+ Create</Link>
      </div>

      <div role="group" aria-label="Filter events" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={f === filter}
            className={`btn ${f === filter ? 'btn-primary' : 'btn-secondary'}`}
            style={{ minHeight: '2.25rem' }}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="card empty">
          <p>No {filter.toLowerCase()} events.</p>
        </div>
      ) : (
        <ul className="grid-3" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {list.map((e) => (
            <li key={e.id}>
              <Link to={ROUTES.event(e.id)} className={`card-link card ${TINT[e.type]}`} style={{ display: 'grid', gap: '0.5rem', height: '100%' }}>
                <span className="chip" style={{ justifySelf: 'start', background: 'var(--card)' }}>{e.type}</span>
                <h2>{e.emoji} {e.title}</h2>
                <p className="small">{formatWhen(e.startsAt)}</p>
                <p className="small muted">{e.venueName}{canSeeAttendees(e.id) ? ` · ${memberCount(e, 'accepted')} going` : ''}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
