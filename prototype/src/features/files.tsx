import { useState, type ChangeEvent } from 'react';
import { useStore } from '../store/store';
import { uid, userName } from '../store/actions';
import { can, findMember, hasGroupAccess } from '../store/rules';
import { Blocked, Button, Card, EmptyState, buttonClass } from '../components/ui';
import { StorageMeter } from '../components/storage';
import { MAX_PHOTO_BYTES as MAX_BYTES, downloadUrl, fmtDate, fmtSize } from '../components/util';
import { useEvent } from './event';
import type { FileItem } from '../types';

/** Larger files are listed without their content, to stay within browser storage. */
const KEEP_BYTES = 500 * 1024;

const readData = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export function Files() {
  const { state, update, toast } = useStore();
  const { event, me, now } = useEvent();
  const [busy, setBusy] = useState(false);

  if (!hasGroupAccess(event, findMember(event, me))) return <Blocked text="Accept the invitation to see files." />;

  const files = state.files.filter((f) => f.eventId === event.id).sort((a, b) => b.at.localeCompare(a.at));
  const mayUpload = can(event, me, 'participate', now);

  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    setBusy(true);
    const problems: string[] = [];
    for (const file of picked) {
      if (file.size > MAX_BYTES) {
        problems.push(`${file.name} is over 20 MB and was not added.`);
        continue;
      }
      try {
        const data = file.size <= KEEP_BYTES ? await readData(file) : undefined;
        update((d) => void d.files.push({ id: uid('f'), eventId: event.id, uploaderId: me, name: file.name, size: file.size, at: d.now, data }));
        if (!data) problems.push(`${file.name} is listed only. The prototype keeps content up to 500 KB.`);
      } catch {
        problems.push(`${file.name} could not be read. Try again.`);
      }
    }
    setBusy(false);
    if (problems.length) toast(problems.join(' '));
  };

  const remove = (file: FileItem) => {
    update((d) => void (d.files = d.files.filter((f) => f.id !== file.id)));
    toast('File removed.', () => update((d) => void d.files.push(file)));
  };

  return (
    <div className="space-y-3 px-4">
      <h2 className="text-lg font-bold">Files</h2>
      <StorageMeter eventId={event.id} />
      {mayUpload && (
        <label className={`${buttonClass()} cursor-pointer focus-within:outline-2`}>
          {busy ? 'Uploading…' : 'Upload'}
          <input type="file" multiple className="sr-only" disabled={busy} onChange={upload} />
        </label>
      )}
      {files.length === 0 && <EmptyState text="Documents for your event will appear here." />}
      <ul className="space-y-2">
        {files.map((f) => (
          <li key={f.id}>
            <Card className="space-y-2">
              <p className="break-all font-medium">📄 {f.name}</p>
              <p className="text-sm text-muted">{fmtSize(f.size)} · {userName(state, f.uploaderId)} · {fmtDate(f.at)}</p>
              <div className="flex flex-wrap items-center gap-2">
                {f.data ? (
                  <Button variant="secondary" aria-label={`Download ${f.name}`} onClick={() => downloadUrl(f.data!, f.name)}>Download</Button>
                ) : (
                  <span className="text-sm text-muted">Not available to download in the prototype.</span>
                )}
                {((f.uploaderId === me && mayUpload) || can(event, me, 'moderate', now)) && (
                  <Button variant="secondary" aria-label={`Remove ${f.name}`} onClick={() => remove(f)}>Remove</Button>
                )}
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
