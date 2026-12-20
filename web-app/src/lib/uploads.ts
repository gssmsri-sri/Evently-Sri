import { useEffect, useRef, useState } from 'react';

export interface FailedUpload {
  file: File;
  error: string;
}

/** One picked photo while it waits, uploads, or finishes. `preview` is a temporary local address for a thumbnail. */
export interface UploadItem {
  id: number;
  name: string;
  preview: string;
  status: 'waiting' | 'uploading' | 'done' | 'failed';
  error?: string;
}

/** How many photos upload at the same time. Three is a good balance on phone connections. */
const PARALLEL = 3;

/**
 * Uploads a list of files, a few at a time. Files that fail are kept, so the person can retry
 * only those. A thrown error counts as a failure for that file, and the rest continue.
 * While uploading, the browser warns before the page is closed.
 */
export function useUploadQueue(uploadOne: (file: File) => Promise<string | null>, noun: string) {
  const [uploading, setUploading] = useState(false);
  const [failed, setFailed] = useState<FailedUpload[]>([]);
  const [note, setNote] = useState('');
  const [items, setItems] = useState<UploadItem[]>([]);
  const nextId = useRef(1);
  const previews = useRef<string[]>([]);

  // Warn before closing or reloading the page in the middle of an upload.
  useEffect(() => {
    if (!uploading) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [uploading]);

  // Free the thumbnail addresses when the page is left.
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const run = async (files: File[]) => {
    if (files.length === 0) return;
    previews.current.forEach((u) => URL.revokeObjectURL(u));
    previews.current = [];
    setUploading(true);
    setNote('');
    setFailed([]);

    const list: UploadItem[] = files.map((f) => {
      const preview = f.type.startsWith('image/') ? URL.createObjectURL(f) : '';
      if (preview) previews.current.push(preview);
      return { id: nextId.current++, name: f.name, preview, status: 'waiting' };
    });
    setItems(list);
    const patch = (id: number, p: Partial<UploadItem>) => setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...p } : i)));

    const bad: FailedUpload[] = [];
    let cursor = 0;
    const worker = async () => {
      while (cursor < files.length) {
        const i = cursor++;
        patch(list[i].id, { status: 'uploading' });
        try {
          const err = await uploadOne(files[i]);
          if (err) {
            bad.push({ file: files[i], error: err });
            patch(list[i].id, { status: 'failed', error: err });
          } else {
            patch(list[i].id, { status: 'done' });
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'Upload failed.';
          bad.push({ file: files[i], error: msg });
          patch(list[i].id, { status: 'failed', error: msg });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, files.length) }, worker));

    setFailed(bad);
    setUploading(false);
    const added = files.length - bad.length;
    setNote(
      bad.length
        ? `${added} ${noun}(s) added, ${bad.length} failed. ${bad.map((b) => `${b.file.name}: ${b.error}`).join(' ')}`
        : `${added} ${noun}(s) added.`,
    );
    // Successful thumbnails disappear after a moment; failed ones stay until retried.
    if (bad.length === 0) setTimeout(() => setItems([]), 2500);
  };

  const retry = () => run(failed.map((f) => f.file));
  const done = items.filter((i) => i.status === 'done' || i.status === 'failed').length;
  return { uploading, failed, note, setNote, run, retry, items, done, total: items.length };
}
