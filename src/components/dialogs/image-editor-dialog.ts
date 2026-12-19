import {
  Component,
  Inject,
  inject,
  signal,
  ChangeDetectorRef,
} from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';

import { TuiButton, type TuiDialogContext, TuiIcon } from '@taiga-ui/core';
import { TuiSkeleton } from '@taiga-ui/kit';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';

import { TranslatePipe } from '@ngx-translate/core';

import {
  ImageCroppedEvent,
  ImageCropperComponent,
  ImageTransform,
} from 'ngx-image-cropper';

import { ToastService } from '../../services/toast.service';
import {
  type UnsavedChangesHandle,
  UnsavedChangesService,
} from '../../services/unsaved-changes.service';

import {
  compressBlobToMaxSize,
  downscaleImageIfNeeded,
  getBestUploadImageFormat,
  mimeTypeToExtension,
  sanitizeStorageFileName,
  type UploadImageFormat,
} from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';

export interface ImageEditorConfig {
  file?: File;
  imageUrl?: string;
  // Allowed aspect ratios for crop presets
  aspectRatios?: {
    titleKey: string;
    descriptionKey: string;
    ratio: number;
  }[];
  // If true, forces the first aspect ratio and might restrict UI
  forceAspectRatio?: boolean;
  // If false, allow free resizing by default
  maintainAspectRatio?: boolean;
  // If true, shows the 'Free' option in the UI
  allowFree?: boolean;
  // If provided, the output image will be resized to this width
  resizeToWidth?: number;
  // Output image quality (0-100), defaults to 92
  imageQuality?: number;
  // Maximum file size in bytes. If not provided, defaults to 5MB. Set to 0 for no limit.
  maxFileSize?: number;
}

@Component({
  selector: 'app-image-editor-dialog',
  imports: [
    ImageCropperComponent,
    TranslatePipe,
    TuiButton,
    TuiIcon,
    TuiSkeleton,
  ],
  template: `
    <div
      class="flex flex-col h-full overflow-hidden bg-(--tui-background-base) text-(--tui-text-primary)"
    >
      <!-- Top Toolbar (All Options) -->
      <div
        class="px-3 py-2 border-b border-(--tui-border-normal) bg-(--tui-background-base) shrink-0 z-50"
      >
        <div
          class="flex flex-wrap items-center justify-center gap-3 sm:gap-6 overflow-x-auto scrollbar-none"
        >
          <!-- Aspect Ratios -->
          @if (!forceAspectRatio) {
            <div
              class="flex items-center gap-1 p-1 rounded-xl bg-(--tui-background-neutral-1)"
            >
              @for (ratio of availableRatios; track ratio.ratio) {
                <button
                  tuiButton
                  size="s"
                  [appearance]="
                    maintainAspectRatio && aspectRatio === ratio.ratio
                      ? 'primary'
                      : 'flat'
                  "
                  (click)="setAspectRatio(ratio.ratio)"
                >
                  {{ ratio.titleKey }}
                </button>
              }
              @if (allowFree) {
                <button
                  tuiButton
                  size="s"
                  [appearance]="!maintainAspectRatio ? 'primary' : 'flat'"
                  (click)="toggleMaintainAspectRatio()"
                >
                  {{ 'free' | translate }}
                </button>
              }
            </div>
          }

          <!-- Image Operations -->
          <div class="flex items-center gap-3">
            <!-- Rotate -->
            <div
              class="flex items-center gap-1 p-1 rounded-xl bg-(--tui-background-neutral-1)"
            >
              <button
                tuiIconButton
                appearance="flat"
                size="s"
                (click)="rotateLeft()"
                [title]="'rotate' | translate"
                [attr.aria-label]="'rotate' | translate"
              >
                <tui-icon icon="@tui.rotate-ccw" />
              </button>
              <button
                tuiIconButton
                appearance="flat"
                size="s"
                (click)="rotateRight()"
                [title]="'rotate' | translate"
                [attr.aria-label]="'rotate' | translate"
              >
                <tui-icon icon="@tui.rotate-cw" />
              </button>
            </div>

            <!-- Flip -->
            <div
              class="flex items-center gap-1 p-1 rounded-xl bg-(--tui-background-neutral-1)"
            >
              <button
                tuiIconButton
                appearance="flat"
                size="s"
                (click)="flipHorizontal()"
                [title]="'flipX' | translate"
                [attr.aria-label]="'flipX' | translate"
              >
                <tui-icon icon="@tui.flip-horizontal" />
              </button>
              <button
                tuiIconButton
                appearance="flat"
                size="s"
                (click)="flipVertical()"
                [title]="'flipY' | translate"
                [attr.aria-label]="'flipY' | translate"
              >
                <tui-icon icon="@tui.flip-vertical" />
              </button>
            </div>

            <!-- Zoom -->
            <div
              class="flex items-center gap-1 p-1 rounded-xl bg-(--tui-background-neutral-1)"
            >
              <button
                tuiIconButton
                appearance="flat"
                size="s"
                (click)="zoomOut()"
                [title]="'zoomOut' | translate"
                [attr.aria-label]="'zoomOut' | translate"
              >
                <tui-icon icon="@tui.minus" />
              </button>
              <button
                tuiIconButton
                appearance="flat"
                size="s"
                (click)="zoomIn()"
                [title]="'zoomIn' | translate"
                [attr.aria-label]="'zoomIn' | translate"
              >
                <tui-icon icon="@tui.plus" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Main Cropper Area (Middle) -->
      <div
        class="flex-1 overflow-hidden relative bg-(--tui-background-neutral-1) flex items-center justify-center p-2"
      >
        <div
          class="flex items-center justify-center transition-opacity duration-300"
          [class.opacity-0]="!cropperVisible()"
        >
          <image-cropper
            class="max-w-full max-h-full"
            [imageChangedEvent]="imageChangedEvent"
            [imageFile]="imageFile()"
            [imageBase64]="imageBase64()"
            [maintainAspectRatio]="maintainAspectRatio"
            [aspectRatio]="aspectRatio"
            [resizeToWidth]="resizeToWidth || undefined"
            [cropperMinWidth]="128"
            [roundCropper]="false"
            [canvasRotation]="canvasRotation"
            [transform]="transform"
            [alignImage]="'center'"
            [imageQuality]="imageQuality"
            [format]="outputFormat"
            [checkImageType]="false"
            (imageCropped)="imageCropped($event)"
            (cropperReady)="cropperReady()"
            (loadImageFailed)="loadImageFailed()"
          ></image-cropper>
        </div>

        @if (!cropperVisible()) {
          <div
            [tuiSkeleton]="true"
            class="absolute inset-4 rounded-2xl z-10"
            aria-busy="true"
          ></div>
        }
      </div>

      <!-- Bottom Actions (Footer) -->
      <div
        class="shrink-0 border-t bg-(--tui-background-base) z-20 flex flex-col"
        style="border-color: var(--tui-border-normal)"
      >
        <div
          class="px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex justify-between items-center"
        >
          <button
            tuiButton
            appearance="flat"
            size="m"
            (click)="close()"
            type="button"
          >
            {{ 'cancel' | translate }}
          </button>
          <button
            tuiButton
            appearance="primary"
            size="m"
            [disabled]="loading() || !cropperVisible() || !croppedImageBlob()"
            (click)="save()"
          >
            {{ 'save' | translate }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        position: fixed;
        top: 0;
        left: 0;
        width: 100dvw;
        height: 100dvh;
        max-height: 100dvh;
        overflow: hidden;
        z-index: 10000;
        font-family: 'Inter', 'Manrope', sans-serif;
      }

      .scrollbar-none::-webkit-scrollbar {
        display: none;
      }
      .scrollbar-none {
        -ms-overflow-style: none;
        scrollbar-width: none;
      }

      ::ng-deep .ngx-ic-cropper {
        border: 1px solid rgba(255, 255, 255, 0.2);
        box-shadow: 0 0 40px rgba(0, 0, 0, 0.5);
      }

      ::ng-deep .ngx-ic-source-image {
        max-height: calc(100dvh - 140px) !important;
      }
    `,
  ],
})
export class ImageEditorDialogComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly toast = inject(ToastService);
  private readonly unsavedChanges = inject(UnsavedChangesService);
  private readonly unsavedGuard: UnsavedChangesHandle;

  imageChangedEvent: Event | null = null;
  imageFile = signal<File | undefined>(undefined);
  imageBase64 = signal<string | undefined>(undefined);
  croppedImage: SafeUrl = '';
  cropperVisible = signal(false);
  loading = signal(false);
  readonly outputFormat: UploadImageFormat;

  // Cropper settings
  maintainAspectRatio = true;
  aspectRatio = 4 / 5;
  canvasRotation = 0;
  transform: ImageTransform = {
    scale: 1,
    flipH: false,
    flipV: false,
  };

  protected readonly croppedImageBlob = signal<Blob | null>(null);

  availableRatios: { titleKey: string; ratio: number }[] = [
    { titleKey: '1:1', ratio: 1 },
    { titleKey: '4:5', ratio: 4 / 5 },
    { titleKey: '16:9', ratio: 16 / 9 },
  ];

  forceAspectRatio = false;
  allowFree = true;
  resizeToWidth = 0;
  imageQuality = 100;

  constructor(
    @Inject(POLYMORPHEUS_CONTEXT)
    private readonly context: TuiDialogContext<File | null, ImageEditorConfig>,
    @Inject(IS_BROWSER) private readonly isBrowser: boolean,
    private readonly cdr: ChangeDetectorRef,
  ) {
    this.outputFormat = this.isBrowser ? getBestUploadImageFormat() : 'webp';
    this.unsavedGuard = this.unsavedChanges.register(
      () =>
        this.canvasRotation !== 0 ||
        this.transform.scale !== 1 ||
        !!this.transform.flipH ||
        !!this.transform.flipV ||
        Boolean(this.imageChangedEvent),
      { dialogContext: this.context },
    );
    const data = this.context.data;
    this.forceAspectRatio = !!data.forceAspectRatio;
    this.allowFree = data.allowFree !== undefined ? data.allowFree : true;
    this.resizeToWidth =
      data.resizeToWidth !== undefined ? data.resizeToWidth : 0;
    this.imageQuality =
      data.imageQuality !== undefined ? data.imageQuality : 100;
    this.maintainAspectRatio =
      data.maintainAspectRatio !== undefined ? data.maintainAspectRatio : true;

    if (data.aspectRatios && data.aspectRatios.length > 0) {
      this.availableRatios = data.aspectRatios.map((r) => ({
        titleKey: r.titleKey,
        ratio: r.ratio,
      }));
      this.aspectRatio = this.availableRatios[0].ratio;
    }

    if (data.file) {
      void this.prepareInputFile(data.file);
    } else if (data.imageUrl && this.isBrowser) {
      this.loadFromUrl(data.imageUrl);
    } else {
      this.cropperVisible.set(true);
    }
  }

  private async prepareInputFile(file: File): Promise<void> {
    if (!this.isBrowser) {
      this.imageFile.set(file);
      return;
    }
    const prepared = await downscaleImageIfNeeded(file);
    this.imageFile.set(prepared);
  }

  private async loadFromUrl(url: string): Promise<void> {
    try {
      this.croppedImage = this.sanitizer.bypassSecurityTrustUrl(url);

      const response = await fetch(url);
      if (!response.ok) throw new Error('Network response was not ok');

      const blob = await response.blob();
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        this.imageBase64.set(base64);
        this.cropperVisible.set(true);
        this.cdr.detectChanges();
      };
      reader.readAsDataURL(blob);
    } catch (e) {
      this.toast.logError(e, 'warning', 'ImageEditor.load');
      this.toast.error('imageEditor.invalidImageError');
      this.unsavedGuard.markClean();
      this.context.completeWith(null);
    }
  }

  imageCropped(event: ImageCroppedEvent): void {
    if (event.objectUrl) {
      this.croppedImage = this.sanitizer.bypassSecurityTrustUrl(
        event.objectUrl,
      );
    }
    this.croppedImageBlob.set(event.blob ?? null);
  }

  cropperReady(): void {
    this.cropperVisible.set(true);
  }

  loadImageFailed(): void {
    if ((this.imageFile() || this.imageBase64()) && !this.imageChangedEvent) {
      this.toast.error('imageEditor.invalidImageError');
      this.unsavedGuard.markClean();
      this.context.completeWith(null);
    } else {
      this.cropperVisible.set(true);
    }
  }

  async close(): Promise<void> {
    if (!(await this.unsavedGuard.confirmIfDirty())) return;
    this.unsavedGuard.markClean();
    this.context.completeWith(null);
  }

  rotateLeft(): void {
    this.canvasRotation--;
  }

  rotateRight(): void {
    this.canvasRotation++;
  }

  flipHorizontal(): void {
    this.transform = { ...this.transform, flipH: !this.transform.flipH };
  }

  flipVertical(): void {
    this.transform = { ...this.transform, flipV: !this.transform.flipV };
  }

  zoomOut(): void {
    this.transform = {
      ...this.transform,
      scale: Math.max(0.1, (this.transform.scale ?? 1) - 0.1),
    };
  }

  zoomIn(): void {
    this.transform = {
      ...this.transform,
      scale: (this.transform.scale ?? 1) + 0.1,
    };
  }

  resetImage(): void {
    this.canvasRotation = 0;
    this.transform = { scale: 1, flipH: false, flipV: false };
    this.maintainAspectRatio = true;
    if (this.availableRatios.length > 0) {
      this.aspectRatio = this.availableRatios[0].ratio;
    }
  }

  setAspectRatio(ratio: number): void {
    this.aspectRatio = ratio;
    this.maintainAspectRatio = true;
  }

  toggleMaintainAspectRatio(): void {
    this.maintainAspectRatio = !this.maintainAspectRatio;
  }

  async save(): Promise<void> {
    const initialBlob = this.croppedImageBlob();
    if (!initialBlob && !this.imageFile() && !this.imageBase64()) {
      return;
    }

    const maxFileSize =
      this.context.data.maxFileSize !== undefined
        ? this.context.data.maxFileSize
        : 5 * 1024 * 1024;

    this.loading.set(true);
    try {
      let file: File | undefined = this.imageFile();

      if (initialBlob) {
        let blob = initialBlob;
        if (maxFileSize > 0 && blob.size > maxFileSize) {
          blob = await compressBlobToMaxSize(
            blob,
            maxFileSize,
            this.outputFormat,
          );
          if (blob.size > maxFileSize) {
            this.toast.error('profile.avatar.upload.tooLarge');
            return;
          }
        }

        const actualMime = blob.type || `image/${this.outputFormat}`;
        const actualExt = mimeTypeToExtension(
          actualMime,
          this.outputFormat === 'webp' ? 'webp' : 'jpg',
        );

        let sourceName = 'image';
        if (this.context.data.file) {
          sourceName = this.context.data.file.name;
        } else if (this.imageChangedEvent) {
          const input = this.imageChangedEvent.target as HTMLInputElement;
          if (input.files?.[0]) {
            sourceName = input.files[0].name;
          }
        } else if (this.context.data.imageUrl) {
          sourceName =
            (this.context.data.imageUrl.split('/').pop() || 'image').split(
              '?',
            )[0] || 'image';
        }

        const fileName = sanitizeStorageFileName(sourceName, actualExt);
        file = new File([blob], fileName, {
          type: actualMime,
        });
      } else if (!file && this.imageBase64()) {
        const base64 = this.imageBase64()!;
        const res = await fetch(base64);
        const blob = await res.blob();
        const actualMime = blob.type || `image/${this.outputFormat}`;
        const actualExt = mimeTypeToExtension(actualMime, 'jpg');
        file = new File([blob], sanitizeStorageFileName('image', actualExt), {
          type: actualMime,
        });
      }

      this.unsavedGuard.markClean();
      this.context.completeWith(file || null);
    } catch (e) {
      this.toast.logError(e, 'error', 'ImageEditor.export');
      this.toast.error('imageEditor.uploadImageError');
    } finally {
      this.loading.set(false);
    }
  }
}
