import { ReplyPrompt } from '../../components/ReplyPrompt';
import { useParams } from 'react-router-dom';
import { formatDay } from '../../lib/model';
import { useWorkspace } from '../../lib/workspace';
import { NotFoundInline } from '../NotFoundPage';
import { StorageMeter } from '../../components/StorageMeter';
import { useUploadQueue } from '../../lib/uploads';
import { Icon } from '../../components/Icon';
import { EmptyState } from '../../components/EmptyState';

/** S13: shared files for the event, with name, size, uploader and date. Admins only. */
export default function FilesPage() {
  const { id = '' } = useParams();
  const { eventById, files, profileById, myRole, uploadFile, fileUrl, myMemberId, canContribute } = useWorkspace();
  const queue = useUploadQueue((file) => uploadFile(id, file), 'file');
  const event = eventById(id);
  if (!event) return <NotFoundInline />;
  if (myRole(id) !== 'admin') {
    return (
      <section className="card stack">
        <h2>Only admins can open Files</h2>
        <p className="muted">Ask an event admin if you need a file from this event.</p>
      </section>
    );
  }
  const list = files.filter((f) => f.eventId === id);

  const upload = (picked: FileList | null) => {
    if (!picked || picked.length === 0) return;
    void queue.run(Array.from(picked));
  };

  const open = async (storagePath: string) => {
    const url = await fileUrl(storagePath);
    if (url) window.open(url, '_blank', 'noopener');
    else queue.setNote('That file could not be opened. Try again in a moment.');
  };

  return (
    <div className="stack">
      <div className="section-title">
        <h2>Files</h2>
        <label className="btn btn-primary" style={{ minHeight: '2.25rem', cursor: queue.uploading ? 'wait' : 'pointer' }}>
          {queue.uploading ? 'Uploading…' : 'Upload'}
          <input
            type="file"
            multiple
            disabled={queue.uploading || !myMemberId(id) || !canContribute(id)}
            className="sr-only"
            aria-label="Upload files"
            onChange={(e) => {
              void upload(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      <ReplyPrompt eventId={id} what="upload files" />

      {event && <StorageMeter event={event} />}
      {queue.note && <p role="status" className="small muted">{queue.note}</p>}
      {queue.failed.length > 0 && !queue.uploading && (
        <button type="button" className="btn btn-secondary" style={{ justifySelf: 'start' }} onClick={() => void queue.retry()}>
          Retry {queue.failed.length} failed file(s)
        </button>
      )}

      {list.length === 0 ? (
        <EmptyState icon="folder" tint="peach" title="No files yet" text="Upload menus, bookings or tickets to share them here." />
      ) : (
        <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 420 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--muted)', fontSize: '0.875rem' }}>
                <th scope="col" style={{ padding: '0.75rem 1rem' }}>Name</th>
                <th scope="col">Size</th>
                <th scope="col">Uploaded by</th>
                <th scope="col">Date</th>
                <th scope="col"><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((f) => (
                <tr key={f.id} style={{ borderTop: '1px solid var(--line)' }}>
                  <td style={{ padding: '0.75rem 1rem', fontWeight: 600, overflowWrap: 'anywhere' }}><span className="icon-text"><Icon name="file" /> {f.name}</span></td>
                  <td>{f.size}</td>
                  <td>{profileById(f.uploaderId)?.displayName}</td>
                  <td>{formatDay(f.date)}</td>
                  <td>
                    <button type="button" className="btn btn-secondary" style={{ minHeight: '2rem' }} onClick={() => void open(f.storagePath)}>
                      Open
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
