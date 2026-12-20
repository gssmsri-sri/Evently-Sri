import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { Icon, type IconName } from '../../components/Icon';

/** Shown at "/" to people who are not signed in. */

const EVENT_TYPES: { icon: IconName; label: string; tint: string }[] = [
  { icon: 'cake', label: 'Birthday', tint: 'rose' },
  { icon: 'heart', label: 'Wedding', tint: 'lavender' },
  { icon: 'house', label: 'Housewarming', tint: 'peach' },
  { icon: 'plane', label: 'Trip', tint: 'sky' },
  { icon: 'party', label: 'Party', tint: 'mint' },
];

const STEPS: { icon: IconName; tint: string; title: string; text: string; cta: string; to: string }[] = [
  { icon: 'calendar', tint: 'rose', title: 'Create the event', text: 'Name, date, venue on the map and how many guests. Takes a minute.', cta: 'Create an event', to: ROUTES.signup },
  { icon: 'mail', tint: 'lavender', title: 'Send one invite link', text: 'Guests open it, reply Yes, Maybe or No, and say how many adults and kids are coming.', cta: 'See how replies work', to: '#features' },
  { icon: 'users', tint: 'mint', title: 'Plan and celebrate together', text: 'Share tasks, chat, files and photos, then see the day through live.', cta: 'Get started', to: ROUTES.signup },
];

/** Hand-drawn style arrows that join the step cards. The phone gets a short one pointing down. */
function FlowArrow({ kind }: { kind: 'across' | 'down' }) {
  const props = { fill: 'none', stroke: '#d8c4cb', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <div className={`lp-arrow lp-arrow--${kind}`} aria-hidden="true">
      {kind === 'across' ? (
        <svg viewBox="0 0 160 90" className="lp-arrow__desk">
          <path {...props} d="M4 70 C 30 72 40 30 62 30 C 84 30 84 62 64 56 C 46 50 70 14 104 26 C 126 34 140 36 152 32" />
          <path {...props} d="M142 22 L154 32 L141 42" />
        </svg>
      ) : (
        <svg viewBox="0 0 90 160" className="lp-arrow__desk">
          <path {...props} d="M30 4 C 80 10 90 70 60 100 C 44 116 30 124 16 142" />
          <path {...props} d="M10 128 L16 144 L32 138" />
        </svg>
      )}
      <svg viewBox="0 0 40 56" className="lp-arrow__mob">
        <path {...props} d="M20 3 C 34 14 8 30 20 50" />
        <path {...props} d="M12 42 L20 51 L28 42" />
      </svg>
    </div>
  );
}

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

function Brand() {
  return (
    <Link to={ROUTES.home} className="lp-brand">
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

        <section className="lp-block lp-how" id="how" aria-labelledby="lp-how">
          <h2 id="lp-how" className="lp-h2">From idea to the big day in three steps</h2>
          <p className="lp-bsub">No spreadsheets, no scattered group chats.</p>
          <ol className="lp-flow">
            {STEPS.map((st, i) => (
              <Fragment key={st.title}>
                <li className={`lp-stepcard lp-stepcard--${i + 1}`}>
                  <span className={`lp-stepcard__icon tint-${st.tint}`}><Icon name={st.icon} /></span>
                  <div className="lp-stepcard__body">
                    <span className="lp-stepcard__n">Step {i + 1}</span>
                    <h3>{st.title}</h3>
                    <p>{st.text}</p>
                    {st.to.startsWith('#')
                      ? <a href={st.to} className="lp-stepcard__cta">{st.cta}</a>
                      : <Link to={st.to} className="lp-stepcard__cta">{st.cta}</Link>}
                  </div>
                </li>
                {i < 2 && <li className={`lp-flow__arrow lp-flow__arrow--${i + 1}`} aria-hidden="true"><FlowArrow kind={i === 0 ? 'across' : 'down'} /></li>}
              </Fragment>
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

    </div>
  );
}
