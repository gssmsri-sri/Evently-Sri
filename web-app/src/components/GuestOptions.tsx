/** The two reply options an event can ask for: adults and kids, and a limit on extra guests. */
export function GuestOptions({
  askParty, onAskParty, limitOn, onLimitOn, limit, onLimit,
}: {
  askParty: boolean; onAskParty: (v: boolean) => void;
  limitOn: boolean; onLimitOn: (v: boolean) => void;
  limit: string; onLimit: (v: string) => void;
}) {
  const row = { display: 'flex', gap: '0.75rem', alignItems: 'flex-start', minHeight: '2.75rem' } as const;
  const box = { width: '1.25rem', height: '1.25rem', marginTop: '0.125rem' } as const;
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
      <legend style={{ fontWeight: 600, marginBottom: '0.5rem' }}>Guests and their families</legend>
      <label style={row}>
        <input type="checkbox" checked={askParty} onChange={(e) => onAskParty(e.target.checked)} style={box} />
        <span>
          Ask for adults and kids
          <span className="small muted" style={{ display: 'block' }}>
            When a guest says yes, they enter how many adults (including themselves) and kids (under 12) are coming.
          </span>
        </span>
      </label>
      <label style={row}>
        <input type="checkbox" checked={limitOn} onChange={(e) => onLimitOn(e.target.checked)} style={box} />
        <span>Limit how many people a guest can bring</span>
      </label>
      {limitOn && (
        <label className="field" style={{ marginLeft: '2rem' }}>
          Most people a guest can bring besides themselves
          <input type="number" inputMode="numeric" min={1} max={50} value={limit} onChange={(e) => onLimit(e.target.value)} style={{ maxWidth: '8rem' }} />
          <span className="small muted">Adults and kids together. Without the adults and kids option, guests enter one number.</span>
        </label>
      )}
    </fieldset>
  );
}

/** Reads the limit field. Returns null when the limit is off, an error message for a bad number. */
export function parseLimit(on: boolean, text: string): { value: number | null; error?: string } {
  if (!on) return { value: null };
  const n = Number(text);
  if (!Number.isInteger(n) || n < 1 || n > 50) return { value: null, error: 'The most a guest can bring must be a whole number from 1 to 50.' };
  return { value: n };
}
