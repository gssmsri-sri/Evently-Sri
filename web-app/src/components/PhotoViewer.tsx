import { useEffect, useRef, type CSSProperties } from 'react';
import { Icon } from './Icon';

export interface ViewerItem {
  id: string;
  url?: string;
  uploader: string;
  at: string;
}

interface Props {
  items: ViewerItem[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
}

/** Full-screen gallery for event photos. Arrow keys and the buttons move between photos; Escape closes. */
export function PhotoViewer({ items, index, onIndex, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const item = items[index];
  const last = items.length - 1;

  // Keep the latest values here, so the key listener below is set up once, when the viewer opens.
  const latest = useRef({ index, last, onIndex, onClose });
  latest.current = { index, last, onIndex, onClose };

  useEffect(() => {
    closeRef.current?.focus();
    const go = (to: number) => {
      const { last: max, onIndex: move } = latest.current;
      if (to >= 0 && to <= max) move(to);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') latest.current.onClose();
      else if (e.key === 'ArrowLeft') go(latest.current.index - 1);
      else if (e.key === 'ArrowRight') go(latest.current.index + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (to: number) => {
    if (to >= 0 && to <= last) onIndex(to);
  };

  if (!item) return null;

  const button: CSSProperties = {
    background: 'rgba(255,255,255,0.15)', color: '#fff', border: 0, borderRadius: '999px',
    minWidth: '2.75rem', minHeight: '2.75rem', fontSize: '1.25rem', cursor: 'pointer',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      style={{
        position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.92)', color: '#fff',
        display: 'grid', gridTemplateRows: 'auto 1fr', padding: '0.75rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'space-between' }}>
        <span className="small">
          {index + 1} of {items.length} · {item.uploader} · {new Date(item.at).toLocaleDateString()}
        </span>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close photo viewer" style={button}><Icon name="x" /></button>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', minHeight: 0 }}>
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous photo" style={{ ...button, opacity: index === 0 ? 0.3 : 1 }}>
          ‹
        </button>
        <div style={{ flex: 1, height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 0 }}>
          {item.url ? (
            <img
              key={item.id}
              src={item.url}
              alt={`Photo ${index + 1} of ${items.length}, by ${item.uploader}`}
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
            />
          ) : (
            <p role="status">Loading photo…</p>
          )}
        </div>
        <button type="button" onClick={() => go(index + 1)} disabled={index === last} aria-label="Next photo" style={{ ...button, opacity: index === last ? 0.3 : 1 }}>
          ›
        </button>
      </div>

    </div>
  );
}
