export type UploadImageFormat = 'webp' | 'jpeg';

const IMAGE_EXTENSION_RE =
  /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|jfif|tiff?|svg)$/i;

let cachedWebpSupport: boolean | null = null;

/**
 * Feature-detects whether the current browser can encode `image/webp` via Canvas.
 * Safari / WebKit (including all iOS browsers) silently falls back to uncompressed
 * `image/png` when asked to encode WebP, inflating cropped photos 10x-30x.
 */
export function supportsWebpEncoding(): boolean {
  if (cachedWebpSupport !== null) {
    return cachedWebpSupport;
  }
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const dataUrl = canvas.toDataURL('image/webp');
    cachedWebpSupport = dataUrl.startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

/** @internal Exposed for unit tests only. */
export function resetWebpEncodingCache(): void {
  cachedWebpSupport = null;
}

export function getBestUploadImageFormat(): UploadImageFormat {
  return supportsWebpEncoding() ? 'webp' : 'jpeg';
}

export function mimeTypeToExtension(
  mimeType: string | undefined | null,
  fallback = 'jpg',
): string {
  const normalized = (mimeType || '').toLowerCase().split(';')[0].trim();
  switch (normalized) {
    case 'image/webp':
      return 'webp';
    case 'image/jpeg':
    case 'image/jpg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/avif':
      return 'avif';
    default:
      return fallback;
  }
}

/**
 * Checks whether a File is an image even when mobile pickers / file managers
 * report an empty `file.type` or `application/octet-stream`.
 */
export function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.toLowerCase().startsWith('image/')) {
    return true;
  }
  if (!file.type || file.type === 'application/octet-stream') {
    return IMAGE_EXTENSION_RE.test(file.name);
  }
  return false;
}

/**
 * Sanitizes a filename for Supabase Storage object keys:
 * strips diacritics (e.g. Spanish accents), removes path separators, and
 * replaces spaces/parentheses/non-ASCII characters with underscores.
 */
export function sanitizeStorageFileName(
  fileName: string,
  forcedExt?: string,
): string {
  const leaf = (fileName || 'image').split(/[\\/]/).pop() || 'image';
  const lastDot = leaf.lastIndexOf('.');
  const rawBase = lastDot > 0 ? leaf.slice(0, lastDot) : leaf;
  const rawExt = lastDot > 0 ? leaf.slice(lastDot + 1) : '';

  const cleanBase =
    rawBase
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 80) || 'image';

  const extSource = forcedExt ?? rawExt;
  const cleanExt =
    extSource
      .replace(/^\.+/, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase() || 'jpg';

  return `${cleanBase}.${cleanExt}`;
}

function loadImageElement(
  source: Blob,
  timeoutMs = 8000,
): Promise<{ img: HTMLImageElement; revoke: () => void }> {
  const objectUrl = URL.createObjectURL(source);
  const revoke = () => {
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {
      // ignore
    }
  };

  return new Promise((resolve, reject) => {
    const img = new Image();
    const timeout = setTimeout(() => {
      revoke();
      reject(new Error('Image load timeout'));
    }, timeoutMs);
    img.onload = () => {
      clearTimeout(timeout);
      resolve({ img, revoke });
    };
    img.onerror = (err) => {
      clearTimeout(timeout);
      revoke();
      reject(err);
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function isBrowserCanvasAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof Image !== 'undefined' &&
    typeof URL?.createObjectURL === 'function' &&
    !(
      typeof navigator !== 'undefined' &&
      /jsdom/i.test(navigator.userAgent) &&
      typeof HTMLImageElement !== 'undefined' &&
      window.Image === HTMLImageElement
    )
  );
}

/**
 * Pre-downscales very high-resolution smartphone photos (e.g. 48MP / 50MP)
 * before passing them to `ngx-image-cropper`, preventing iOS Safari from
 * exceeding its 16.7 MP canvas memory limit (4096×4096) and avoiding slow
 * main-thread Hermite resizing on full-resolution canvases.
 */
export async function downscaleImageIfNeeded(
  file: File,
  maxDimension = 3072,
  quality = 0.92,
): Promise<File> {
  if (!isBrowserCanvasAvailable()) {
    return file;
  }

  let revoke: (() => void) | null = null;
  try {
    const loaded = await loadImageElement(file);
    revoke = loaded.revoke;
    const { img } = loaded;

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height || Math.max(width, height) <= maxDimension) {
      return file;
    }

    const scale = maxDimension / Math.max(width, height);
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return file;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const format = getBestUploadImageFormat();
    const mimeType = `image/${format}`;
    let blob = await canvasToBlob(canvas, mimeType, quality);
    if (blob && format === 'webp' && blob.type && blob.type !== 'image/webp') {
      blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    }
    if (!blob) {
      return file;
    }

    const finalMime = blob.type || mimeType;
    const finalExt = mimeTypeToExtension(
      finalMime,
      format === 'webp' ? 'webp' : 'jpg',
    );
    const safeName = sanitizeStorageFileName(file.name, finalExt);
    return new File([blob], safeName, { type: finalMime });
  } catch {
    return file;
  } finally {
    revoke?.();
  }
}

/**
 * Re-compresses a Blob when it exceeds `maxBytes`, stepping down quality
 * (and scaling down once if necessary) using a browser-supported lossy format.
 */
export async function compressBlobToMaxSize(
  blob: Blob,
  maxBytes: number,
  preferredFormat?: UploadImageFormat,
): Promise<Blob> {
  if (maxBytes <= 0 || blob.size <= maxBytes || !isBrowserCanvasAvailable()) {
    return blob;
  }

  const format = preferredFormat ?? getBestUploadImageFormat();
  const mimeType = `image/${format}`;

  let revoke: (() => void) | null = null;
  try {
    const loaded = await loadImageElement(blob);
    revoke = loaded.revoke;
    const { img } = loaded;

    const origWidth = img.naturalWidth || img.width;
    const origHeight = img.naturalHeight || img.height;
    if (!origWidth || !origHeight) {
      return blob;
    }

    const attempts: { scale: number; quality: number }[] = [
      { scale: 1, quality: 0.75 },
      { scale: 1, quality: 0.6 },
      { scale: 0.75, quality: 0.6 },
      { scale: 0.6, quality: 0.5 },
    ];

    let smallest = blob;
    for (const { scale, quality } of attempts) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(origWidth * scale));
      canvas.height = Math.max(1, Math.round(origHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) break;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      let candidate = await canvasToBlob(canvas, mimeType, quality);
      if (
        candidate &&
        format === 'webp' &&
        candidate.type &&
        candidate.type !== 'image/webp'
      ) {
        candidate = await canvasToBlob(canvas, 'image/jpeg', quality);
      }
      if (candidate && candidate.size < smallest.size) {
        smallest = candidate;
      }
      if (smallest.size <= maxBytes) {
        return smallest;
      }
    }

    return smallest;
  } catch {
    return blob;
  } finally {
    revoke?.();
  }
}
