import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { AVATAR_TINTS, byName, daysUntil, formatWhen, initials, isOverdue, memberCount, today } from '../../lib/model';
import { useWorkspace } from '../../lib/workspace';
import { NotFoundInline } from '../NotFoundPage';

/** S18 (R2): on-the-day view. "Share moment" uploads a photo to the event's memories. */
export default function EventDayPage() {
  const { id = '' } = useParams();
  const { eventById, tasksFor, profileById, schedule, uploadPhoto, myMemberId } = useWorkspace();
  const event = eventById(id);
  const [moment, setMoment] = useState('');
  const [sharing, setSharing] = useState(false);
  if (!event) return <NotFoundInline />;

  const eventTasks = tasksFor(id);
  const urgent = eventTasks.filter((t) => t.status !== 'completed' && (isOverdue(t) || t.dueDate === today() || t.status === 'blocked'));
  const items = schedule.filter((s) => s.eventId === id);
  const coordinators = event.members
    .filter((m) => m.role !== 'member')
    .sort((a, b) => byName(profileById(a.userId)?.displayName ?? '', profileById(b.userId)?.displayName ?? ''));
  const headcount = memberCount(event, 'accepted');
  const days = daysUntil(event.startsAt);

  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <section className="hero tint-mint" style={{ border: '1px solid var(--line)' }}>
        <p className="small">{days === 0 ? 'Today' : days > 0 ? `In ${days} days` : 'Past'} · {formatWhen(event.startsAt)}</p>
        <h1>{event.emoji} {event.title}</h1>
        <p><strong>{headcount}</strong> expected</p>
      </section>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="card stack" aria-labelledby="urgent-h">
          <h2 id="urgent-h">Urgent tasks</h2>
          {urgent.length === 0 && <p className="muted">Nothing urgent.</p>}
          {urgent.map((t) => (
            <div key={t.id} className="task-row">
              <span>{t.status === 'blocked' ? '⛔' : '!'} {t.title}</span>
              <span className="small muted">{t.assigneeIds.map((a) => profileById(a)?.displayName.split(' ')[0]).join(', ') || 'Unassigned'}</span>
            </div>
          ))}
        </section>

        <section className="card stack" aria-labelledby="venue-h">
          <h2 id="venue-h">Venue</h2>
          <p>{event.venueName}</p>
          <p className="small muted">{event.venueAddress}</p>
          <a
            className="btn btn-secondary"
            style={{ justifySelf: 'start' }}
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${event.venueName} ${event.venueAddress}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            Open map
          </a>
        </section>
      </div>

      <section className="card stack" aria-labelledby="sched-h">
        <h2 id="sched-h">Schedule</h2>
        {items.length === 0 && <p className="muted">No schedule yet.</p>}
        <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
          {items.map((s) => (
            <li key={s.id} style={{ display: 'grid', gridTemplateColumns: '6rem 1fr', gap: '0.75rem' }}>
              <span className="muted">{s.time}</span>
              <span>{s.title}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="card stack" aria-labelledby="contacts-h">
        <h2 id="contacts-h">Key contacts</h2>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
          {coordinators.map((m, i) => {
            const p = profileById(m.userId)!;
            return (
              <li key={m.userId} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <span className="avatar" style={{ background: AVATAR_TINTS[i % AVATAR_TINTS.length], margin: 0 }} aria-hidden>{initials(p.displayName)}</span>
                <span style={{ flex: 1 }}>{p.displayName} <span className="small muted">· {m.role}</span></span>
                <a href={p.contact.includes('@') ? `mailto:${p.contact}` : `tel:${p.contact.replace(/\s/g, '')}`}>{p.contact}</a>
              </li>
            );
          })}
        </ul>
      </section>

      <label className="btn btn-primary btn-block" style={{ cursor: sharing ? 'wait' : 'pointer' }}>
        {sharing ? 'Sharing…' : 'Share moment (photo)'}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Share a photo"
          disabled={sharing || !myMemberId(id)}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            setSharing(true);
            setMoment('');
            const err = await uploadPhoto(id, file);
            setSharing(false);
            setMoment(err ?? 'Moment shared to Memories.');
          }}
        />
      </label>
      {moment && <p role="status" className="small muted">{moment}</p>}
    </div>
  );
}
