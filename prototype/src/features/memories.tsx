import { useState, type ChangeEvent } from 'react';
import { useStore } from '../store/store';
import { notify, uid, userName } from '../store/actions';
import { can, findMember, hasGroupAccess } from '../store/rules';
import { Blocked, Button, Chip, Dialog, EmptyState, buttonClass } from '../components/ui';
import { MAX_PHOTOS, MAX_PHOTO_BYTES, downloadUrl, fmtDate, readPhoto } from '../components/util';
import { StorageMeter } from '../components/storage';
import { useEvent } from './event';
import type { Media } from '../types';

const fileName = (m: Media) => `photo-${m.id}.${m.src.startsWith('data:image/svg') ? 'svg' : 'jpg'}`;

export function Memories() {
  const { state, update, toast } = useStore();
  const { event, me, now } = useEvent();
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [viewId, setViewId] = useState<string>();
  const [busy, setBusy] = useState('');

  if (!hasGroupAccess(event, findMember(event, me))) return <Blocked text="Accept the invitation to see photos." />;

  const photos = state.media.filter((m) => m.eventId === event.id);
  const mayUpload = can(event, me, 'participate', now);
  const view = photos.find((p) => p.id === viewId);

  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length > MAX_PHOTOS) return toast(`Choose up to ${MAX_PHOTOS} photos at once.`);
    let failed = 0;
    for (const [i, file] of files.entries()) {
      setBusy(`Adding photo ${i + 1} of ${files.length}…`);
      try {
        if (file.size > MAX_PHOTO_BYTES) throw new Error('too large');
        const src = await readPhoto(file);
        update((d) => void d.media.push({ id: uid('p'), eventId: event.id, uploaderId: me, src, size: file.size, at: d.now }));
      } catch {
        failed++;
      }
    }
    setBusy('');
    if (failed) toast(`${failed} photo(s) not added. Use JPEG or PNG files under 20 MB.`);
  };

  const download = () => {
    photos.filter((p) => selected.includes(p.id)).forEach((p) => downloadUrl(p.src, fileName(p)));
    toast('Download started. Your browser may ask to allow several files.');
  };

  const remove = (id: string) => {
    const copy = photos.find((p) => p.id === id)!;
    setViewId(undefined);
    update((d) => void (d.media = d.media.filter((p) => p.id !== id)));
    toast('Photo removed.', () => update((d) => void d.media.push(copy)));
  };

  return (
    <div className="space-y-3 px-4">
      <StorageMeter eventId={event.id} />
      <div className="flex flex-wrap gap-2">
        {mayUpload && (
          <label className={`${buttonClass()} cursor-pointer focus-within:outline-2`}>
            Add photos
            <input type="file" accept="image/*" multiple className="sr-only" disabled={!!busy} onChange={upload} />
          </label>
        )}
        {photos.length > 0 && (
          <Button variant="secondary" onClick={() => { setSelecting(!selecting); setSelected([]); }}>
            {selecting ? 'Cancel' : 'Select'}
          </Button>
        )}
        {selecting && (
          <>
            <Button variant="secondary" onClick={() => setSelected(photos.map((p) => p.id))}>All</Button>
            <Button disabled={!selected.length} onClick={download}>Download ({selected.length})</Button>
          </>
        )}
      </div>
      {busy && <p role="status">{busy}</p>}
      {photos.length === 0 && <EmptyState text="Photos from your event will appear here." />}
      <ul className="grid grid-cols-3 gap-1">
        {photos.map((p) => {
          const on = selected.includes(p.id);
          return (
            <li key={p.id}>
              <button
                type="button"
                className={`relative block aspect-square w-full overflow-hidden rounded-lg ${on ? 'outline-4 outline-brand' : ''}`}
                aria-pressed={selecting ? on : undefined}
                onClick={() => (selecting ? setSelected(on ? selected.filter((x) => x !== p.id) : [...selected, p.id]) : setViewId(p.id))}
              >
                <img loading="lazy" src={p.src} alt={`Photo by ${userName(state, p.uploaderId)}`} className="size-full object-cover" />
                {on && <span className="absolute right-1 top-1"><Chip tone="green">✓ Selected</Chip></span>}
                {p.removalRequestedBy && can(event, me, 'moderate', now) && <span className="absolute bottom-1 left-1"><Chip tone="red">Removal asked</Chip></span>}
              </button>
            </li>
          );
        })}
      </ul>

      {view && (
        <Dialog title={`Photo by ${userName(state, view.uploaderId)}`} onClose={() => setViewId(undefined)}>
          <img src={view.src} alt="" className="max-h-[50vh] w-full object-contain" />
          <p className="text-sm text-muted">{fmtDate(view.at)}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => downloadUrl(view.src, fileName(view))}>Download</Button>
            {((view.uploaderId === me && mayUpload) || can(event, me, 'moderate', now)) && (
              <Button variant="danger" onClick={() => remove(view.id)}>Remove</Button>
            )}
            {view.uploaderId !== me && !can(event, me, 'moderate', now) && mayUpload && (
              <Button
                variant="secondary"
                disabled={!!view.removalRequestedBy}
                onClick={() =>
                  update((d) => {
                    d.media.find((p) => p.id === view.id)!.removalRequestedBy = me;
                    const admins = event.members.filter((m) => m.role === 'admin').map((m) => m.userId);
                    notify(d, admins, `${userName(d, me)} asked to remove a photo in ${event.title}.`, `/events/${event.id}/memories`);
                  })
                }
              >
                {view.removalRequestedBy ? 'Removal requested' : 'Ask to remove'}
              </Button>
            )}
            <Button variant="secondary" onClick={() => setViewId(undefined)}>Close</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
