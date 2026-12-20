import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { byName } from '../../lib/model';
import { useWorkspace } from '../../lib/workspace';
import { NotFoundInline } from '../NotFoundPage';
import { Icon } from '../../components/Icon';
import { InlineEmpty } from '../../components/EmptyState';

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

/** "Priya Nair <priya@example.com>" or just "priya@example.com". */
const parseInvitee = (raw: string) => {
  const t = raw.trim();
  const m = t.match(/^(.*?)<\s*([^<>\s]+)\s*>$/);
  if (m) return { name: m[1].trim() || null, email: m[2].trim() };
  return { name: null as string | null, email: t };
};

/** S05: invite people by email. Only the event's admin (creator) can invite. */
export default function InvitePage() {
  const { id = '' } = useParams();
  const { eventById, myRole, invitePerson, contactsFor, contactGroups, createContactGroup, deleteContactGroup, setGroupContacts, contacts } = useWorkspace();
  const [groupName, setGroupName] = useState('');
  const [groupError, setGroupError] = useState('');
  const event = eventById(id);
  const [emails, setEmails] = useState('');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<{ email: string; link?: string; error?: string }[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  if (!event) return <NotFoundInline />;

  if (myRole(id) !== 'admin') {
    return (
      <section className="card stack">
        <h2>Only the event creator can invite people</h2>
        <p className="muted">Ask the event admin to send you an invitation or share the guest list with you.</p>
      </section>
    );
  }

  const typed = emails.split(/[\n,;]+/).map(parseInvitee).filter((x) => x.email !== '');
  const bad = typed.filter((x) => !isEmail(x.email)).map((x) => x.email);
  const valid = typed.filter((x) => isEmail(x.email));

  // Saved contacts that are not invited to this event yet.
  const available = contactsFor(id);

  // Groups only offer people who are not invited yet, so adding a group never repeats an invitation.
  const availableIds = new Set(available.map((c) => c.id));
  const addGroupToPicked = (contactIds: string[]) =>
    setPicked((p) => [...new Set([...p, ...contactIds.filter((id) => availableIds.has(id))])]);

  const onCreateGroup = async () => {
    const r = await createContactGroup(groupName);
    if (r.error) return setGroupError(r.error);
    setGroupError('');
    setGroupName('');
  };

  const sendPicked = async () => {
    setBusy(true);
    const out: { email: string; error?: string }[] = [];
    for (const c of available.filter((x) => picked.includes(x.id))) {
      const r = await invitePerson(id, c.email ?? null, c.phone ?? null, c.name ?? null);
      out.push({ email: c.email ?? c.phone ?? '', error: r.error });
    }
    setResults(out);
    setPicked([]);
    setBusy(false);
  };

  const send = async () => {
    setBusy(true);
    const out: { email: string; error?: string }[] = [];
    for (const v of valid) {
      const r = await invitePerson(id, v.email, null, v.name);
      out.push({ email: v.email, error: r.error });
    }
    setResults(out);
    setEmails('');
    setBusy(false);
  };

  return (
    <div className="grid-2" style={{ alignItems: 'start' }}>
      <section className="card stack" aria-labelledby="email-h">
        <h2 id="email-h" className="form-section__title"><Icon name="mail" /> Invite by email</h2>
        <label className="field">
          Comma or new line. Add a name before the email, like Priya Nair &lt;priya@example.com&gt;
          <textarea rows={4} value={emails} onChange={(e) => setEmails(e.target.value)} />
        </label>
        {bad.length > 0 && <p className="field-error" role="alert">Check: {bad.join(', ')}</p>}
        <button type="button" className="btn btn-primary btn-block" disabled={busy || valid.length === 0} onClick={() => void send()}>
          {busy ? 'Sending…' : `Create ${valid.length} invitation${valid.length === 1 ? '' : 's'}`}
        </button>
      </section>

      <section className="card stack" aria-labelledby="contacts-h">
        <h2 id="contacts-h" className="form-section__title"><Icon name="users" /> Your contacts</h2>
        {contactGroups.length > 0 && (
          <div className="stack" style={{ gap: '0.375rem' }}>
            <span className="small muted">Add a whole group:</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.375rem' }}>
              {contactGroups.map((g) => {
                const count = g.contactIds.filter((id) => availableIds.has(id)).length;
                return (
                  <button
                    key={g.id}
                    type="button"
                    className="chip chip-soft tint-sky"
                    disabled={count === 0}
                    onClick={() => addGroupToPicked(g.contactIds)}
                  >
                    + {g.name} ({count})
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {available.length === 0 && <InlineEmpty icon="users" title="No contacts yet" text="People you invite are saved here for next time." />}
        {available.map((c) => (
          <label key={c.id} style={{ display: 'flex', gap: '0.625rem', alignItems: 'center', minHeight: '2.25rem' }}>
            <input
              type="checkbox"
              checked={picked.includes(c.id)}
              onChange={(e) => setPicked((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))}
              style={{ width: '1.125rem', height: '1.125rem' }}
            />
            <span style={{ overflowWrap: 'anywhere' }}>{c.name ? `${c.name} · ` : ''}{c.email ?? c.phone}</span>
          </label>
        ))}
        {available.length > 0 && (
          <button type="button" className="btn btn-primary btn-block" disabled={busy || picked.length === 0} onClick={() => void sendPicked()}>
            Invite {picked.length} selected
          </button>
        )}
      </section>

      <section className="card stack" aria-labelledby="groups-h">
        <h2 id="groups-h" className="form-section__title"><Icon name="tasks" /> Groups</h2>
        <p className="small muted">Put contacts in groups such as Family or Office. Then add a whole group to an invitation in one click.</p>
        <form className="stack" style={{ gap: '0.375rem' }} onSubmit={(e) => { e.preventDefault(); void onCreateGroup(); }}>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              aria-label="New group name"
              placeholder="Group name"
              value={groupName}
              maxLength={60}
              onChange={(e) => setGroupName(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary" disabled={!groupName.trim()}>Add group</button>
          </div>
          {groupError && <p className="field-error" role="alert">{groupError}</p>}
        </form>
        {contactGroups.length === 0 && <InlineEmpty icon="tasks" tint="sky" title="No groups yet" />}
        {contactGroups.map((g) => (
          <details key={g.id} style={{ borderTop: '1px solid var(--line)', paddingTop: '0.5rem' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
              {g.name} <span className="small muted">· {g.contactIds.length} {g.contactIds.length === 1 ? 'person' : 'people'}</span>
            </summary>
            <div className="stack" style={{ gap: '0.375rem', marginTop: '0.5rem' }}>
              {contacts.length === 0 && <p className="small muted">Invite someone first. They are saved as contacts.</p>}
              {[...contacts].sort((a, b) => byName(a.name ?? a.email ?? a.phone ?? '', b.name ?? b.email ?? b.phone ?? '')).map((c) => (
                <label key={c.id} style={{ display: 'flex', gap: '0.625rem', alignItems: 'center', minHeight: '2rem' }}>
                  <input
                    type="checkbox"
                    checked={g.contactIds.includes(c.id)}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...g.contactIds, c.id]
                        : g.contactIds.filter((x) => x !== c.id);
                      void setGroupContacts(g.id, next);
                    }}
                    style={{ width: '1.125rem', height: '1.125rem' }}
                  />
                  <span style={{ overflowWrap: 'anywhere' }}>{c.name ? `${c.name} · ` : ''}{c.email ?? c.phone}</span>
                </label>
              ))}
              <button
                type="button"
                className="btn btn-secondary"
                style={{ justifySelf: 'start' }}
                onClick={() => {
                  if (window.confirm(`Delete the group "${g.name}"? Its contacts stay saved.`)) void deleteContactGroup(g.id);
                }}
              >
                Delete group
              </button>
            </div>
          </details>
        ))}
      </section>

      {results.length > 0 && (
      <section className="card stack" aria-labelledby="results-h">
        <h2 id="results-h" className="form-section__title"><Icon name="check" /> Sent</h2>
        {results.map((r) => (
          <div key={r.email} className="stack" style={{ borderTop: '1px solid var(--line)', paddingTop: '0.5rem' }}>
            <strong>{r.email}</strong>
            {r.error ? (
              <p className="field-error">{r.error}</p>
            ) : r.email.includes('@') ? (
              <p className="small muted">Invitation email sent. It can take a minute to arrive.</p>
            ) : (
              <p className="small muted">No email address, so no invitation email was sent.</p>
            )}
          </div>
        ))}
      </section>
      )}
    </div>
  );
}
