import { Link } from 'react-router-dom';
import { ROUTES } from '../app/routes';
import { PublicHeader } from './PublicHeader';
import { COMPANY_NAME, CONTACT_EMAIL, LEGAL_DRAFT_NOTE, type LegalSection } from '../lib/legal';

/** Shared layout for the privacy notice and the terms. */
export function LegalPage({ title, updated, sections, id }: { title: string; updated: string; sections: LegalSection[]; id: string }) {
  return (
    <>
    <PublicHeader />
    <main className="legal" aria-labelledby={`${id}-title`} style={{ maxWidth: '44rem', margin: '0 auto', padding: '1.5rem 1rem' }}>
      <p className="small" style={{ margin: '0 0 1.25rem' }}>
        <Link to={ROUTES.home}>&larr; Back to Event Workspace</Link>
      </p>
      <h1 id={`${id}-title`} style={{ margin: '0 0 0.75rem' }}>{title}</h1>
      <div className="stack" style={{ gap: '0.25rem' }}>
        <p className="small muted">Last updated {updated}. {LEGAL_DRAFT_NOTE}</p>
        <p className="small muted">Operated by {COMPANY_NAME}. Contact: {CONTACT_EMAIL}.</p>
      </div>
      {sections.map((s) => (
        <section key={s.heading} className="stack" style={{ marginTop: '1.75rem' }}>
          <h2>{s.heading}</h2>
          {s.paragraphs.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </section>
      ))}
    </main>
    </>
  );
}
