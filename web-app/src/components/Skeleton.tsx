import type { CSSProperties } from 'react';

/** A shimmering placeholder block. Sizes come from the caller. */
export function Sk({ w, h = '1rem', pill, round, style }: { w?: string; h?: string; pill?: boolean; round?: boolean; style?: CSSProperties }) {
  return <span className={`sk${pill ? ' sk-pill' : ''}${round ? ' sk-round' : ''}`} style={{ width: w, height: h, ...style }} aria-hidden="true" />;
}

/** Placeholder for the content of a typical screen: a title, filter chips and three cards. */
export function PageSkeleton() {
  return (
    <div className="stack" role="status" aria-busy="true" aria-label="Loading">
      <Sk w="55%" h="1.75rem" />
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <Sk w="5rem" h="2.25rem" pill /><Sk w="4rem" h="2.25rem" pill /><Sk w="3.5rem" h="2.25rem" pill />
      </div>
      <Sk h="9.5rem" style={{ borderRadius: 'var(--radius-lg)' }} />
      <Sk h="6rem" style={{ borderRadius: 'var(--radius-lg)' }} />
      <Sk h="6rem" style={{ borderRadius: 'var(--radius-lg)' }} />
      <span className="visually-hidden">Loading…</span>
    </div>
  );
}

/** Branded splash for the first moment, before we know who is signed in. */
export function Splash({ message = 'Getting things ready' }: { message?: string }) {
  return (
    <div className="center-page" role="status" aria-busy="true">
      <div className="splash">
        <img src="/logo.svg" alt="" className="splash__logo" />
        <div>
          <strong>Event Workspace</strong>
          <p className="muted small">{message}</p>
        </div>
        <div className="splash__track" aria-hidden="true"><i /></div>
      </div>
    </div>
  );
}
