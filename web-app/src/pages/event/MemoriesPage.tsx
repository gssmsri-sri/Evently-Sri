import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useWorkspace } from '../../lib/workspace';
import { NotFoundInline } from '../NotFoundPage';
import { PhotoViewer } from '../../components/PhotoViewer';
import { StorageMeter } from '../../components/StorageMeter';
import { useUploadQueue } from '../../lib/uploads';
import { ReplyPrompt } from '../../components/ReplyPrompt';
import { PhotoPicker } from '../../components/PhotoPicker';
import { Icon } from '../../components/Icon';
import { EmptyState } from '../../components/EmptyState';

/** S12: photo grid with uploader and multi-select. Photos are stored with their location data removed. */
export default function MemoriesPage() {
  const { id = '' } = useParams();
  const { eventById, photos, profileById, uploadPhoto, fileUrl, myMemberId, canContribute } = useWorkspace();
  const event = eventById(id);
  const [selected, setSelected] = useState<string[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const queue = useUploadQueue((file) => uploadPhoto(id, file), 'photo');
  const [viewIndex, setViewIndex] = useState<number | null>(null);
  const list = photos.filter((p) => p.eventId === id);
  const listKey = list.map((p) => p.id).join(',');

  // Each photo is shown through a link that works for an hour. Fetch the links we do not have yet.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const p of list) {
        if (urls[p.id] || cancelled) continue;
        const url = await fileUrl(p.storagePath);
        if (url && !cancelled) setUrls((u) => ({ ...u, [p.id]: url }));
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey]);

  if (!event) return <NotFoundInline />;

  const toggle = (pid: string) => setSelected((s) => (s.includes(pid) ? s.filter((x) => x !== pid) : [...s, pid]));

  const download = async () => {
    const picked = list.filter((p) => selected.includes(p.id));
    for (const p of picked) {
      const url = urls[p.id] ?? (await fileUrl(p.storagePath));
      if (!url) continue;
      const blob = await (await fetch(url)).blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${event.title.replace(/[^a-z0-9]+/gi, '-')}-${p.id.slice(0, 8)}.jpg`;
      link.click();
      URL.revokeObjectURL(link.href);
    }
    setNote(`${picked.length} photo(s) downloaded.`);
  };

  return (
    <div className="stack">
      <div className="stack" style={{ gap: '0.75rem' }}>
        <h2>{list.length} {list.length === 1 ? 'photo' : 'photos'}</h2>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <PhotoPicker compact busy={queue.uploading} disabled={!myMemberId(id) || !canContribute(id)} onFiles={(files) => void queue.run(files)} />
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: '2.25rem' }}
            disabled={selected.length === 0}
            onClick={() => void download()}
          >
            Download selected ({selected.length})
          </button>
        </div>
      </div>

      <ReplyPrompt eventId={id} what="add photos" />
      {event && <StorageMeter event={event} />}
      {queue.items.length > 0 && (
        <section className="card stack" aria-label="Uploads" style={{ padding: '0.75rem 1rem' }}>
          <p className="small" role="status">
            {queue.uploading ? `Uploading ${Math.min(queue.done + 1, queue.total)} of ${queue.total}. Keep this page open.` : `Finished ${queue.done} of ${queue.total}.`}
          </p>
          <div role="progressbar" aria-label="Upload progress" aria-valuemin={0} aria-valuemax={queue.total} aria-valuenow={queue.done}
            style={{ height: '0.5rem', borderRadius: '999px', background: 'var(--soft)', overflow: 'hidden' }}>
            <div style={{ width: `${queue.total ? (queue.done / queue.total) * 100 : 0}%`, height: '100%', background: 'var(--brand)', transition: 'width 0.2s' }} />
          </div>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {queue.items.map((it) => (
              <li key={it.id} title={it.error ? `${it.name}: ${it.error}` : it.name} style={{ position: 'relative', width: '3.5rem', height: '3.5rem', borderRadius: '0.5rem', overflow: 'hidden', background: 'var(--soft)', outline: it.status === 'failed' ? '2px solid var(--danger)' : 'none' }}>
                {it.preview && <img src={it.preview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: it.status === 'done' ? 1 : 0.55 }} />}
                <span aria-label={it.status} style={{ position: 'absolute', right: 2, bottom: 2, fontSize: '0.75rem', background: '#fff', borderRadius: '999px', padding: '0 0.25rem' }}>
                  {it.status === 'done' ? <Icon name="check" /> : it.status === 'failed' ? <Icon name="alert" /> : it.status === 'uploading' ? '…' : ''}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {queue.note && <p role="status" className="small muted">{queue.note}</p>}
      {queue.failed.length > 0 && !queue.uploading && (
        <button type="button" className="btn btn-secondary" style={{ justifySelf: 'start' }} onClick={() => void queue.retry()}>
          Retry {queue.failed.length} failed photo(s)
        </button>
      )}
      {note && <p role="status" className="small muted">{note}</p>}

      {list.length === 0 ? (
        <EmptyState icon="image" tint="sky" title="No memories yet" text="Photos from your event will appear here." />
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(9rem, 1fr))', gap: '0.75rem' }}>
          {list.map((p, i) => {
            const on = selected.includes(p.id);
            return (
              <li key={p.id} style={{ position: 'relative' }}>
                <button
                  type="button"
                  aria-label={`Open photo by ${profileById(p.uploaderId)?.displayName ?? 'a guest'}`}
                  onClick={() => setViewIndex(i)}
                  style={{
                    width: '100%', padding: 0, border: '1px solid var(--line)', display: 'block',
                    borderRadius: 'var(--radius-md)', overflow: 'hidden', background: 'var(--card)', cursor: 'zoom-in', textAlign: 'left',
                  }}
                >
                  <span style={{ display: 'block', aspectRatio: '1', background: `linear-gradient(135deg, ${p.tint}, #fff)` }}>
                    {urls[p.id] && (
                      <img src={urls[p.id]} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    )}
                  </span>
                  <span style={{ display: 'block', padding: '0.5rem' }}>
                    <span className="small muted">{profileById(p.uploaderId)?.displayName.split(' ')[0]}</span>
                  </span>
                </button>
                <label
                  style={{
                    position: 'absolute', top: '0.5rem', left: '0.5rem', background: '#fff', borderRadius: 'var(--radius-sm)',
                    padding: '0.25rem 0.4rem', display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.8rem',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.25)', cursor: 'pointer', outline: on ? '2px solid var(--brand)' : 'none',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggle(p.id)}
                    aria-label={`Select photo ${i + 1} for download`}
                    style={{ width: '1.1rem', height: '1.1rem' }}
                  />
                  Select
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {viewIndex !== null && list[viewIndex] && (
        <PhotoViewer
          items={list.map((p) => ({
            id: p.id,
            url: urls[p.id],
            uploader: profileById(p.uploaderId)?.displayName ?? 'A guest',
            at: p.at,
          }))}
          index={viewIndex}
          onIndex={setViewIndex}
          onClose={() => setViewIndex(null)}
        />
      )}
    </div>
  );
}
