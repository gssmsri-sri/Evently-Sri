/** Largest file (not photo) the app accepts. */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
/** Largest photo a person may pick. The stored copy is re-encoded and much smaller. */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

/**
 * Re-encodes a photo as JPEG through a canvas. The browser draws only the pixels, so the copy
 * carries no EXIF or GPS data (MEM-2). Rotation is applied to the pixels, so the photo stays upright.
 * Very large photos are scaled down so the longest side is at most maxSide pixels.
 */
export async function stripImage(file: File, maxSide = 2048): Promise<{ blob: Blob; width: number; height: number }> {
  const isHeic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
  if (!file.type.startsWith('image/') && !isHeic) throw new Error('Only photos can be added here.');
  if (file.size > MAX_PHOTO_BYTES) throw new Error(`"${file.name}" is larger than 10 MB. Pick a smaller photo.`);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(
      isHeic
        ? `"${file.name}" is in HEIC format, which this browser cannot read. On an iPhone, use Settings > Camera > Formats > Most Compatible, or pick a JPEG or PNG.`
        : `"${file.name}" could not be read. Try a JPEG or PNG.`,
    );
  }

  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser could not process this photo.');
  // White behind the picture, so transparent PNGs do not turn black.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob) throw new Error(`"${file.name}" could not be saved. Try again.`);
  return { blob, width, height };
}

/** Human-readable size, for example "2.4 MB". */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
