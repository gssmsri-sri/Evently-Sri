import { ReplyPrompt } from '../../components/ReplyPrompt';
import { PhotoPicker } from '../../components/PhotoPicker';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { AVATAR_TINTS, byName, daysUntil, formatWhen, initials, isOverdue, memberCount, today } from '../../lib/model';
import { useWorkspace } from '../../lib/workspace';
import { NotFoundInline } from '../NotFoundPage';
import { EventTypeIcon, Icon } from '../../components/Icon';
import { InlineEmpty } from '../../components/EmptyState';

/** S18 (R2): on-the-day view. "Share moment" uploads a photo to the event's memories. */
export default function EventDayPage() {
  const { id = '' } = useParams();
  const { eventById, tasksFor, profileById, schedule, uploadPhoto, myMemberId, canContribute } = useWorkspace();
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
        <h1 className="title-with-icon"><EventTypeIcon type={event.type} /><span className="title-with-icon__text">{event.title}</span></h1>
        <p><strong>{headcount}</strong> expected</p>
      </section>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="card stack" aria-labelledby="urgent-h">
          <h2 id="urgent-h">Urgent tasks</h2>
          {urgent.length === 0 && <InlineEmpty icon="checkc" title="Nothing urgent" />}
          {urgent.map((t) => (
            <div key={t.id} className="task-row">
              <span className="icon-text"><Icon name={t.status === 'blocked' ? 'ban' : 'alert'} /> {t.title}</span>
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
        {items.length === 0 && <InlineEmpty icon="clock" tint="peach" title="No schedule yet" />}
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

      <div style={{ display: 'grid', gap: '0.5rem' }}>
        <PhotoPicker
          multiple={false}
          busy={sharing}
          disabled={!myMemberId(id) || !canContribute(id)}
          onFiles={async (files) => {
            setSharing(true);
            setMoment('');
            const err = await uploadPhoto(id, files[0]);
            setSharing(false);
            setMoment(err ?? 'Moment shared to Memories.');
          }}
        />
      </div>
      <ReplyPrompt eventId={id} what="share photos" />
      {moment && <p role="status" className="small muted">{moment}</p>}
    </div>
  );
}
