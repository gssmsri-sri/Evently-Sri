import { useState, type FormEvent } from 'react';
import { byName } from '../lib/model';
import { useWorkspace, type Contact, type ContactInput } from '../lib/workspace';
import { Icon } from './Icon';
import { InlineEmpty } from './EmptyState';

const EMPTY: ContactInput = { name: '', email: '', phone: '' };

const label = (c: Contact) => c.name || c.email || c.phone || 'Contact';
// The first line already shows the name, or the email when there is no name, so only the rest is repeated here.
const detail = (c: Contact) => {
  const parts = [c.email, c.phone].filter(Boolean);
  return (c.name ? parts : parts.slice(1)).join(' · ');
};

/** Profile section: add, edit and delete saved contacts, and manage the groups they belong to. */
export default function ContactsCard() {
  const { contacts, contactGroups, addContact, updateContact, deleteContact, createContactGroup, renameContactGroup, deleteContactGroup, setGroupContacts } = useWorkspace();
  const [form, setForm] = useState<ContactInput>(EMPTY);
  const [editId, setEditId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<ContactInput>(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupError, setGroupError] = useState('');
  const [renames, setRenames] = useState<Record<string, string>>({});

  const sorted = [...contacts].sort((a, b) => byName(label(a), label(b)));

  const onAdd = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const err = await addContact(form);
    setBusy(false);
    if (err) return setError(err);
    setError('');
    setForm(EMPTY);
  };

  const startEdit = (c: Contact) => {
    setEditId(c.id);
    setEditForm({ name: c.name ?? '', email: c.email ?? '', phone: c.phone ?? '' });
    setError('');
  };

  const onSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editId) return;
    setBusy(true);
    const err = await updateContact(editId, editForm);
    setBusy(false);
    if (err) return setError(err);
    setEditId(null);
    setError('');
  };

  const onDelete = async (c: Contact) => {
    if (!window.confirm(`Delete ${label(c)} from your contacts? They are removed from every group too.`)) return;
    const err = await deleteContact(c.id);
    if (err) setError(err);
  };

  const onCreateGroup = async (e: FormEvent) => {
    e.preventDefault();
    const r = await createContactGroup(groupName);
    if (r.error) return setGroupError(r.error);
    setGroupError('');
    setGroupName('');
  };

  const onRename = async (groupId: string, current: string) => {
    const next = (renames[groupId] ?? current).trim();
    if (next === current) return;
    const err = await renameContactGroup(groupId, next);
    if (err) return setGroupError(err);
    setGroupError('');
    setRenames((r) => { const copy = { ...r }; delete copy[groupId]; return copy; });
  };

  const fieldStyle = { display: 'grid', gap: '0.25rem' } as const;

  return (
    <section className="card stack" aria-labelledby="contacts-profile-h">
      <h2 id="contacts-profile-h" className="form-section__title"><Icon name="users" /> Contacts and groups</h2>
      <p className="small muted">
        Your contacts are private. Invite them from an event in one click, or add a whole group at once.
      </p>

      <h3>Contacts</h3>
      <form className="stack" style={{ gap: '0.5rem' }} onSubmit={(e) => void onAdd(e)} aria-label="Add a contact">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(10rem, 1fr))', gap: '0.5rem' }}>
          <label style={fieldStyle}>Name<input value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label style={fieldStyle}>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label style={fieldStyle}>Phone<input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
        </div>
        <div>
          <button type="submit" className="btn btn-primary" disabled={busy}>Add contact</button>
        </div>
      </form>
      {error && <p className="field-error" role="alert">{error}</p>}

      {sorted.length === 0 && <InlineEmpty icon="users" title="No contacts yet" text="People you invite are saved here automatically." />}
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
        {sorted.map((c) => (
          <li key={c.id} style={{ borderTop: '1px solid var(--line)', paddingTop: '0.5rem' }}>
            {editId === c.id ? (
              <form className="stack" style={{ gap: '0.5rem' }} onSubmit={(e) => void onSaveEdit(e)} aria-label={`Edit ${label(c)}`}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(10rem, 1fr))', gap: '0.5rem' }}>
                  <label style={fieldStyle}>Name<input value={editForm.name} maxLength={80} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} /></label>
                  <label style={fieldStyle}>Email<input type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} /></label>
                  <label style={fieldStyle}>Phone<input type="tel" value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} /></label>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button type="submit" className="btn btn-primary" disabled={busy}>Save</button>
                  <button type="button" className="btn btn-secondary" onClick={() => setEditId(null)}>Cancel</button>
                </div>
              </form>
            ) : (
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                  <strong>{label(c)}</strong>
                  {detail(c) && <span className="small muted"> · {detail(c)}</span>}
                </span>
                <button type="button" className="btn btn-secondary" style={{ minHeight: '2.25rem' }} onClick={() => startEdit(c)}>Edit</button>
                <button type="button" className="btn btn-secondary" style={{ minHeight: '2.25rem' }} onClick={() => void onDelete(c)}>Delete</button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <h3>Groups</h3>
      <form className="stack" style={{ gap: '0.375rem' }} onSubmit={(e) => void onCreateGroup(e)}>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input aria-label="New group name" placeholder="Group name" value={groupName} maxLength={60} onChange={(e) => setGroupName(e.target.value)} />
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
          <div className="stack" style={{ gap: '0.5rem', marginTop: '0.5rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                aria-label={`Rename ${g.name}`}
                value={renames[g.id] ?? g.name}
                maxLength={60}
                onChange={(e) => setRenames((r) => ({ ...r, [g.id]: e.target.value }))}
              />
              <button type="button" className="btn btn-secondary" onClick={() => void onRename(g.id, g.name)}>Rename</button>
            </div>
            {sorted.length === 0 && <p className="small muted">Add a contact first.</p>}
            {sorted.map((c) => (
              <label key={c.id} style={{ display: 'flex', gap: '0.625rem', alignItems: 'center', minHeight: '2rem' }}>
                <input
                  type="checkbox"
                  checked={g.contactIds.includes(c.id)}
                  onChange={(e) => {
                    const next = e.target.checked ? [...g.contactIds, c.id] : g.contactIds.filter((x) => x !== c.id);
                    void setGroupContacts(g.id, next);
                  }}
                  style={{ width: '1.125rem', height: '1.125rem' }}
                />
                <span style={{ overflowWrap: 'anywhere' }}>{label(c)}</span>
              </label>
            ))}
            <button
              type="button"
              className="btn btn-secondary"
              style={{ justifySelf: 'start' }}
              onClick={() => { if (window.confirm(`Delete the group "${g.name}"? Its contacts stay saved.`)) void deleteContactGroup(g.id); }}
            >
              Delete group
            </button>
          </div>
        </details>
      ))}
    </section>
  );
}
