import { formatSize } from '../lib/media';
import { STORAGE_WARN_SHARE, storageShare } from '../lib/calendar';
import type { EventItem } from '../lib/model';

/** Shows how much of the event's storage is used, and warns organisers at 80% (MEM-6). */
export function StorageMeter({ event }: { event: Pick<EventItem, 'storageUsedBytes' | 'storageQuotaBytes'> }) {
  const quota = event.storageQuotaBytes ?? 0;
  if (quota <= 0) return null;
  const share = storageShare(event);
  const warn = share >= STORAGE_WARN_SHARE;
  const full = share >= 1;
  return (
    <section className="card stack" aria-label="Storage" style={{ padding: '0.75rem 1rem' }}>
      <p className="small">
        Storage: <strong>{formatSize(event.storageUsedBytes ?? 0)}</strong> of {formatSize(quota)} used
      </p>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-label="Storage used"
        style={{ height: '0.5rem', borderRadius: '999px', background: 'var(--soft)', overflow: 'hidden' }}>
        <div style={{ width: `${share * 100}%`, height: '100%', background: warn ? 'var(--amber, #b45309)' : 'var(--brand)' }} />
      </div>
      {warn && (
        <p role="status" className="field-error">
          {full ? 'Storage is full. New uploads will fail until files are removed.' : 'Storage is over 80% full. Remove old files or ask an admin to raise the limit.'}
        </p>
      )}
    </section>
  );
}
