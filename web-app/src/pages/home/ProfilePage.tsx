import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { AVATAR_TINTS, initials } from '../../lib/model';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';
import { MIN_PASSWORD_LENGTH, passwordProblem } from '../../lib/password';
import { useWorkspace, type NotificationChoices } from '../../lib/workspace';
import ContactsCard from '../../components/ContactsCard';

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'Tamil' },
  { code: 'hi', label: 'Hindi' },
  { code: 'es', label: 'Spanish' },
];
const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

/** S17: profile, notification settings, language, data export and account deletion. Saved to the database. */
export default function ProfilePage() {
  const { user, changeEmail, signOut } = useSession();
  const { profileById, updateProfile, loadMyPrefs, saveNotificationPrefs } = useWorkspace();
  const navigate = useNavigate();
  const profile = profileById(user?.id ?? '') ?? { id: 'me', displayName: 'You', contact: '' };
  const [name, setName] = useState(profile.displayName);
  const [contact, setContact] = useState(user?.contact ?? '');
  const [language, setLanguage] = useState('en');
  // Unchecked until the saved choices load, so nothing flashes as on.
  const [notify, setNotify] = useState<NotificationChoices>({ tasks: false, chat: false, reminders: false, email: false });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [exportNote, setExportNote] = useState('');
  const [exporting, setExporting] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // The export is built on the server (export-account) and downloaded as a JSON file.
  const exportData = async () => {
    if (!supabase) return;
    setExporting(true);
    setExportNote('');
    const { data, error: e } = await supabase.functions.invoke('export-account', { method: 'POST' });
    setExporting(false);
    if (e || !data) {
      setExportNote('Your export could not be built. Try again in a moment.');
      return;
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'event-workspace-my-data.json';
    link.click();
    URL.revokeObjectURL(link.href);
    setExportNote('Your data file was downloaded.');
  };

  // Deletes the account on the server, then signs out. Events you created stay for other guests.
  const deleteAccount = async () => {
    if (!supabase) return;
    setDeleting(true);
    setDeleteError('');
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) {
      setDeleting(false);
      setDeleteError('Your account could not be deleted. Try again, or contact us.');
      return;
    }
    await signOut();
    navigate(ROUTES.login);
  };

  // Load the saved language and notification choices once.
  useEffect(() => {
    let active = true;
    loadMyPrefs()
      .then(({ locale, prefs }) => {
        if (!active) return;
        setLanguage(locale);
        setNotify(prefs);
      })
      .catch((e: Error) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // Loaded once on open; a reload of the workspace must not overwrite unsaved edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changed = () => {
    setSaved(false);
    setError('');
  };

  const toggle = (key: keyof NotificationChoices) => {
    setNotify((n) => ({ ...n, [key]: !n[key] }));
    changed();
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const newName = name.trim();
    const newContact = contact.trim();
    if (!newName) return setError('Enter your name.');
    if (newContact && newContact !== (user?.contact ?? '') && !isEmail(newContact)) {
      return setError('Enter an email address. Phone numbers cannot be used for sign-in yet.');
    }
    setSaving(true);
    setError('');
    setSaved(false);

    if (newContact && newContact !== (user?.contact ?? '')) {
      const err = await changeEmail(newContact);
      if (err) {
        setSaving(false);
        return setError(err);
      }
    }
    const profileErr = await updateProfile(newName, language);
    const prefsErr = profileErr ? null : await saveNotificationPrefs(notify);
    setSaving(false);
    if (profileErr || prefsErr) return setError(profileErr ?? prefsErr ?? 'Could not save.');

    setSaved(true);
    if (newContact && newContact !== (user?.contact ?? '')) {
      setError('Saved. Open the link we sent to the new email to finish the change.');
    }
  };

  return (
    <div className="stack" style={{ maxWidth: 640 }}>
      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
        <span className="avatar" style={{ background: AVATAR_TINTS[0], width: '3.5rem', height: '3.5rem', fontSize: '1.125rem' }} aria-hidden>
          {initials(name || 'You')}
        </span>
        <div>
          <h1>{name || 'Your profile'}</h1>
          <p className="small muted">Signed in as {user?.contact || 'this account'}</p>
        </div>
      </div>

      <form className="card stack" onSubmit={save} aria-busy={loading}>
        <h2>Details</h2>
        <label className="field">
          Name
          <input value={name} onChange={(e) => { setName(e.target.value); changed(); }} />
        </label>
        <label className="field">
          Email or phone
          <input value={contact} onChange={(e) => { setContact(e.target.value); changed(); }} />
          <span className="small muted">A new email needs confirming from the link we send to it.</span>
        </label>
        <label className="field">
          Language
          <select value={language} onChange={(e) => { setLanguage(e.target.value); changed(); }}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </label>

        <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: '0.25rem' }}>
          <legend style={{ fontWeight: 600, marginBottom: '0.5rem' }}>Notifications</legend>
          {([
            ['tasks', 'Task assigned or due'],
            ['chat', 'Chat and @mentions'],
            ['reminders', 'Event reminders'],
            ['email', 'Email summaries'],
          ] as const).map(([key, label]) => (
            <label key={key} style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', minHeight: '2.75rem' }}>
              <input type="checkbox" checked={notify[key]} onChange={() => toggle(key)} style={{ width: '1.25rem', height: '1.25rem' }} />
              {label}
            </label>
          ))}
        </fieldset>

        {error && <p className="field-error" role="alert">{error}</p>}
        {saved && <p role="status" className="chip chip-green" style={{ justifySelf: 'start' }}>Saved</p>}
        <button type="submit" className="btn btn-primary" style={{ justifySelf: 'start' }} disabled={saving || loading}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </form>

      <ContactsCard />

      <PasswordCard />

      <section className="card stack" aria-labelledby="data-h">
        <h2 id="data-h">Your data</h2>
        <p className="small muted">Get a copy of your profile, events, replies, tasks, messages, uploads and contacts. Photo and file contents are not included, only their details.</p>
        <button type="button" className="btn btn-secondary" style={{ justifySelf: 'start' }} disabled={exporting} onClick={() => void exportData()}>
          {exporting ? 'Building your file…' : 'Download my data (JSON)'}
        </button>
        {exportNote && <p role="status" className="small">{exportNote}</p>}
      </section>

      <section className="card stack" aria-labelledby="delete-h" style={{ borderColor: '#e03131' }}>
        <h2 id="delete-h">Delete account</h2>
        <p className="small muted">This deletes your sign-in and profile. Messages and photos you posted stay in their events, shown as from a guest. Events you created stay for the other guests. This cannot be undone.</p>
        <label className="field">
          Type DELETE to confirm
          <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
        </label>
        <button
          type="button"
          className="btn btn-primary"
          style={{ justifySelf: 'start', background: '#e03131' }}
          disabled={confirmText !== 'DELETE' || deleting}
          onClick={() => void deleteAccount()}
        >
          {deleting ? 'Deleting…' : 'Delete my account'}
        </button>
        {deleteError && <p className="field-error" role="alert">{deleteError}</p>}
      </section>
    </div>
  );
}

/** Change the password while signed in. */
function PasswordCard() {
  const { updatePassword } = useSession();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const weak = passwordProblem(password);
    if (weak) return setError(weak);
    if (password !== confirm) return setError('The two passwords do not match.');
    setError('');
    setBusy(true);
    const err = await updatePassword(password);
    setBusy(false);
    if (err) return setError(err);
    setPassword('');
    setConfirm('');
    setSaved(true);
  };

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="password-h">
      <h2 id="password-h">Change password</h2>
      <label className="field">
        New password
        <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <span className="small muted">At least {MIN_PASSWORD_LENGTH} characters, with letters and numbers.</span>
      </label>
      <label className="field">
        Confirm new password
        <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </label>
      {error && <p className="field-error" role="alert">{error}</p>}
      {saved && <p role="status" className="chip chip-green" style={{ justifySelf: 'start' }}>Password changed</p>}
      <button type="submit" className="btn btn-secondary" style={{ justifySelf: 'start' }} disabled={busy || !password}>
        {busy ? 'Saving…' : 'Change password'}
      </button>
    </form>
  );
}
