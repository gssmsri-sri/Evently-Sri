import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../store/store';
import { findOrCreateUser, invite, optOut, remind, removeMember, replyByLink, setRole, userName } from '../store/actions';
import { can, compareByName, effectiveRsvp, eventState, findMember, isValidContact, isValidEmail, mainFunction, rsvpDeadline } from '../store/rules';
import { Blocked, Button, Card, Check, Chip, Dialog, Field, RSVP_LABEL, StatusChip, buttonClass } from '../components/ui';
import { downloadIcs, fmtDate, fmtTime, fmtWhen, mapUrl } from '../components/util';
import { useEvent } from './event';
import { tint } from '../components/theme';
import type { Member, Role, Rsvp } from '../types';

const inviteUrl = (token: string) => `${window.location.origin}/i/${token}`;

export function Invite() {
  const { state, update, toast } = useStore();
  const { event, me, now } = useEvent();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [emails, setEmails] = useState('');

  if (!can(event, me, 'invite', now)) return <Blocked text="You cannot invite people to this event." />;

  const taken = new Set(event.members.filter((m) => !m.leftAt).map((m) => m.userId));
  const contacts = state.users
    .filter((u) => !taken.has(u.id) && u.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => compareByName(a.name, b.name));
  const typed = emails.split(/[\s,;]+/).filter(Boolean);
  const invalid = typed.filter((x) => !isValidEmail(x));
  const total = picked.length + typed.length - invalid.length;

  const send = () => {
    const added = update((d) => {
      const fromEmail = typed.filter(isValidEmail).map((x) => findOrCreateUser(d, '', x));
      return invite(d, event.id, [...picked, ...fromEmail]);
    });
    toast(added ? `${added} invitation(s) recorded. Nothing is really sent.` : 'Everyone listed is already invited.');
    navigate(`/events/${event.id}`);
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl(event.link.token));
      toast('Link copied.');
    } catch {
      toast('Copy failed. Select the link and copy it.');
    }
    update((d) => {
      const e = d.events.find((x) => x.id === event.id)!;
      if (e.status === 'draft') e.status = 'active';
    });
  };

  return (
    <div className="space-y-4 px-4">
      <h2 className="text-lg font-bold">Invite people</h2>
      <Card className="space-y-2">
        <h3 className="font-bold">Share a link</h3>
        {event.link.revoked ? (
          <p>The link is turned off. Create a new one in Settings.</p>
        ) : (
          <>
            <input readOnly aria-label="Invitation link" value={inviteUrl(event.link.token)} onFocus={(e) => e.target.select()} />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={share}>Copy link</Button>
              <Link className={buttonClass('secondary')} to={`/i/${event.link.token}`}>Preview as guest</Link>
            </div>
          </>
        )}
      </Card>
      <Card className="space-y-2">
        <h3 className="font-bold">Contacts</h3>
        <input type="search" aria-label="Search contacts" placeholder="Search contacts" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="max-h-64 overflow-y-auto">
          {contacts.length === 0 && <p className="py-2 text-muted">No matching contacts to invite.</p>}
          {contacts.map((u) => (
            <Check
              key={u.id}
              label={`${u.name} · ${u.contact}`}
              checked={picked.includes(u.id)}
              onChange={(on) => setPicked((p) => (on ? [...p, u.id] : p.filter((x) => x !== u.id)))}
            />
          ))}
        </div>
        <p className="text-sm text-muted">Sample contacts. The prototype does not read your phone.</p>
      </Card>
      <Card>
        <Field label="Email addresses (comma or new line)" error={invalid.length ? `Check: ${invalid.join(', ')}` : undefined}>
          <textarea value={emails} onChange={(e) => setEmails(e.target.value)} />
        </Field>
      </Card>
      <Button className="w-full" disabled={!total || invalid.length > 0} onClick={send}>
        Send invitations ({total} selected)
      </Button>
    </div>
  );
}

const GROUPS: Rsvp[] = ['accepted', 'maybe', 'pending', 'noResponse', 'declined'];

export function People() {
  const { state, update, toast } = useStore();
  const { event, me, now } = useEvent();
  const [openId, setOpenId] = useState<string>();
  const mine = findMember(event, me);
  const manage = can(event, me, 'manageMembers', now);
  const fullList = mine?.approved && (mine.role === 'admin' || mine.role === 'coordinator');
  const attendeesOnly = !fullList && mine?.approved && mine.rsvp === 'accepted';
  const maybeView = !fullList && mine?.approved && mine.rsvp === 'maybe' && event.settings.maybeHasAccess;
  if (!fullList && !attendeesOnly && !maybeView) return <Blocked text="The guest list is shown after you accept." />;

  const present = event.members.filter((m) => !m.leftAt && !m.optedOut);
  const byName = (a: Member, b: Member) => compareByName(userName(state, a.userId), userName(state, b.userId));
  const waiting = present.filter((m) => !m.approved).sort(byName);
  const open = present.find((m) => m.userId === openId);

  const act = (error: string | undefined) => {
    if (error) toast(error);
    else setOpenId(undefined);
  };

  const row = (m: Member) => (
    <li key={m.userId} className="flex min-h-12 items-center gap-2 border-t border-line py-1 first:border-0">
      <span className="flex-1">
        {userName(state, m.userId)}{' '}
        {m.role !== 'member' && <Chip tone="green">{m.role}</Chip>}{' '}
        {fullList && m.needsReconfirm && <Chip tone="amber">Please reconfirm</Chip>}
      </span>
      {fullList && can(event, me, 'invite', now) && ['pending', 'noResponse'].includes(effectiveRsvp(event, m, now)) && (
        <Button
          variant="secondary"
          disabled={m.remindedOn === now.slice(0, 10)}
          onClick={() => {
            update((d) => remind(d, event.id, m.userId));
            toast('Reminder recorded.');
          }}
        >
          {m.remindedOn === now.slice(0, 10) ? 'Reminded' : 'Remind'}
        </Button>
      )}
      {manage && (
        <Button variant="secondary" aria-label={`Manage ${userName(state, m.userId)}`} onClick={() => setOpenId(m.userId)}>⋮</Button>
      )}
    </li>
  );

  return (
    <div className="space-y-3 px-4">
      {can(event, me, 'invite', now) && <Link to={`/events/${event.id}/invite`} className={`${buttonClass()} w-full`}>Invite</Link>}
      {fullList && waiting.length > 0 && (
        <Card>
          <h2 className="font-bold">Waiting for approval ({waiting.length})</h2>
          <ul>
            {waiting.map((m) => (
              <li key={m.userId} className="flex items-center gap-2 py-1">
                <span className="flex-1">{userName(state, m.userId)}</span>
                {manage && (
                  <>
                    <Button onClick={() => update((d) => void (findMember(d.events.find((x) => x.id === event.id)!, m.userId)!.approved = true))}>Approve</Button>
                    <Button variant="secondary" onClick={() => update((d) => void removeMember(d, event.id, m.userId))}>Reject</Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {(fullList ? GROUPS : (['accepted'] as Rsvp[])).map((g) => {
        const list = present.filter((m) => m.approved && effectiveRsvp(event, m, now) === g).sort(byName);
        if (!list.length) return null;
        return (
          <Card key={g}>
            <h2 className="mb-1 flex items-center gap-2 font-bold"><StatusChip map={RSVP_LABEL} value={g} /> {list.length}</h2>
            <ul>{list.map(row)}</ul>
          </Card>
        );
      })}
      {fullList && <p className="text-sm text-muted">The Accepted count here includes the host.</p>}

      {open && (
        <Dialog title={userName(state, open.userId)} onClose={() => setOpenId(undefined)}>
          <Field label="Role">
            <select
              value={open.role}
              onChange={(e) => {
                const error = update((d) => setRole(d, event.id, open.userId, e.target.value as Role));
                if (error) toast(error);
              }}
            >
              <option value="admin">Admin</option>
              <option value="coordinator">Coordinator</option>
              <option value="member">Member</option>
            </select>
          </Field>
          <Check
            label="Can post in chat"
            checked={open.chatEnabled}
            onChange={(on) => update((d) => void (findMember(d.events.find((x) => x.id === event.id)!, open.userId)!.chatEnabled = on))}
          />
          <p className="text-sm text-muted">Removing someone unassigns their open tasks. Their messages stay.</p>
          <div className="flex gap-2">
            <Button variant="danger" onClick={() => act(update((d) => removeMember(d, event.id, open.userId)))}>Remove</Button>
            <Button variant="secondary" onClick={() => setOpenId(undefined)}>Done</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

const DEMO_CODE = '123456';

export function InvitationPage() {
  const { token } = useParams();
  const { state, update, toast } = useStore();
  const event = state.events.find((e) => e.link.token === token);
  const [choice, setChoice] = useState<Rsvp>();
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [code, setCode] = useState('');
  const [tries, setTries] = useState(0);
  const [error, setError] = useState('');
  const [repliedAs, setRepliedAs] = useState<string>();

  // INV-5: a revoked or unknown link shows no event details.
  if (!event || event.link.revoked) return <Blocked text="This invitation link is not valid any more. Ask the organiser for a new one." />;
  const status = eventState(event, state.now);
  if (status === 'deleted') return <Blocked text="This event is no longer available." />;
  if (status === 'cancelled') return <Blocked text={`${event.title} is cancelled. ${event.cancelMessage ?? ''}`} />;
  if (status === 'completed' || status === 'archived') return <Blocked text="This invitation has expired because the event has ended." />;

  const closed = new Date(state.now) > new Date(rsvpDeadline(event));
  const f = mainFunction(event);
  const locked = tries >= 5;

  const verify = () => {
    if (!name.trim()) return setError('Add your name.');
    if (!isValidContact(contact)) return setError('Enter a valid email or phone number.');
    if (code !== DEMO_CODE) {
      setTries(tries + 1);
      return setError(tries + 1 >= 5 ? 'Too many wrong codes. Reload the page to try again.' : 'That code is wrong. Check it and try again.');
    }
    const result = update((d) => {
      const userId = findOrCreateUser(d, name, contact);
      return { userId, error: replyByLink(d, event.id, userId, choice!) };
    });
    if (result.error) return setError(result.error);
    setError('');
    setRepliedAs(result.userId);
  };

  const member = repliedAs ? findMember(event, repliedAs) : undefined;

  return (
    <div className="space-y-4 p-4">
      <Card tone={tint(event)} className="space-y-2 py-8 text-center">
        <p className="text-6xl" aria-hidden>{event.emoji}</p>
        <p className="text-sm text-muted">You are invited to</p>
        <h1 className="text-2xl font-bold">{event.title}</h1>
        <p>{fmtWhen(event)} to {fmtTime(f.endsAt)}</p>
        <p>📍 {[f.venue.name, f.venue.address].filter(Boolean).join(', ') || 'Venue to be set'}</p>
        <a className="inline-block min-h-11 py-2 font-medium underline" href={mapUrl(event)} target="_blank" rel="noreferrer">Open in Maps</a>
        {status === 'postponed' && <p><Chip tone="amber">Postponed: a new date will follow</Chip></p>}
      </Card>

      {member ? (
        <Card className="space-y-3 text-center">
          <p className="text-lg font-bold">Reply saved: {RSVP_LABEL[member.rsvp][0]}</p>
          {!member.approved && <p>The organiser needs to approve you before you can open the group.</p>}
          {member.rsvp !== 'declined' && <Button variant="secondary" className="w-full" onClick={() => downloadIcs(event)}>Add to calendar</Button>}
          <Link
            to={`/events/${event.id}`}
            className={`${buttonClass()} w-full`}
            // Verifying the code on this page also signs the guest in.
            onClick={() => update((d) => void Object.assign(d, { currentUserId: member.userId, signedOut: false }))}
          >
            Open event
          </Link>
          <Button variant="secondary" className="w-full" onClick={() => { setRepliedAs(undefined); setChoice(undefined); setCode(''); }}>Change reply</Button>
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => {
              update((d) => optOut(d, event.id, member.userId));
              setRepliedAs(undefined);
              setChoice(undefined);
              toast('You will get no more messages about this event.');
            }}
          >
            Stop invitations for this event
          </Button>
        </Card>
      ) : closed ? (
        <Card><p>The reply deadline ({fmtDate(rsvpDeadline(event))}) has passed. Contact the organiser.</p></Card>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Your reply">
            {([['accepted', 'Accept'], ['maybe', 'Maybe'], ['declined', 'Decline']] as const).map(([value, label]) => (
              <Button
                key={value}
                variant={choice === value ? 'primary' : 'secondary'}
                aria-pressed={choice === value}
                onClick={() => {
                  setChoice(value);
                  const me = state.users.find((u) => u.id === state.currentUserId);
                  if (me && findMember(event, me.id) && !contact) {
                    setName(me.name);
                    setContact(me.contact);
                  }
                }}
              >
                {label}
              </Button>
            ))}
          </div>
          {choice && (
            <Card>
              <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); verify(); }}>
                <p className="font-bold">Confirm it is you</p>
                <Field label="Your name"><input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
                <Field label="Email or phone"><input value={contact} onChange={(e) => setContact(e.target.value)} /></Field>
                <Field label="Verification code" error={error || undefined}>
                  <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
                </Field>
                <p className="text-sm text-muted">Prototype: no code is sent. Use {DEMO_CODE}.</p>
                <Button type="submit" className="w-full" disabled={locked}>Send reply</Button>
              </form>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
