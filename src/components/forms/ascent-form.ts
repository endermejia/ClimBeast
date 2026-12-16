import { AsyncPipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  InputSignal,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { form, FormField, min, required, submit } from '@angular/forms/signals';

import { TuiDay } from '@taiga-ui/cdk';
import {
  TuiAppearance,
  TuiButton,
  TuiCheckbox,
  tuiDateFormatProvider,
  type TuiDialogContext,
  TuiDialogService,
  TuiError,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiScrollbar,
} from '@taiga-ui/core';
import {
  TuiChevron,
  TuiDataListWrapper,
  TuiInputDate,
  TuiRating,
  TuiSelect,
  TuiSkeleton,
  TuiTextarea,
  TuiFiles,
  TuiInputFiles,
  TuiFileRejectedPipe,
} from '@taiga-ui/kit';
import { injectContext } from '@taiga-ui/polymorpheus';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { AscentsService } from '../../services/ascents.service';
import { IndoorService } from '../../services/indoor.service';
import { RoutesService } from '../../services/routes.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { UnsavedChangesService } from '../../services/unsaved-changes.service';

import {
  AscentDialogData,
  AscentType,
  AscentTypes,
  ClimbingKind,
  ClimbingKinds,
  RouteAscentDto,
  RouteAscentInsertDto,
  RouteAscentWithExtras,
  VERTICAL_LIFE_GRADES,
  GRADE_NUMBER_TO_LABEL,
} from '../../models';

import { AscentDatePipe } from '../../pipes';

import { handleErrorToast } from '../../utils';
import { openImageEditor } from '../../utils/open-image-editor';

import { CalendarMonthPickerDirective } from '../../directives/calendar-month-picker.directive';

import { ButtonAscentTypeComponent } from '../ascent/button-ascent-type';

import { ImageEditorConfig } from '../dialogs/image-editor-dialog';

import { GradeComponent } from '../ui/avatar-grade';
import { CounterComponent } from '../ui/counter';

@Component({
  selector: 'app-ascent-form',
  imports: [
    ButtonAscentTypeComponent,
    CalendarMonthPickerDirective,
    AsyncPipe,
    CounterComponent,
    FormField,
    FormsModule,
    GradeComponent,
    TranslatePipe,
    TuiAppearance,
    TuiButton,
    TuiCheckbox,
    TuiChevron,
    TuiDataListWrapper,
    TuiError,
    TuiFileRejectedPipe,
    TuiFiles,
    TuiIcon,
    TuiInput,
    TuiInputDate,
    TuiInputFiles,
    TuiLabel,
    TuiRating,
    TuiScrollbar,
    TuiSelect,
    TuiSkeleton,
    TuiTextarea,
  ],
  providers: [tuiDateFormatProvider({ mode: 'dd/mm/yyyy', separator: '/' })],
  template: `
    <form class="lw-form-sheet" (submit.zoneless)="onSubmit($event)">
      <tui-scrollbar class="lw-form-sheet-body">
        <div class="flex flex-col gap-6">
          <!-- WHEN DID YOU CLIMB IT? -->
          <section class="grid gap-3">
            <span class="text-sm font-semibold opacity-70 px-1">{{
              'ascent.when' | translate
            }}</span>
            <tui-textfield>
              <input
                tuiInputDate
                [max]="today"
                [ngModel]="model().date"
                (ngModelChange)="onDateChange($event)"
                name="date"
                autocomplete="off"
              />
              <tui-calendar appCalendarMonthPicker *tuiDropdown />
            </tui-textfield>
            @if (ascentForm.date().invalid() && ascentForm.date().touched()) {
              <tui-error [error]="'errors.required' | translate" />
            }
            <div class="flex flex-wrap gap-2">
              <button
                tuiButton
                [appearance]="isYesterdaySelected() ? 'primary' : 'secondary'"
                size="s"
                type="button"
                (click)="quickDate('yesterday')"
              >
                {{ 'ascent.yesterday' | translate }}
              </button>
              <button
                tuiButton
                [appearance]="
                  isLastSaturdaySelected() ? 'primary' : 'secondary'
                "
                size="s"
                type="button"
                (click)="quickDate('lastSaturday')"
              >
                {{ 'ascent.lastSaturday' | translate }}
              </button>
              <button
                tuiButton
                [appearance]="isLastSundaySelected() ? 'primary' : 'secondary'"
                size="s"
                type="button"
                (click)="quickDate('lastSunday')"
              >
                {{ 'ascent.lastSunday' | translate }}
              </button>
            </div>
          </section>

          <!-- HOW DID YOU CLIMB IT? -->
          <section class="grid gap-4">
            <span class="text-sm font-semibold opacity-70 px-1">{{
              'ascent.how' | translate
            }}</span>
            <div class="flex flex-wrap gap-2 items-center justify-around">
              @for (opt of typeOptions; track opt.id) {
                <div class="flex flex-col items-center gap-2">
                  <app-button-ascent-type
                    [type]="opt.id"
                    size="l"
                    [active]="ascentForm.type().value() === opt.id"
                    (click)="setType(opt.id)"
                  />
                  <button
                    type="button"
                    class="text-xs font-medium appearance-none bg-transparent border-none p-0"
                    (click)="setType(opt.id)"
                  >
                    {{ opt.translate | translate }}
                  </button>
                </div>
              }
            </div>

            <app-counter
              [ngModel]="model().attempts"
              (ngModelChange)="onAttemptsChange($event)"
              [min]="minAttempts()"
              [disabled]="isAttemptsDisabled()"
              name="attempts"
              label="ascentTypes.attempts"
            />
            @if (attemptsErrorKey(); as errorKey) {
              <tui-error
                [error]="errorKey | translate: { min: minAttempts() }"
              />
            }
          </section>

          <!-- SHARE YOUR THOUGHTS -->
          <section class="grid gap-3">
            <span class="text-sm font-semibold opacity-70 px-1">{{
              'ascent.thoughts' | translate
            }}</span>
            <tui-textfield class="max-w-full overflow-hidden">
              <textarea
                tuiTextarea
                id="ascentComment"
                [ngModel]="model().comment"
                (ngModelChange)="onCommentChange($event)"
                name="comment"
                [placeholder]="'ascent.thoughtsPlaceholder' | translate"
                class="h-24"
              ></textarea>
            </tui-textfield>
            <label class="flex items-center gap-2 cursor-pointer self-start">
              <input
                tuiCheckbox
                type="checkbox"
                [formField]="ascentForm.private_ascent"
                (click)="onPrivateClick($event)"
                autocomplete="off"
              />
              <span class="text-sm">{{ 'ascent.private' | translate }}</span>
            </label>
          </section>

          <section class="grid gap-3">
            <div class="flex items-center justify-between px-1">
              <span class="text-xs font-bold opacity-60 uppercase">{{
                'ascent.photo' | translate
              }}</span>
              <div class="flex items-center gap-2">
                @if (existingPhotoUrl()) {
                  <button
                    tuiButton
                    type="button"
                    appearance="flat-destructive"
                    size="s"
                    iconStart="@tui.trash"
                    (click)="onDeleteExistingPhoto()"
                  >
                    {{ 'ascent.deletePhoto' | translate }}
                  </button>
                }
              </div>
            </div>

            <div class="grid gap-2">
              @if (isLoadingExistingPhoto()) {
                <div
                  [tuiSkeleton]="true"
                  class="h-40 w-full rounded-2xl"
                  aria-busy="true"
                ></div>
              } @else if (!photoValue() && !existingPhotoUrl()) {
                <label tuiInputFiles>
                  <input
                    accept="image/*"
                    tuiInputFiles
                    [ngModel]="model().photoControl"
                    (ngModelChange)="onPhotoFileChange($event)"
                    name="photoControl"
                    autocomplete="off"
                  />
                </label>
              }

              <tui-files class="mt-2">
                @if (
                  photoValue()
                    | tuiFileRejected
                      : { accept: 'image/*', maxFileSize: 15 * 1024 * 1024 }
                    | async;
                  as file
                ) {
                  <tui-file
                    state="error"
                    [file]="file"
                    (remove)="removePhotoFile()"
                  />
                }

                @if (photoValue(); as file) {
                  <div class="relative group">
                    <tui-file
                      [file]="file"
                      (remove)="removePhotoFile()"
                      (click.zoneless)="editPhoto(file)"
                    />
                    @if (previewUrl()) {
                      <div
                        class="mt-2 rounded-xl overflow-hidden relative group cursor-pointer"
                        (click.zoneless)="editPhoto(file)"
                      >
                        <img
                          [src]="previewUrl()"
                          class="w-full h-auto max-h-48 object-cover"
                          alt="Preview"
                        />
                        <div
                          class="absolute inset-0 bg-(--tui-background-neutral-1)/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <tui-icon
                            icon="@tui.pencil"
                            class="text-(--tui-text-primary-on-accent-1) text-3xl"
                          />
                        </div>
                      </div>
                    }
                  </div>
                }

                @if (existingPhotoUrl(); as photoUrl) {
                  @if (!photoValue()) {
                    <div
                      class="rounded-xl overflow-hidden relative group cursor-pointer"
                      (click.zoneless)="editPhoto(null, photoUrl)"
                    >
                      <img
                        [src]="photoUrl"
                        class="w-full h-auto max-h-48 object-cover"
                        alt="Existing photo"
                      />
                      <div
                        class="absolute inset-0 bg-(--tui-background-neutral-1)/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <tui-icon
                          icon="@tui.pencil"
                          class="text-(--tui-text-primary-on-accent-1) text-3xl"
                        />
                      </div>
                    </div>
                  }
                }
              </tui-files>
            </div>
          </section>

          <!-- VIDEO URL -->
          <section class="grid gap-3">
            <tui-textfield class="max-w-full overflow-hidden">
              <label tuiLabel for="ascentVideo">Video URL (YouTube)</label>
              <input
                id="ascentVideo"
                tuiInput
                [formField]="ascentForm.video_url"
                placeholder="https://youtube.com/..."
                autocomplete="off"
              />
            </tui-textfield>
          </section>

          <!-- DID YOU LIKE IT? -->
          <section class="grid gap-3">
            <span class="text-sm font-semibold opacity-70 px-1">{{
              'ascent.didYouLikeIt' | translate
            }}</span>
            <div class="flex flex-wrap items-center gap-4">
              <tui-rating
                [max]="5"
                [ngModel]="model().rate"
                (ngModelChange)="onRateChange($event)"
                name="rate"
                class="text-primary"
              />
              <button
                tuiIconButton
                type="button"
                [appearance]="model().recommended ? 'primary' : 'secondary'"
                size="m"
                (click)="toggleBool('recommended')"
              >
                <tui-icon
                  [icon]="
                    model().recommended ? '@tui.thumbs-up' : '@tui.thumbs-up'
                  "
                />
              </button>
            </div>
          </section>

          <!-- GRADE SELECTOR -->
          <section class="grid gap-3">
            <span class="text-sm font-semibold opacity-70 px-1">{{
              'ascent.howWouldYouGrade' | translate
            }}</span>
            <div
              class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <button
                tuiButton
                type="button"
                size="m"
                [appearance]="model().soft ? 'primary' : 'neutral'"
                (click)="toggleBool('soft')"
                class="grow sm:grow-0"
              >
                {{ 'ascent.soft' | translate }}
              </button>

              <div class="flex items-center gap-2 grow min-w-0">
                <button
                  tuiIconButton
                  type="button"
                  size="m"
                  appearance="secondary"
                  iconStart="@tui.minus"
                  class="shrink-0"
                  (click)="changeGrade(-1)"
                >
                  -
                </button>

                <ng-template #gradeOptionTpl let-grade>
                  <app-grade [grade]="grade" [kind]="climbingKind()" size="s" />
                </ng-template>

                <tui-textfield
                  tuiChevron
                  [stringify]="gradeStringify"
                  [content]="gradeOptionTpl"
                  tuiTextfieldSize="m"
                  class="grow min-w-0"
                >
                  <label tuiLabel for="ascentGrade">{{
                    'grade' | translate
                  }}</label>
                  <input
                    tuiSelect
                    id="ascentGrade"
                    [ngModel]="model().grade"
                    (ngModelChange)="onGradeChange($event)"
                    name="grade"
                    autocomplete="off"
                  />
                  <tui-data-list-wrapper
                    *tuiDropdown
                    new
                    [items]="gradeOptions"
                    [itemContent]="gradeOptionTpl"
                  ></tui-data-list-wrapper>
                </tui-textfield>

                <button
                  tuiIconButton
                  type="button"
                  size="m"
                  appearance="secondary"
                  iconStart="@tui.plus"
                  class="shrink-0"
                  (click)="changeGrade(1)"
                >
                  +
                </button>
              </div>

              <button
                tuiButton
                type="button"
                size="m"
                [appearance]="model().hard ? 'primary' : 'neutral'"
                (click)="toggleBool('hard')"
                class="grow sm:grow-0"
              >
                {{ 'ascent.hard' | translate }}
              </button>
            </div>
          </section>

          @if (!isIndoor()) {
            @if (showMore()) {
              <section
                tuiAppearance="neutral"
                class="grid gap-6 p-4 rounded-xl"
              >
                <h3
                  class="text-sm font-bold opacity-50 uppercase tracking-wider"
                >
                  {{ 'ascent.moreInfo' | translate }}
                </h3>

                @if (isBoulder()) {
                  <!-- BOULDER INFO -->
                  <div class="grid gap-3">
                    <span class="text-xs font-bold opacity-60 uppercase">{{
                      'ascent.boulder.title' | translate
                    }}</span>
                    <div class="flex flex-wrap gap-2">
                      @for (key of boulderInfo; track key) {
                        <button
                          tuiButton
                          type="button"
                          size="s"
                          [appearance]="
                            modelDict()[key] ? 'primary' : 'neutral'
                          "
                          (click)="toggleBool(key)"
                        >
                          {{ 'ascent.boulder.' + key | translate }}
                        </button>
                      }
                    </div>
                  </div>
                }

                <!-- TYPE OF CLIMBING -->
                <div class="grid gap-3">
                  <span class="text-xs font-bold opacity-60 uppercase">{{
                    'ascent.typeOfClimbing' | translate
                  }}</span>
                  <div class="flex flex-wrap gap-2">
                    @for (key of climbingTypes; track key) {
                      <button
                        tuiButton
                        type="button"
                        size="s"
                        [appearance]="modelDict()[key] ? 'primary' : 'neutral'"
                        (click)="toggleBool(key)"
                      >
                        {{ 'ascent.climbing.' + key | translate }}
                      </button>
                    }
                  </div>
                </div>

                <!-- STEEPNESS -->
                <div class="grid gap-3">
                  <span class="text-xs font-bold opacity-60 uppercase">{{
                    'ascent.steepness.title' | translate
                  }}</span>
                  <div class="flex flex-wrap gap-2">
                    @for (key of steepnessTypes; track key) {
                      <button
                        tuiButton
                        type="button"
                        size="s"
                        [appearance]="modelDict()[key] ? 'primary' : 'neutral'"
                        (click)="toggleBool(key)"
                      >
                        {{ 'ascent.steepness.' + key | translate }}
                      </button>
                    }
                  </div>
                </div>

                <!-- SAFETY -->
                @if (!isBoulder()) {
                  <div class="grid gap-3">
                    <span class="text-xs font-bold opacity-60 uppercase">{{
                      'ascent.safety.title' | translate
                    }}</span>
                    <div class="flex flex-wrap gap-2">
                      @for (key of safetyIssues; track key) {
                        <button
                          tuiButton
                          type="button"
                          size="s"
                          [appearance]="
                            modelDict()[key] ? 'primary' : 'neutral'
                          "
                          (click)="toggleBool(key)"
                        >
                          {{ 'ascent.safety.' + key | translate }}
                        </button>
                      }
                    </div>
                  </div>
                }

                <!-- OTHER -->
                <div class="grid gap-3">
                  <span class="text-xs font-bold opacity-60 uppercase">{{
                    'ascent.other.title' | translate
                  }}</span>
                  <div class="flex flex-wrap gap-2">
                    @for (key of otherInfo; track key) {
                      <button
                        tuiButton
                        type="button"
                        size="s"
                        [appearance]="modelDict()[key] ? 'primary' : 'neutral'"
                        (click)="toggleBool(key)"
                      >
                        {{ 'ascent.other.' + key | translate }}
                      </button>
                    }
                  </div>
                </div>
              </section>
            } @else {
              <button
                tuiButton
                appearance="flat"
                size="s"
                type="button"
                (click)="showMore.set(true)"
              >
                {{ 'userInfo' | translate }} +
              </button>
            }
          }
        </div>
      </tui-scrollbar>

      <!-- FOOTER ACTIONS -->
      <div class="lw-form-sheet-footer">
        @if (isEdit()) {
          <button
            tuiButton
            size="m"
            appearance="flat-destructive"
            type="button"
            (click.zoneless)="onDelete()"
          >
            {{ 'delete' | translate }}
          </button>
        }
        <div class="grow"></div>
        <button
          tuiButton
          size="m"
          appearance="flat"
          type="button"
          (click.zoneless)="cancel()"
        >
          {{ 'cancel' | translate }}
        </button>
        <button
          [disabled]="
            ascentForm.date().invalid() ||
            ascentForm.type().invalid() ||
            ascentForm.attempts().invalid() ||
            ascentForm().submitting()
          "
          tuiButton
          size="m"
          appearance="primary"
          type="submit"
        >
          {{ (isEdit() ? 'save' : 'create') | translate }}
        </button>
      </div>
    </form>
  `,
  host: { class: 'block w-full h-full' },
})
export default class AscentFormComponent {
  private readonly ascents = inject(AscentsService);
  private readonly supabase = inject(SupabaseService);
  private readonly routesService = inject(RoutesService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);
  private readonly appDialogs = inject(AppDialogsService);
  private readonly dialogs = inject(TuiDialogService);
  private readonly indoorService = inject(IndoorService);
  private readonly unsavedChanges = inject(UnsavedChangesService);
  private readonly ascentDatePipe = new AscentDatePipe();

  private readonly _dialogCtx: TuiDialogContext<
    boolean,
    AscentDialogData
  > | null = (() => {
    try {
      return injectContext<TuiDialogContext<boolean, AscentDialogData>>();
    } catch {
      return null;
    }
  })();

  private hasManualEdits = false;
  private hasManualAttemptsEdit = false;
  private readonly unsavedGuard = this.unsavedChanges.register(
    () => this.ascentForm().dirty() || this.hasManualEdits,
    { dialogContext: this._dialogCtx },
  );

  routeId: InputSignal<number | string | undefined> = input<
    number | string | undefined
  >(undefined);
  ascentData: InputSignal<RouteAscentWithExtras | undefined> = input<
    RouteAscentWithExtras | undefined
  >(undefined);

  private readonly dialogRouteId = this._dialogCtx?.data?.routeId;
  private readonly dialogRouteName = this._dialogCtx?.data?.routeName;
  private readonly dialogAscentData = this._dialogCtx?.data?.ascentData;
  private readonly dialogGrade = this._dialogCtx?.data?.grade;
  private readonly dialogClimbingKind = this._dialogCtx?.data?.climbingKind;

  protected readonly climbingKind = computed<ClimbingKind>(
    () =>
      (this.dialogClimbingKind ||
        this.effectiveAscentData()?.route?.climbing_kind ||
        ClimbingKinds.SPORT) as ClimbingKind,
  );

  readonly isBoulder = computed(
    () => this.climbingKind() === ClimbingKinds.BOULDER,
  );

  private readonly effectiveAscentData = computed(
    () => this.dialogAscentData ?? this.ascentData(),
  );

  private readonly routeName = computed(() => {
    const data = this.effectiveAscentData();
    return this.dialogRouteName || data?.route?.name || '?';
  });

  private readonly effectiveRouteId = computed(
    () =>
      this.dialogRouteId ??
      this.routeId() ??
      this.effectiveAscentData()?.route_id,
  );

  readonly isEdit = computed(() => !!this.effectiveAscentData());

  readonly isIndoor = computed(() => {
    if (this._dialogCtx?.data?.isIndoor) return true;
    const rId = this.effectiveRouteId();
    return typeof rId === 'string';
  });
  readonly showMore = signal(false);

  protected readonly photoValue = computed(() => this.model().photoControl);
  protected readonly previewUrl = signal<string | null>(null);

  protected readonly isExistingPhotoDeleted = signal(false);
  protected readonly isProcessingPhoto = signal(false);

  protected readonly existingPhotoResource = resource({
    params: () => {
      const data = this.effectiveAscentData();
      return data?.photo_path || null;
    },
    loader: ({ params: path }) => this.supabase.getAscentSignedUrl(path),
  });
  protected readonly existingPhotoUrl = computed(() => {
    const value = this.existingPhotoResource.value();
    return this.isExistingPhotoDeleted() || !value ? null : value;
  });
  protected readonly isLoadingExistingPhoto = computed(() =>
    this.existingPhotoResource.isLoading(),
  );

  readonly today = TuiDay.currentLocal();

  model = signal({
    type: AscentTypes.RP as AscentType,
    rate: 0,
    comment: '',
    date: TuiDay.currentLocal(),
    attempts: null as number | null,
    private_ascent: false,
    recommended: false,
    soft: false,
    hard: false,
    grade: null as number | null,
    cruxy: false,
    athletic: false,
    sloper: false,
    endurance: false,
    technical: false,
    crimpy: false,
    slab: false,
    vertical: false,
    overhang: false,
    roof: false,
    bad_anchor: false,
    bad_bolts: false,
    high_first_bolt: false,
    lose_rock: false,
    bad_clipping_position: false,
    chipped: false,
    with_kneepad: false,
    no_score: false,
    first_ascent: false,
    traditional: false,
    video_url: '',
    photoControl: null as File | null,
    sit_start: false,
    top_out: false,
    highball: false,
  });

  protected readonly modelDict = computed(() => {
    const m = this.model();
    return Object.fromEntries(
      Object.entries(m).filter(([, v]) => typeof v === 'boolean' || v === null),
    ) as Record<string, boolean | null>;
  });

  private readonly ascentType = computed(() => this.model().type);

  protected readonly priorAttemptsResource = resource({
    params: () => {
      if (this.isEdit()) return undefined;
      const routeId = this.effectiveRouteId();
      const userId = this.supabase.authUser()?.id;
      if (!routeId || !userId) return undefined;
      return { routeId, userId, isIndoor: this.isIndoor() };
    },
    loader: ({ params }) =>
      this.ascents.getUserRouteAttemptCount(
        params.routeId,
        params.userId,
        params.isIndoor,
      ),
  });

  protected readonly priorAttemptCount = computed(
    () => this.priorAttemptsResource.value() ?? 0,
  );

  protected readonly isAttemptsDisabled = computed(() => {
    const type = this.ascentType();
    return type === AscentTypes.OS || type === AscentTypes.F;
  });

  protected readonly minAttempts = computed(() => {
    const type = this.ascentType();
    if (type === AscentTypes.RP) {
      const prior = this.priorAttemptCount();
      return prior > 0 ? prior + 1 : 2;
    }
    return 1;
  });

  ascentForm = form(this.model, (path) => {
    required(path.type);
    required(path.date);
    required(path.attempts, {
      when: () => this.model().type === AscentTypes.ATTEMPT,
    });
    min(path.attempts, () => this.minAttempts());
  });

  protected readonly attemptsErrorKey = computed(() => {
    if (!this.ascentForm.attempts().invalid()) return null;
    if (
      this.model().type === AscentTypes.ATTEMPT &&
      this.model().attempts === null
    ) {
      return 'errors.required';
    }
    return 'errors.minValue';
  });

  protected readonly typeOptions = [
    {
      id: AscentTypes.OS,
      translate: 'ascentTypes.os',
      icon: '@tui.eye',
      background: 'var(--tui-status-positive)',
    },
    {
      id: AscentTypes.F,
      translate: 'ascentTypes.f',
      icon: '@tui.zap',
      background: 'var(--tui-status-warning)',
    },
    {
      id: AscentTypes.RP,
      translate: 'ascentTypes.rp',
      icon: '@tui.circle',
      background: 'var(--tui-status-negative)',
    },
    {
      id: AscentTypes.ATTEMPT,
      translate: 'ascentTypes.attempt',
      icon: '@tui.circle-dashed',
      background: 'var(--tui-status-neutral)',
    },
  ];

  protected readonly climbingTypes: (keyof ReturnType<typeof this.model>)[] = [
    'cruxy',
    'athletic',
    'sloper',
    'endurance',
    'technical',
    'crimpy',
  ];
  protected readonly steepnessTypes: (keyof ReturnType<typeof this.model>)[] = [
    'slab',
    'vertical',
    'overhang',
    'roof',
  ];
  protected readonly safetyIssues: (keyof ReturnType<typeof this.model>)[] = [
    'bad_anchor',
    'bad_bolts',
    'high_first_bolt',
    'lose_rock',
    'bad_clipping_position',
  ];
  protected readonly otherInfo: (keyof ReturnType<typeof this.model>)[] = [
    'chipped',
    'with_kneepad',
    'first_ascent',
    'traditional',
  ];
  protected readonly boulderInfo: (keyof ReturnType<typeof this.model>)[] = [
    'sit_start',
    'top_out',
    'highball',
  ];

  protected readonly gradeItems = Object.entries(GRADE_NUMBER_TO_LABEL)
    .sort((a, b) => {
      const na = Number(a[0]);
      const nb = Number(b[0]);
      if (na === 0) return 1;
      if (nb === 0) return -1;
      return na - nb;
    })
    .map(([k, v]) => ({ id: Number(k), label: v }));

  protected readonly gradeStringify = (grade: number): string =>
    grade === 0
      ? this.translate.instant('project')
      : GRADE_NUMBER_TO_LABEL[grade as VERTICAL_LIFE_GRADES] || '';

  protected changeGrade(delta: number): void {
    const current = this.model().grade;
    if (current === null) {
      if (this.gradeItems.length > 0) {
        this.model.update((m) => ({ ...m, grade: this.gradeItems[0].id }));
      }
      return;
    }

    const currentIndex = this.gradeItems.findIndex((i) => i.id === current);
    if (currentIndex === -1) return;

    const nextIndex = currentIndex + delta;
    if (nextIndex >= 0 && nextIndex < this.gradeItems.length) {
      this.model.update((m) => ({
        ...m,
        grade: this.gradeItems[nextIndex].id,
      }));
    }
  }

  protected readonly gradeOptions = this.gradeItems.map((i) => i.id);

  constructor() {
    effect(() => {
      const file = this.photoValue();
      if (file) {
        const reader = new FileReader();
        reader.onload = () => {
          this.previewUrl.set(reader.result as string);
        };
        reader.readAsDataURL(file);
      } else {
        this.previewUrl.set(null);
      }
    });

    effect(() => {
      const data = this.effectiveAscentData();
      if (!data) return;
      untracked(() => {
        this.populateForm(data);
      });
    });

    // When logging a new RP ascent on a route with prior attempt ascents,
    // prefill attempts with the computed minimum (prior + 1) by default.
    effect(() => {
      const prior = this.priorAttemptCount();
      if (prior <= 0 || this.isEdit()) return;
      untracked(() => {
        if (
          !this.hasManualAttemptsEdit &&
          this.ascentType() === AscentTypes.RP &&
          this.model().attempts === null
        ) {
          this.model.update((m) => ({ ...m, attempts: this.minAttempts() }));
        }
      });
    });

    // Handle recommended -> rating
    effect(() => {
      const recommended = this.model().recommended;
      untracked(() => {
        if (recommended && this.model().rate !== 5) {
          this.model.update((m) => ({ ...m, rate: 5 }));
        }
      });
    });

    // Default grade if provided and not editing
    if (!this.effectiveAscentData() && this.dialogGrade !== undefined) {
      this.model.update((m) => ({ ...m, grade: this.dialogGrade! }));
    }
  }

  protected async onPrivateClick(event: MouseEvent) {
    if (this.model().private_ascent) return;

    event.preventDefault();

    const confirmed = await this.appDialogs.confirm({
      labelKey: 'ascent.private',
      contentKey: 'ascent.privateConfirmation',
      yesKey: 'accept',
      noKey: 'cancel',
    });

    if (confirmed) {
      this.model.update((m) => ({ ...m, private_ascent: true }));
    }
  }

  private resolveAttemptsForType(
    type: AscentType,
    currentAttempts: number | null,
  ): number | null {
    if (type === AscentTypes.OS || type === AscentTypes.F) {
      return 1;
    }
    if (type === AscentTypes.RP) {
      const prior = this.priorAttemptCount();
      const minVal = prior > 0 ? prior + 1 : 2;
      if (currentAttempts !== null && currentAttempts < minVal) {
        return minVal;
      }
      if (
        currentAttempts === null &&
        prior > 0 &&
        !this.hasManualAttemptsEdit
      ) {
        return minVal;
      }
      return currentAttempts;
    }
    if (type === AscentTypes.ATTEMPT) {
      return currentAttempts === null || currentAttempts < 1
        ? 1
        : currentAttempts;
    }
    return currentAttempts;
  }

  private populateForm(data: RouteAscentDto): void {
    let dateObj = TuiDay.currentLocal();
    if (data.date) {
      const d = new Date(data.date);
      dateObj = new TuiDay(d.getFullYear(), d.getMonth(), d.getDate());
    }

    const raw = data as Record<string, unknown>;
    const type = (data.type ?? AscentTypes.RP) as AscentType;
    const attempts =
      type === AscentTypes.OS || type === AscentTypes.F
        ? 1
        : (data.attempts ?? null);
    this.model.set({
      type,
      rate: data.rate ?? 0,
      comment: data.comment ?? (raw['notes'] as string) ?? '',
      attempts,
      private_ascent: !!data.private_ascent,
      recommended: !!data.recommended,
      soft: !!data.soft,
      hard: !!data.hard,
      cruxy: !!data.cruxy,
      athletic: !!data.athletic,
      sloper: !!data.sloper,
      endurance: !!data.endurance,
      technical: !!data.technical,
      crimpy: !!data.crimpy,
      slab: !!data.slab,
      vertical: !!data.vertical,
      overhang: !!data.overhang,
      roof: !!data.roof,
      bad_anchor: !!data.bad_anchor,
      bad_bolts: !!data.bad_bolts,
      high_first_bolt: !!data.high_first_bolt,
      lose_rock: !!data.lose_rock,
      bad_clipping_position: !!data.bad_clipping_position,
      chipped: !!data.chipped,
      with_kneepad: !!data.with_kneepad,
      no_score: !!data.no_score,
      first_ascent: !!data.first_ascent,
      traditional: !!data.traditional,
      grade: data.grade ?? null,
      video_url: data.video_url ?? '',
      date: dateObj,
      photoControl: null,
      sit_start: !!data.sit_start,
      top_out: !!data.top_out,
      highball: !!data.highball,
    });
  }

  protected toggleBool(key: keyof ReturnType<typeof this.model>): void {
    const currentVal = this.model()[key];
    if (typeof currentVal !== 'boolean') return;
    const newVal = !currentVal;

    this.model.update((m) => {
      const updated = { ...m, [key]: newVal };
      if (key === 'soft' && newVal) updated.hard = false;
      if (key === 'hard' && newVal) updated.soft = false;
      return updated;
    });
  }

  protected async attemptSelected(): Promise<void> {
    const confirmed = await this.appDialogs.confirm({
      labelKey: 'ascentTypes.attempt',
      contentKey: 'ascent.attemptPrivateConfirmation',
      yesKey: 'accept',
      noKey: 'cancel',
    });

    if (confirmed) {
      this.model.update((m) => ({
        ...m,
        type: AscentTypes.ATTEMPT,
        private_ascent: true,
        attempts: this.resolveAttemptsForType(AscentTypes.ATTEMPT, m.attempts),
      }));
    }
  }

  private getQuickDate(
    mode: 'yesterday' | 'lastSaturday' | 'lastSunday',
  ): TuiDay {
    const d = new Date();
    if (mode === 'yesterday') {
      d.setDate(d.getDate() - 1);
    } else if (mode === 'lastSaturday') {
      const day = d.getDay();
      const diff = day === 6 ? 0 : (day + 1) % 7;
      d.setDate(d.getDate() - diff);
    } else if (mode === 'lastSunday') {
      const day = d.getDay();
      d.setDate(d.getDate() - day);
    }
    return new TuiDay(d.getFullYear(), d.getMonth(), d.getDate());
  }

  protected readonly yesterdayDate = this.getQuickDate('yesterday');
  protected readonly lastSaturdayDate = this.getQuickDate('lastSaturday');
  protected readonly lastSundayDate = this.getQuickDate('lastSunday');

  private isSameDay(day1: TuiDay | null | undefined, day2: TuiDay): boolean {
    return (
      !!day1 &&
      day1.year === day2.year &&
      day1.month === day2.month &&
      day1.day === day2.day
    );
  }

  protected readonly isYesterdaySelected = computed(() =>
    this.isSameDay(this.model().date, this.yesterdayDate),
  );

  protected readonly isLastSaturdaySelected = computed(() =>
    this.isSameDay(this.model().date, this.lastSaturdayDate),
  );

  protected readonly isLastSundaySelected = computed(() =>
    this.isSameDay(this.model().date, this.lastSundayDate),
  );

  protected quickDate(mode: 'yesterday' | 'lastSaturday' | 'lastSunday'): void {
    this.model.update((m) => ({
      ...m,
      date: this.getQuickDate(mode),
    }));
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    submit(this.ascentForm, async () => {
      const route_id = this.effectiveRouteId();
      const ascentData = this.effectiveAscentData();
      const user_id = ascentData
        ? ascentData.user_id
        : this.supabase.authUser()?.id;
      if (!user_id) return;

      const { photoControl, ...otherValues } = this.model();
      const formattedDate = `${otherValues.date.year}-${String(otherValues.date.month + 1).padStart(2, '0')}-${String(otherValues.date.day).padStart(2, '0')}`;

      try {
        if (this.isIndoor()) {
          const payload = {
            route_id: route_id as string,
            user_id: user_id,
            type: otherValues.type,
            date: formattedDate,
            notes: otherValues.comment || null,
            attempts: otherValues.attempts || null,
            private_ascent: otherValues.private_ascent || false,
            rate: otherValues.rate === 0 ? null : otherValues.rate,
            recommended: otherValues.recommended || false,
            grade: otherValues.grade === 0 ? null : otherValues.grade,
            video_url: otherValues.video_url || null,
          };

          let savedAscentId: string | undefined = ascentData?.id
            ? String(ascentData.id)
            : undefined;
          if (ascentData) {
            await this.indoorService.updateRouteAscent(String(ascentData.id), {
              type: payload.type,
              date: payload.date,
              notes: otherValues.comment || null,
              attempts: payload.attempts,
              private_ascent: payload.private_ascent,
              rate: payload.rate,
              recommended: payload.recommended,
              grade: payload.grade,
              video_url: payload.video_url,
            });
          } else {
            const res = await this.indoorService.createRouteAscent(payload);
            savedAscentId = res.id;
          }

          // Handle photo upload if a new file was selected
          const photoFile = photoControl;
          if (savedAscentId && photoFile) {
            await this.indoorService.uploadPhoto(savedAscentId, photoFile);
          } else if (savedAscentId && this.isExistingPhotoDeleted()) {
            await this.indoorService.updateRouteAscent(savedAscentId, {
              photo_path: null,
              photo_width: null,
              photo_height: null,
              photo_lqip: null,
            });
          }
        } else {
          const payload: RouteAscentInsertDto = {
            ...otherValues,
            date: formattedDate,
            type: otherValues.type,
            rate: otherValues.rate === 0 ? null : otherValues.rate,
            video_url: otherValues.video_url || null,
            route_id: route_id as number,
            user_id: user_id,
          };

          let savedAscent: RouteAscentDto | null = null;
          if (ascentData) {
            savedAscent = await this.ascents.update(
              Number(ascentData.id),
              payload,
            );
          } else if (route_id && user_id) {
            savedAscent = await this.ascents.create({
              ...payload,
              route_id: Number(route_id),
              user_id,
            });

            if (payload.type !== AscentTypes.ATTEMPT) {
              await this.routesService.removeRouteProject(Number(route_id));
            }
          }

          // Handle photo upload if a new file was selected
          const photoFile = photoControl;
          if (savedAscent && photoFile) {
            await this.ascents.uploadPhoto(savedAscent.id, photoFile);
          }
        }
      } catch (error) {
        handleErrorToast(error, this.toast);
      } finally {
        this.unsavedGuard.markClean();
        this._dialogCtx?.completeWith(true);
      }
    });
  }

  protected removePhotoFile(): void {
    this.model.update((m) => ({ ...m, photoControl: null }));
  }

  async editPhoto(file?: File | null, imageUrl?: string): Promise<void> {
    let urlToEdit = imageUrl;

    // If editing existing photo, fetch full resolution
    if (!file && imageUrl && this.existingPhotoUrl() === imageUrl) {
      const data = this.effectiveAscentData();
      if (data?.photo_path) {
        const fullUrl = await this.supabase.getAscentSignedUrl(data.photo_path);
        if (fullUrl) {
          urlToEdit = fullUrl;
        }
      }
    }

    const data: ImageEditorConfig = {
      file: file ?? undefined,
      imageUrl: urlToEdit ?? undefined,
      aspectRatios: [
        { titleKey: '1:1', descriptionKey: '1:1', ratio: 1 },
        { titleKey: '4:5', descriptionKey: '4:5', ratio: 4 / 5 },
        { titleKey: '16:9', descriptionKey: '16:9', ratio: 16 / 9 },
      ],
      allowFree: false,
      resizeToWidth: 1200,
      imageQuality: 80,
    };

    if (!data.file && !data.imageUrl) {
      this.isProcessingPhoto.set(false);
      return;
    }

    const result = await openImageEditor(this.dialogs, data);

    // Reset processing flag
    this.isProcessingPhoto.set(false);

    if (result) {
      this.model.update((m) => ({ ...m, photoControl: result }));
    } else {
      // User canceled, clear the photo
      this.model.update((m) => ({ ...m, photoControl: null }));
    }
  }

  protected async onDeleteExistingPhoto(): Promise<void> {
    const data = this.effectiveAscentData();
    if (!data || !data.photo_path) return;

    const confirmed = await this.appDialogs.confirm({
      labelKey: 'ascent.deletePhotoTitle',
      contentKey: 'ascent.deletePhotoConfirm',
      yesKey: 'delete',
      noKey: 'cancel',
      appearance: 'primary-destructive',
    });

    if (confirmed) {
      try {
        if (this.isIndoor()) {
          await this.indoorService.deletePhoto(String(data.id));
        } else {
          await this.ascents.deletePhoto(Number(data.id));
        }
        this.isExistingPhotoDeleted.set(true);
      } catch (e) {
        console.error('[AscentForm] Error deleting photo', e);
      }
    }
  }

  async onDelete(): Promise<void> {
    const data = this.effectiveAscentData();
    if (!data) return;

    // Format date for display using pipe
    const formattedDate = this.ascentDatePipe.transform(data.date);

    const confirmed = await this.appDialogs.confirm({
      labelKey: 'ascent.deleteTitle',
      contentKey: 'ascent.deleteConfirm',
      contentParams: {
        routeName: this.routeName(),
        date: formattedDate,
      },
      yesKey: 'delete',
      noKey: 'cancel',
      appearance: 'primary-destructive',
      size: 'm',
    });

    if (!confirmed) return;

    try {
      if (this.isIndoor()) {
        await this.indoorService.deleteRouteAscent(String(data.id));
      } else {
        await this.ascents.delete(Number(data.id));
      }
    } catch (error) {
      handleErrorToast(error, this.toast);
    } finally {
      this.unsavedGuard.markClean();
      this._dialogCtx?.completeWith(true);
    }
  }

  async cancel(): Promise<void> {
    if (!(await this.unsavedGuard.confirmIfDirty())) return;
    this._dialogCtx?.completeWith(false);
  }

  setType(id: AscentType): void {
    this.hasManualEdits = true;
    if (id === AscentTypes.ATTEMPT) {
      this.attemptSelected();
    } else {
      this.model.update((m) => ({
        ...m,
        type: id,
        attempts: this.resolveAttemptsForType(id, m.attempts),
      }));
    }
  }

  onDateChange(date: TuiDay | null): void {
    if (date) {
      this.hasManualEdits = true;
      this.model.update((m) => ({ ...m, date }));
    }
  }

  onAttemptsChange(attempts: number | null): void {
    if (this.isAttemptsDisabled()) return;
    this.hasManualEdits = true;
    this.hasManualAttemptsEdit = true;
    this.model.update((m) => ({ ...m, attempts }));
  }

  onPhotoFileChange(file: File | null): void {
    this.hasManualEdits = true;
    if (file) {
      this.isProcessingPhoto.set(true);
      this.editPhoto(file, undefined);
    } else {
      this.model.update((m) => ({ ...m, photoControl: null }));
    }
  }

  onRateChange(rate: number): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, rate }));
  }

  onGradeChange(grade: number | null): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, grade }));
  }

  onCommentChange(comment: string): void {
    this.hasManualEdits = true;
    this.model.update((m) => ({ ...m, comment }));
  }
}
