import { useStore } from '../store/store';
import { STORAGE_QUOTA, storageUsed } from '../store/rules';
import { fmtSize } from './util';

export function StorageMeter({ eventId }: { eventId: string }) {
  const { state } = useStore();
  const used = storageUsed(state, eventId);
  return (
    <div>
      <progress className="h-2 w-full accent-brand" aria-label="Storage used" value={used} max={STORAGE_QUOTA} />
      <p className="text-sm text-muted">
        {fmtSize(used)} of 2 GB used by photos and files{used > STORAGE_QUOTA * 0.8 && '. Storage is almost full.'}
      </p>
    </div>
  );
}
