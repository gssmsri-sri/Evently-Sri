import { SwitchRow } from './FormParts';

/** The two reply options an event can ask for: adults and kids, and a limit on extra guests. */
export function GuestOptions({
  askParty, onAskParty, limitOn, onLimitOn, limit, onLimit,
}: {
  askParty: boolean; onAskParty: (v: boolean) => void;
  limitOn: boolean; onLimitOn: (v: boolean) => void;
  limit: string; onLimit: (v: string) => void;
}) {
  return (
    <div className="stack">
      <SwitchRow
        label="Ask for adults and kids"
        hint="When a guest says yes, they enter how many adults (including themselves) and kids (under 12) are coming."
        checked={askParty}
        onChange={onAskParty}
      />
      <SwitchRow label="Limit how many people a guest can bring" checked={limitOn} onChange={onLimitOn} />
      {limitOn && (
        <label className="field">
          Most people a guest can bring besides themselves
          <input type="number" inputMode="numeric" min={1} max={50} value={limit} onChange={(e) => onLimit(e.target.value)} style={{ maxWidth: '8rem' }} />
          <span className="small muted">Adults and kids together. Without the adults and kids option, guests enter one number.</span>
        </label>
      )}
    </div>
  );
}

/** Reads the limit field. Returns null when the limit is off, an error message for a bad number. */
export function parseLimit(on: boolean, text: string): { value: number | null; error?: string } {
  if (!on) return { value: null };
  const n = Number(text);
  if (!Number.isInteger(n) || n < 1 || n > 50) return { value: null, error: 'The most a guest can bring must be a whole number from 1 to 50.' };
  return { value: n };
}
