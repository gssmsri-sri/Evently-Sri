import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useWorkspace } from '../../lib/workspace';
import { NotFoundInline } from '../NotFoundPage';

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
  const { eventById, myRole, invitePerson, contactsFor } = useWorkspace();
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

  const sendPicked = async () => {
    setBusy(true);
    const out: { email: string; link?: string; error?: string }[] = [];
    for (const c of available.filter((x) => picked.includes(x.id))) {
      const r = await invitePerson(id, c.email ?? null, c.phone ?? null, c.name ?? null);
      out.push({ email: c.email ?? c.phone ?? '', link: r.link, error: r.error });
    }
    setResults(out);
    setPicked([]);
    setBusy(false);
  };

  const send = async () => {
    setBusy(true);
    const out: { email: string; link?: string; error?: string }[] = [];
    for (const v of valid) {
      const r = await invitePerson(id, v.email, null, v.name);
      out.push({ email: v.email, link: r.link, error: r.error });
    }
    setResults(out);
    setEmails('');
    setBusy(false);
  };

  return (
    <div className="grid-2" style={{ alignItems: 'start' }}>
      <section className="card stack" aria-labelledby="email-h">
        <h2 id="email-h">Invite by email</h2>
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
        <h2 id="contacts-h">Your contacts</h2>
        {available.length === 0 && <p className="muted">People you invite are saved here for next time.</p>}
        {available.map((c) => (
          <label key={c.id} style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', minHeight: '2.5rem' }}>
            <input
              type="checkbox"
              checked={picked.includes(c.id)}
              onChange={(e) => setPicked((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))}
              style={{ width: '1.25rem', height: '1.25rem' }}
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

      <section className="card stack" aria-labelledby="results-h">
        <h2 id="results-h">Invitations</h2>
        {results.length === 0 && <p className="muted">Invitations you create appear here with a link to share.</p>}
        {results.map((r) => (
          <div key={r.email} className="stack" style={{ borderTop: '1px solid var(--line)', paddingTop: '0.5rem' }}>
            <strong>{r.email}</strong>
            {r.error && <p className="field-error">{r.error}</p>}
            {r.link && <input readOnly aria-label={`Invitation link for ${r.email}`} value={r.link} onFocus={(e) => e.target.select()} />}
          </div>
        ))}
        <p className="small muted">Nothing is emailed automatically. Share each link with the person.</p>
      </section>
    </div>
  );
}
