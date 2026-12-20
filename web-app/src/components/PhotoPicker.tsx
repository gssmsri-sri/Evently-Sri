import { useEffect, useRef, useState } from 'react';

/** True on phones and tablets (a touch screen is the main pointer). */
function useTouchDevice(): boolean {
  const query = '(pointer: coarse)';
  const [touch, setTouch] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setTouch(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return touch;
}

/**
 * Buttons to add photos. On a phone: "Take photo" opens the camera and "From gallery" opens the photo
 * library (several at once). On a computer: one "Add photos" button. Picking hands the files to `onFiles`.
 */
export function PhotoPicker({
  onFiles, disabled, busy, multiple = true, compact = false,
}: {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  busy?: boolean;
  /** false: one photo at a time (for sharing a moment). */
  multiple?: boolean;
  compact?: boolean;
}) {
  const touch = useTouchDevice();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState('');
  const style = compact ? { minHeight: '2.25rem' } : undefined;

  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ''; // so the same photo can be picked again
    if (files.length) onFiles(files);
  };
  const off = disabled || busy;

  /** Opens the camera, unless the browser says camera access was blocked for this site. */
  const openCamera = async () => {
    setNotice('');
    try {
      // Not every browser supports asking about the camera; those just open the picker and ask there.
      const status = await navigator.permissions?.query({ name: 'camera' as PermissionName });
      if (status?.state === 'denied') {
        setNotice('Camera access is blocked for this site. Turn it on in your browser or phone settings, or choose From gallery instead.');
        return;
      }
    } catch {
      /* the permission check is not available here */
    }
    cameraRef.current?.click();
  };

  return (
    <>
      {/* The camera input takes one photo straight from the camera. */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={handle} style={{ display: 'none' }} aria-hidden tabIndex={-1} />
      <input ref={galleryRef} type="file" accept="image/*" multiple={multiple} onChange={handle} style={{ display: 'none' }} aria-hidden tabIndex={-1} />
      {touch ? (
        <>
          <button type="button" className="btn btn-primary" style={style} disabled={off} onClick={() => void openCamera()}>
            {busy ? 'Uploading…' : 'Take photo'}
          </button>
          <button type="button" className="btn btn-secondary" style={style} disabled={off} onClick={() => galleryRef.current?.click()}>
            From gallery
          </button>
        </>
      ) : (
        <button type="button" className="btn btn-primary" style={style} disabled={off} onClick={() => galleryRef.current?.click()}>
          {busy ? 'Uploading…' : multiple ? '+ Add photos' : 'Add a photo'}
        </button>
      )}
      {touch && (
        <p className="small muted" style={{ margin: 0, flexBasis: '100%' }}>
          Your phone may ask to use the camera or your photos. Tap Allow. If you say no, you can still pick photos you already have.
        </p>
      )}
      {notice && <p role="alert" className="field-error" style={{ margin: 0, flexBasis: '100%' }}>{notice}</p>}
    </>
  );
}
