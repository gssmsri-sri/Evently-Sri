import { useState } from 'react';
import { useWorkspace } from '../lib/workspace';

/** "I'll do it": takes an open task. The database lets only the first person have it. */
export function ClaimButton({ taskId }: { taskId: string }) {
  const { claimTask } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const claim = async () => {
    setBusy(true);
    setError('');
    const err = await claimTask(taskId);
    setBusy(false);
    if (err) setError(err);
  };
  return (
    <span style={{ display: 'grid', gap: '0.25rem', justifyItems: 'start' }}>
      <button type="button" className="btn btn-primary" style={{ minHeight: '2.25rem' }} disabled={busy} onClick={() => void claim()}>
        {busy ? 'Taking…' : "I'll do it"}
      </button>
      {error && <span className="field-error" role="alert">{error}</span>}
    </span>
  );
}
