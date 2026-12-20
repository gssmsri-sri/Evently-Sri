import { Link } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { Icon, type IconName } from '../../components/Icon';
import { COMPANY_NAME } from '../../lib/legal';

/** Shown at "/" to people who are not signed in. */

const EVENT_TYPES: { icon: IconName; label: string; tint: string }[] = [
  { icon: 'cake', label: 'Birthday', tint: 'rose' },
  { icon: 'heart', label: 'Wedding', tint: 'lavender' },
  { icon: 'house', label: 'Housewarming', tint: 'peach' },
  { icon: 'plane', label: 'Trip', tint: 'sky' },
  { icon: 'party', label: 'Party', tint: 'mint' },
];

const STEPS = [
  { title: 'Create the event', text: 'Name, date, venue on the map and how many guests. Takes a minute.' },
  { title: 'Send one invite link', text: 'Guests open it, reply Yes, Maybe or No, and say how many adults and kids are coming.' },
  { title: 'Plan and celebrate together', text: 'Share tasks, chat, files and photos, then see the day through live.' },
];

const FEATURES: { icon: IconName; tint: string; title: string; text: string }[] = [
  { icon: 'mail', tint: 'rose', title: 'Invitations and replies', text: 'Share a link. See who is coming, who is unsure and who cannot make it, with head counts.' },
  { icon: 'tasks', tint: 'mint', title: 'Shared task board', text: 'Assign jobs, set due dates and priorities, and spot what is blocked or overdue.' },
  { icon: 'chat', tint: 'sky', title: 'Event chat', text: 'One thread per event, with @mentions, so plans stay out of ten different group chats.' },
  { icon: 'image', tint: 'lavender', title: 'Photos and memories', text: 'Everyone adds their photos to one place, ready when the event is over.' },
  { icon: 'folder', tint: 'peach', title: 'Files in one place', text: 'Menus, bookings, tickets and receipts, shared with the right people.' },
  { icon: 'live', tint: 'rose', title: 'Event-day view', text: 'A simple live screen for the day itself, so nothing slips.' },
];

const FACTS: { icon: IconName; tint: string; title: string; text: string }[] = [
  { icon: 'clock', tint: 'peach', title: 'It warns you about clashes', text: 'If an event overlaps another one you are in, you will see it before you reply.' },
  { icon: 'baby', tint: 'mint', title: 'Adults and kids, counted', text: 'Guests say how many are coming, so catering numbers are right the first time.' },
  { icon: 'eye', tint: 'sky', title: 'You choose who sees the guest list', text: 'Show it to everyone, or keep it between the hosts.' },
];

function Brand({ light }: { light?: boolean }) {
  return (
    <Link to={ROUTES.home} className={`lp-brand${light ? ' lp-brand--light' : ''}`}>
      <img src="/logo.svg" alt="" className="brand-logo" />
      Event Workspace
    </Link>
  );
}

function HeroCards() {
  return (
    <div className="lp-collage" aria-hidden="true">
      <div className="lp-blob" />
      <div className="lp-blob lp-blob--2" />
      <Icon name="spark" className="lp-spark lp-spark--1" />
      <Icon name="spark" className="lp-spark lp-spark--2" />
      <div className="lp-fc lp-fc--event">
        <div className="lp-fc__row">
          <span className="lp-badge tint-rose"><Icon name="cake" /></span>
          <div><b>Asha's Birthday</b><div className="muted">Sat 4 Jan · 4:00 pm</div></div>
        </div>
        <div className="lp-fc__row lp-fc__row--between">
          <span className="avatar-row">
            <span className="avatar tint-peach">AK</span>
            <span className="avatar tint-mint">RS</span>
            <span className="avatar tint-sky">MP</span>
            <span className="avatar tint-lavender">+9</span>
          </span>
          <span className="chip chip-green">12 going</span>
        </div>
      </div>
      <div className="lp-fc lp-fc--rsvp">
        <b>Are you coming?</b>
        <div className="lp-rsvp"><span className="yes">Yes</span><span className="maybe">Maybe</span><span className="no">No</span></div>
        <div className="muted lp-fc__row"><Icon name="users" /> 2 adults · 1 kid</div>
      </div>
      <div className="lp-fc lp-fc--task">
        <span className="lp-badge tint-mint"><Icon name="tasks" /></span>
        <div><b>Order the cake</b><div className="muted">Due Fri · Ravi</div></div>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const year = new Date().getFullYear();
  return (
    <div className="lp">
      <header className="lp-nav">
        <Brand />
        <nav className="lp-nav__links" aria-label="Page sections">
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
        </nav>
        <div className="lp-nav__acts">
          <Link to={ROUTES.login} className="btn btn-ghost lp-sm">Log in</Link>
          <Link to={ROUTES.signup} className="btn btn-primary lp-sm">Sign up</Link>
        </div>
      </header>

      <main>
        <section className="lp-hero" aria-labelledby="lp-title">
          <div>
            <span className="chip tint-rose lp-eyebrow"><Icon name="spark" /> Events, planned together</span>
            <h1 id="lp-title" className="lp-h1">Every detail of your event, <em>in one place.</em></h1>
            <p className="lp-sub">Send one invite link, see who is coming, share the work and keep the memories. Built for the occasions that matter to your family and friends.</p>
            <div className="lp-cta">
              <Link to={ROUTES.signup} className="btn btn-primary">Create your event</Link>
              <Link to={ROUTES.login} className="btn btn-secondary">Log in</Link>
            </div>
            <ul className="lp-types" aria-label="Event types">
              {EVENT_TYPES.map((t) => (
                <li key={t.label} className={`chip tint-${t.tint}`}><Icon name={t.icon} /> {t.label}</li>
              ))}
            </ul>
          </div>
          <HeroCards />
        </section>

        <section className="lp-block" id="how" aria-labelledby="lp-how">
          <h2 id="lp-how" className="lp-h2">From idea to the big day in three steps</h2>
          <p className="lp-bsub">No spreadsheets, no scattered group chats.</p>
          <ol className="lp-steps">
            {STEPS.map((s, i) => (
              <li key={s.title} className="lp-step">
                <span className="lp-step__n" aria-hidden="true">{i + 1}</span>
                <div><h3>{s.title}</h3><p>{s.text}</p></div>
              </li>
            ))}
          </ol>
        </section>

        <section className="lp-block" id="features" aria-labelledby="lp-feat">
          <h2 id="lp-feat" className="lp-h2">Everything an event needs</h2>
          <p className="lp-bsub">Built for family occasions and friend groups, not for conferences.</p>
          <div className="lp-grid">
            {FEATURES.map((f) => (
              <div key={f.title} className="card lp-feature">
                <span className={`lp-badge tint-${f.tint}`}><Icon name={f.icon} /></span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="lp-block" aria-labelledby="lp-facts">
          <h2 id="lp-facts" className="lp-h2">Little things that make it easier</h2>
          <p className="lp-bsub">The details that usually go wrong, handled.</p>
          <div className="lp-grid">
            {FACTS.map((f) => (
              <div key={f.title} className="lp-fact">
                <span className={`lp-badge tint-${f.tint}`}><Icon name={f.icon} /></span>
                <b>{f.title}</b>
                <span>{f.text}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="lp-band" aria-labelledby="lp-end">
          <h2 id="lp-end">Your next event starts here</h2>
          <p>Create an account and send your first invitation today.</p>
          <div className="lp-cta lp-cta--center">
            <Link to={ROUTES.signup} className="btn lp-btn-white">Sign up</Link>
            <Link to={ROUTES.login} className="btn lp-btn-line">Log in</Link>
          </div>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="lp-foot__top">
          <Brand light />
          <Link to={ROUTES.signup} className="btn lp-btn-line lp-sm">Create an event <Icon name="arrow" /></Link>
        </div>
        <nav className="lp-foot__links" aria-label="Footer">
          <Link to={ROUTES.login}>Log in</Link>
          <Link to={ROUTES.signup}>Sign up</Link>
          <Link to={ROUTES.privacy}>Privacy notice</Link>
          <Link to={ROUTES.terms}>Terms</Link>
        </nav>
        <small>© {year} {COMPANY_NAME}. All rights reserved.</small>
      </footer>
    </div>
  );
}
