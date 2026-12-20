import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

/** A titled group of related fields. */
export function FormSection({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <section className="card form-section">
      <h2 className="form-section__title"><Icon name={icon} /> {title}</h2>
      {children}
    </section>
  );
}

/** A labelled on/off row. Still a real checkbox underneath, so keyboards and screen readers work. */
export function SwitchRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="switch-row">
      <span className="switch-row__text">
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden="true" />
    </label>
  );
}

/** Either-or choice shown as a pill control. Real radio buttons underneath. */
export function Segmented<T extends string>({ name, legend, value, options, onChange }: {
  name: string; legend: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <fieldset className="segmented">
      <legend className="visually-hidden">{legend}</legend>
      {options.map((o) => (
        <label key={o.value} className={value === o.value ? 'on' : ''}>
          <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}

/** Three-segment progress bar plus the step text. */
export function StepProgress({ step, total, labels }: { step: number; total: number; labels: string[] }) {
  return (
    <div>
      <p className="muted small">Step {step} of {total} · {labels[step - 1]}</p>
      <div className="step-progress" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step} aria-label="Progress">
        {labels.map((l, i) => <i key={l} className={i < step ? 'on' : ''} />)}
      </div>
    </div>
  );
}

/** One line of a summary: an icon, a small label, the value, and an Edit link. */
export function SummaryRow({ icon, tint, label, value, onEdit }: { icon: IconName; tint: string; label: string; value: string; onEdit?: () => void }) {
  return (
    <div className="summary-row">
      <span className={`lp-badge tint-${tint}`}><Icon name={icon} /></span>
      <div className="summary-row__text"><small>{label}</small><b>{value}</b></div>
      {onEdit && <button type="button" className="summary-row__edit" onClick={onEdit}>Edit</button>}
    </div>
  );
}
