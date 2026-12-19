import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  compressBlobToMaxSize,
  downscaleImageIfNeeded,
  getBestUploadImageFormat,
  isSupportedImageFile,
  mimeTypeToExtension,
  resetWebpEncodingCache,
  sanitizeStorageFileName,
  supportsWebpEncoding,
} from './image-upload.utils';

describe('image-upload.utils', () => {
  afterEach(() => {
    resetWebpEncodingCache();
    vi.restoreAllMocks();
  });

  describe('supportsWebpEncoding & getBestUploadImageFormat', () => {
    it('returns webp when canvas encodes image/webp', () => {
      const origCreate = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
        const el = origCreate(tag);
        if (tag === 'canvas') {
          (el as HTMLCanvasElement).toDataURL = vi
            .fn()
            .mockReturnValue('data:image/webp;base64,UklGRh4AAABXRUJQ');
        }
        return el;
      });

      expect(supportsWebpEncoding()).toBe(true);
      expect(getBestUploadImageFormat()).toBe('webp');
    });

    it('falls back to jpeg when Safari/WebKit returns image/png for webp', () => {
      const origCreate = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
        const el = origCreate(tag);
        if (tag === 'canvas') {
          (el as HTMLCanvasElement).toDataURL = vi
            .fn()
            .mockReturnValue('data:image/png;base64,iVBORw0KGgo=');
        }
        return el;
      });

      expect(supportsWebpEncoding()).toBe(false);
      expect(getBestUploadImageFormat()).toBe('jpeg');
    });
  });

  describe('mimeTypeToExtension', () => {
    it('maps common image MIME types accurately', () => {
      expect(mimeTypeToExtension('image/webp')).toBe('webp');
      expect(mimeTypeToExtension('image/jpeg')).toBe('jpg');
      expect(mimeTypeToExtension('image/png')).toBe('png');
      expect(mimeTypeToExtension('image/avif')).toBe('avif');
      expect(mimeTypeToExtension('')).toBe('jpg');
      expect(mimeTypeToExtension('application/octet-stream', 'webp')).toBe(
        'webp',
      );
    });
  });

  describe('isSupportedImageFile', () => {
    it('accepts standard image MIME types', () => {
      expect(
        isSupportedImageFile(new File(['x'], 'a.jpg', { type: 'image/jpeg' })),
      ).toBe(true);
      expect(
        isSupportedImageFile(new File(['x'], 'a.heif', { type: 'image/heif' })),
      ).toBe(true);
    });

    it('accepts image files whose picker omitted file.type', () => {
      expect(isSupportedImageFile(new File(['x'], 'IMG_1234.JPG'))).toBe(true);
      expect(isSupportedImageFile(new File(['x'], 'photo.heic'))).toBe(true);
      expect(
        isSupportedImageFile(
          new File(['x'], 'photo.webp', { type: 'application/octet-stream' }),
        ),
      ).toBe(true);
    });

    it('rejects non-image files', () => {
      expect(
        isSupportedImageFile(
          new File(['x'], 'doc.pdf', { type: 'application/pdf' }),
        ),
      ).toBe(false);
      expect(isSupportedImageFile(new File(['x'], 'notes.txt'))).toBe(false);
    });
  });

  describe('sanitizeStorageFileName', () => {
    it('strips Spanish accents, spaces, and parentheses for Supabase Storage keys', () => {
      expect(sanitizeStorageFileName('Foto vía España (1).JPG', 'webp')).toBe(
        'Foto_via_Espana_1.webp',
      );
      expect(
        sanitizeStorageFileName('Captura de pantalla 2026-05-01.png', 'jpg'),
      ).toBe('Captura_de_pantalla_2026-05-01.jpg');
    });

    it('preserves clean extension when forcedExt is omitted', () => {
      expect(sanitizeStorageFileName('peña_cañón.PNG')).toBe('pena_canon.png');
    });

    it('handles empty or symbol-only names gracefully', () => {
      expect(sanitizeStorageFileName('   .jpg', 'webp')).toBe('image.webp');
      expect(sanitizeStorageFileName('', 'jpg')).toBe('image.jpg');
    });
  });

  describe('downscaleImageIfNeeded', () => {
    it('downscales oversized high-MP photos to stay within safe canvas bounds', async () => {
      const originalImage = window.Image;
      class HugeMockImage {
        onload: (() => void) | null = null;
        onerror: ((err: unknown) => void) | null = null;
        naturalWidth = 8064;
        naturalHeight = 6048;
        width = 8064;
        height = 6048;
        set src(_val: string) {
          setTimeout(() => this.onload?.(), 1);
        }
      }
      (window as unknown as { Image: unknown }).Image = HugeMockImage;

      const origCreate = document.createElement.bind(document);
      let drawnWidth = 0;
      let drawnHeight = 0;
      vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
        const el = origCreate(tag);
        if (tag === 'canvas') {
          const canvas = el as HTMLCanvasElement;
          canvas.toDataURL = vi
            .fn()
            .mockReturnValue('data:image/png;base64,iVBORw0KGgo=');
          canvas.getContext = vi.fn().mockReturnValue({
            imageSmoothingEnabled: true,
            imageSmoothingQuality: 'high',
            drawImage: (
              _img: unknown,
              _x: number,
              _y: number,
              w: number,
              h: number,
            ) => {
              drawnWidth = w;
              drawnHeight = h;
            },
          } as unknown as CanvasRenderingContext2D);
          canvas.toBlob = (cb: BlobCallback, type?: string) => {
            cb(new Blob(['resized'], { type: type || 'image/jpeg' }));
          };
        }
        return el;
      });

      try {
        const input = new File(['raw'], 'Foto vía (48MP).HEIC', {
          type: 'image/heic',
        });
        const output = await downscaleImageIfNeeded(input, 3072);
        expect(drawnWidth).toBe(3072);
        expect(drawnHeight).toBe(2304);
        expect(output.name).toBe('Foto_via_48MP.jpg');
        expect(output.type).toBe('image/jpeg');
      } finally {
        (window as unknown as { Image: unknown }).Image = originalImage;
      }
    });

    it('returns original file untouched when dimensions are already within limit', async () => {
      const originalImage = window.Image;
      class SmallMockImage {
        onload: (() => void) | null = null;
        onerror: ((err: unknown) => void) | null = null;
        naturalWidth = 1200;
        naturalHeight = 900;
        width = 1200;
        height = 900;
        set src(_val: string) {
          setTimeout(() => this.onload?.(), 1);
        }
      }
      (window as unknown as { Image: unknown }).Image = SmallMockImage;

      try {
        const input = new File(['raw'], 'small.jpg', { type: 'image/jpeg' });
        const output = await downscaleImageIfNeeded(input, 3072);
        expect(output).toBe(input);
      } finally {
        (window as unknown as { Image: unknown }).Image = originalImage;
      }
    });
  });

  describe('compressBlobToMaxSize', () => {
    it('re-compresses blobs exceeding maxBytes until under limit', async () => {
      const originalImage = window.Image;
      class MockImage {
        onload: (() => void) | null = null;
        onerror: ((err: unknown) => void) | null = null;
        naturalWidth = 1200;
        naturalHeight = 1500;
        width = 1200;
        height = 1500;
        set src(_val: string) {
          setTimeout(() => this.onload?.(), 1);
        }
      }
      (window as unknown as { Image: unknown }).Image = MockImage;

      const origCreate = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
        const el = origCreate(tag);
        if (tag === 'canvas') {
          const canvas = el as HTMLCanvasElement;
          canvas.getContext = vi.fn().mockReturnValue({
            imageSmoothingEnabled: true,
            imageSmoothingQuality: 'high',
            drawImage: vi.fn(),
          } as unknown as CanvasRenderingContext2D);
          canvas.toBlob = (
            cb: BlobCallback,
            type?: string,
            quality?: number,
          ) => {
            const size = (quality ?? 1) > 0.7 ? 200 : 50;
            cb(
              new Blob([new Uint8Array(size)], { type: type || 'image/jpeg' }),
            );
          };
        }
        return el;
      });

      try {
        const oversized = new Blob([new Uint8Array(500)], {
          type: 'image/png',
        });
        const compressed = await compressBlobToMaxSize(oversized, 100, 'jpeg');
        expect(compressed.size).toBe(50);
        expect(compressed.type).toBe('image/jpeg');
      } finally {
        (window as unknown as { Image: unknown }).Image = originalImage;
      }
    });
  });
});
