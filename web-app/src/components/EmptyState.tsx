import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

const TINTS: Record<string, string> = {
  lavender: '#e7ddfd', peach: '#ffe9cc', mint: '#dff3ee', sky: '#d3eefc', rose: '#ffdfe8',
};

/** Full-card empty state: a soft shape with an icon, a title, one sentence and an optional action. */
export function EmptyState({ icon, tint = 'lavender', title, text, action }: {
  icon: IconName; tint?: keyof typeof TINTS; title: string; text?: string; action?: ReactNode;
}) {
  return (
    <section className="empty-state">
      <div className="empty-state__art" aria-hidden="true">
        <svg viewBox="0 0 150 110" className="empty-state__blob">
          <path d="M24 62c-6-24 14-46 42-50 28-4 58 6 62 32 4 24-18 52-50 54-28 2-48-16-54-36z" fill={TINTS[tint]} />
          <circle cx="24" cy="26" r="4" fill="#d9480f" opacity=".5" />
          <circle cx="132" cy="22" r="3" fill="#d6336c" opacity=".5" />
          <path d="M128 86l2.2 5.3 5.3 2.2-5.3 2.2-2.2 5.3-2.2-5.3-5.3-2.2 5.3-2.2z" fill="#ffd43b" />
        </svg>
        <Icon name={icon} className="empty-state__icon" />
      </div>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {action}
    </section>
  );
}

/** Small empty state for a card or list inside a page. */
export function InlineEmpty({ icon, tint = 'mint', title, text }: { icon: IconName; tint?: keyof typeof TINTS; title: string; text?: string }) {
  return (
    <div className="inline-empty">
      <span className={`lp-badge tint-${tint}`}><Icon name={icon} /></span>
      <div><b>{title}</b>{text && <span>{text}</span>}</div>
    </div>
  );
}
