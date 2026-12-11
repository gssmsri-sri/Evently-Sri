import { useState } from 'react';

export interface FailedUpload {
  file: File;
  error: string;
}

/**
 * Uploads a list of files one at a time. Files that fail are kept, so the person can retry
 * only those (item 7c). A thrown error counts as a failure for that file, and the rest continue.
 */
export function useUploadQueue(uploadOne: (file: File) => Promise<string | null>, noun: string) {
  const [uploading, setUploading] = useState(false);
  const [failed, setFailed] = useState<FailedUpload[]>([]);
  const [note, setNote] = useState('');

  const run = async (files: File[]) => {
    if (files.length === 0) return;
    setUploading(true);
    setNote('');
    const bad: FailedUpload[] = [];
    for (let i = 0; i < files.length; i++) {
      setNote(`Uploading ${i + 1} of ${files.length}…`);
      try {
        const err = await uploadOne(files[i]);
        if (err) bad.push({ file: files[i], error: err });
      } catch (e) {
        bad.push({ file: files[i], error: e instanceof Error ? e.message : 'Upload failed.' });
      }
    }
    setFailed(bad);
    setUploading(false);
    const added = files.length - bad.length;
    setNote(
      bad.length
        ? `${added} ${noun}(s) added, ${bad.length} failed: ${bad.map((b) => `${b.file.name} (${b.error})`).join('; ')}`
        : `${added} ${noun}(s) added.`,
    );
  };

  const retry = () => run(failed.map((f) => f.file));
  return { uploading, failed, note, setNote, run, retry };
}
