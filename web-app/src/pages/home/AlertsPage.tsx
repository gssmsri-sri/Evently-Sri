import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDay, today } from '../../lib/model';
import { useWorkspace } from '../../lib/workspace';
import { EmptyState } from '../../components/EmptyState';

/** S16: alerts grouped by day. Opening an alert or using Mark all read saves it to the database. */
export default function AlertsPage() {
  const { notices, markNoticesRead } = useWorkspace();
  const [error, setError] = useState('');
  const unread = notices.filter((n) => !n.read).length;

  const days = Array.from(new Set(notices.map((n) => n.day))).sort().reverse();
  const label = (day: string) => (day === today() ? 'Today' : formatDay(day));

  const markAll = async () => {
    setError('');
    const err = await markNoticesRead();
    if (err) setError(err);
  };

  const open = async (id: string) => {
    const err = await markNoticesRead([id]);
    if (err) setError(err);
  };

  return (
    <div className="stack" style={{ maxWidth: 640 }}>
      <div className="section-title">
        <h1>Alerts</h1>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ minHeight: '2.25rem' }}
          disabled={unread === 0}
          onClick={() => void markAll()}
        >
          Mark all read
        </button>
      </div>

      {error && <p className="field-error" role="alert">{error}</p>}
      {notices.length === 0 && <EmptyState icon="bell" tint="rose" title="You're all caught up" text="New replies and task updates will appear here." />}

      {days.map((day) => (
        <section key={day} className="stack" aria-label={label(day)}>
          <h2 className="small muted">{label(day)}</h2>
          <ul className="card zebra" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {notices.filter((n) => n.day === day).map((n) => (
              <li key={n.id}>
                <Link
                  to={n.link}
                  onClick={() => void open(n.id)}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.875rem 1rem', textDecoration: 'none', color: 'inherit' }}
                >
                  <span
                    aria-label={n.read ? 'Read' : 'Unread'}
                    style={{ width: '0.6rem', height: '0.6rem', borderRadius: '50%', flex: '0 0 auto', background: n.read ? 'transparent' : 'var(--brand)', border: n.read ? '1px solid var(--line)' : 'none' }}
                  />
                  <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: '0.125rem' }}>
                    <span style={{ fontWeight: n.read ? 400 : 600, overflowWrap: 'anywhere' }}>
                      {n.kind}{n.eventTitle ? ` – ${n.eventTitle}` : ''}
                    </span>
                    {n.detail && <span className="small muted" style={{ overflowWrap: 'anywhere' }}>{n.detail}</span>}
                  </span>
                  <span className="small muted">Open</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {unread > 0 && <p className="small muted">{unread} unread</p>}
    </div>
  );
}
