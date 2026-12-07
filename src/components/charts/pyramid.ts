import {
  AfterViewInit,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  resource,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import {
  TuiAppearance,
  TuiDataList,
  TuiDialogService,
  TuiDropdown,
  TuiHint,
  TuiIcon,
  TuiScrollbar,
  TuiInput,
} from '@taiga-ui/core';
import {
  TuiChevron,
  TuiDataListWrapper,
  TuiSelect,
  TuiSkeleton,
} from '@taiga-ui/kit';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { firstValueFrom } from 'rxjs';

import {
  FilterStateService,
  ProjectClimbingKind,
} from '../../services/filter-state.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { UserProfilesService } from '../../services/user-profiles.service';

import {
  AscentType,
  AscentTypes,
  ClimbingKind,
  ClimbingKinds,
  GRADE_NUMBER_TO_LABEL,
  RouteDto,
  RouteSearchResult,
  UserPyramidSlotDto,
  VERTICAL_LIFE_GRADES,
} from '../../models';

import { getScore } from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';

import { AscentTypeComponent } from '../ascent/ascent-type';

import { PyramidSlotDialogComponent } from '../dialogs/pyramid-slot-dialog';

import { GradeComponent } from '../ui/avatar-grade';
import { ClimbingKindIconComponent } from '../ui/climbing-kind-icon';

const PYRAMID_KIND_OPTIONS: readonly ProjectClimbingKind[] = [
  ClimbingKinds.SPORT,
  ClimbingKinds.BOULDER,
  ClimbingKinds.MULTIPITCH,
];

const PYRAMID_KIND_LABEL_KEYS: Record<string, string> = {
  [ClimbingKinds.SPORT]: 'filters.types.sport',
  [ClimbingKinds.BOULDER]: 'filters.types.boulder',
  [ClimbingKinds.MULTIPITCH]: 'filters.types.multipitch',
};

export interface PyramidLevel {
  level: number;
  slotsCount: number;
  slots: (UserPyramidSlotDto & {
    route:
      (RouteDto & { crag?: { slug: string; area?: { slug: string } } }) | null;
    isCompleted: boolean;
    canModify: boolean;
    expectedGradeLabel: string;
    ascent?: { score: number; type: AscentType };
  })[];
  hasFilledSlot: boolean;
}

@Component({
  selector: 'app-pyramid',
  imports: [
    AscentTypeComponent,
    ClimbingKindIconComponent,
    FormsModule,
    GradeComponent,
    TranslatePipe,
    TuiAppearance,
    TuiChevron,
    TuiDataList,
    TuiDataListWrapper,
    TuiDropdown,
    TuiHint,
    TuiIcon,
    TuiInput,
    TuiScrollbar,
    TuiSelect,
    TuiSkeleton,
  ],
  host: {
    class: 'block w-full',
  },
  template: `
    <div class="flex flex-col gap-6">
      <!-- Header with Kind & Year Selectors -->
      <div class="flex items-center justify-end gap-2 flex-wrap">
        <tui-textfield
          tuiChevron
          class="w-40"
          tuiTextfieldSize="m"
          [stringify]="kindStringify"
        >
          <input
            tuiSelect
            [ngModel]="selectedKind()"
            (ngModelChange)="onKindChange($event)"
            autocomplete="off"
          />
          <tui-data-list *tuiDropdown>
            @for (kind of kindOptions; track kind) {
              <button tuiOption new [value]="kind" type="button">
                <span class="inline-flex items-center gap-2">
                  <app-climbing-kind-icon [kind]="kind" [showHint]="false" />
                  <span>{{ kindLabelKeys[kind] | translate }}</span>
                </span>
              </button>
            }
          </tui-data-list>
        </tui-textfield>

        <tui-textfield tuiChevron class="w-32" tuiTextfieldSize="m">
          <input
            tuiSelect
            [ngModel]="selectedYear()"
            (ngModelChange)="selectedYear.set($event)"
            autocomplete="off"
          />
          <tui-data-list *tuiDropdown>
            <tui-data-list-wrapper new [items]="years()" />
          </tui-data-list>
        </tui-textfield>
      </div>

      <!-- Pyramid Visualizer -->
      <tui-scrollbar class="w-full">
        <div
          class="pyramid-container flex flex-col items-center gap-4 min-h-[420px] pb-6"
          [class.opacity-0]="!isCentered() && !slotsResource.isLoading()"
          #pyramidContainer
        >
          @for (level of pyramidLevels(); track level.level) {
            <div class="pyramid-level flex justify-center gap-2 w-full">
              @for (slot of level.slots; track $index) {
                <div
                  #slot
                  class="pyramid-slot relative group cursor-pointer transition-all duration-300 rounded-xl shadow-sm hover:scale-105"
                  [tuiSkeleton]="isLoading()"
                  [class.is-empty]="!slot.route_id"
                  [class.is-completed]="slot.isCompleted"
                  [class.is-locked]="!isLoading() && !slot.canModify"
                  [tuiAppearance]="slot.isCompleted ? 'positive' : 'neutral'"
                  [tuiAppearanceState]="
                    isLoading()
                      ? null
                      : !slot.canModify
                        ? 'disabled'
                        : slot.isCompleted
                          ? 'active'
                          : null
                  "
                  tabindex="0"
                  (click)="onSlotClick(level.level, $index, slot)"
                  (keydown.enter)="onSlotClick(level.level, $index, slot)"
                  [tuiHint]="
                    slot.route
                      ? slot.route.name
                      : ('pyramid.emptySlot' | translate)
                  "
                >
                  <!-- Slot Content -->
                  <div
                    class="relative z-10 flex flex-col items-center justify-center w-full py-2.5 px-2 text-center"
                  >
                    @if (slot.route) {
                      <div
                        class="flex flex-col items-center gap-1 w-full max-w-[200px]"
                      >
                        <app-grade
                          [grade]="slot.route.grade"
                          [kind]="slot.route.climbing_kind"
                          [size]="'s'"
                        />
                        <span
                          class="text-[9px] font-bold truncate block w-full leading-tight uppercase opacity-80 hover:underline"
                          (click.zoneless)="
                            $event.stopPropagation(); goToRoute(slot.route!)
                          "
                        >
                          {{ slot.route.name }}
                        </span>
                        @if (slot.isCompleted && slot.ascent) {
                          @let ascent = slot.ascent;
                          <div
                            class="flex flex-col items-center gap-1 leading-none pt-1"
                          >
                            <app-ascent-type
                              [type]="ascent.type"
                              size="xs"
                              class="scale-90"
                            />
                            <span
                              class="text-[9px] font-bold text-(--tui-status-positive)"
                            >
                              +{{ ascent.score }} {{ 'points' | translate }}
                            </span>
                          </div>
                        }
                      </div>
                    } @else {
                      <tui-icon
                        icon="@tui.plus"
                        class="opacity-20 group-hover:opacity-50"
                      />
                      <span
                        class="text-[8px] opacity-40 uppercase font-medium"
                        >{{ slot.expectedGradeLabel }}</span
                      >
                    }
                  </div>
                </div>
              }
            </div>
          }
        </div>
      </tui-scrollbar>
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }

    :host.hidden {
      display: none !important;
    }

    .pyramid-container {
      perspective: 1000px;
      width: 100%;
      min-width: max-content;
      max-width: 1000px;
      margin: 0 auto;
    }

    .pyramid-level {
      display: flex;
      flex-wrap: nowrap;
      justify-content: center;
      gap: 1.5rem;
      width: fit-content;
      margin: 0 auto;
    }

    .pyramid-slot {
      flex: 1 1 0%;
      min-width: 120px;
      width: max-content;
      min-height: 56px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      border-radius: 16px;
      padding: 0 1rem;
    }

    .pyramid-slot.is-completed {
      box-shadow: 0 0 15px var(--tui-status-positive-pale);
    }

    .pyramid-slot.is-locked {
      opacity: 0.3;
      cursor: not-allowed;
      filter: grayscale(1);
    }

    .pyramid-slot.is-locked:hover .absolute.inset-0 {
      scale: 1;
      background: var(--tui-background-neutral-1);
    }

    @media (max-width: 600px) {
      .pyramid-level {
        gap: 0.5rem;
        margin: 0 auto;
      }
      .pyramid-slot {
        min-width: 80px;
        flex: 1 1 0%;
        min-height: 48px;
        padding: 0 0.5rem;
      }
      .pyramid-slot span {
        font-size: 8px;
      }
    }
  `,
})
export class PyramidComponent implements AfterViewInit {
  userId = input.required<string>();
  startingYear = input<number | null | undefined>(null);

  protected readonly kindOptions = PYRAMID_KIND_OPTIONS;
  protected readonly kindLabelKeys = PYRAMID_KIND_LABEL_KEYS;

  readonly isOwner = computed(
    () => this.userId() === this.supabase.authUserId(),
  );

  readonly hasData = computed(() => {
    const data = this.slotsResource.value() || [];
    return data.some((slot) => !!slot.route_id);
  });

  private filterState = inject(FilterStateService);
  private userProfilesService = inject(UserProfilesService);
  protected supabase = inject(SupabaseService);
  private dialogs = inject(TuiDialogService);
  private translate = inject(TranslateService);
  private toast = inject(ToastService);
  private router = inject(Router);
  private readonly isBrowser = inject(IS_BROWSER);

  readonly selectedKind = this.filterState.projectsClimbingKind;

  protected readonly kindStringify = (kind: ClimbingKind): string => {
    const key = this.kindLabelKeys[kind];
    return key ? this.translate.instant(key) : kind;
  };

  protected onKindChange(kind: ProjectClimbingKind | null): void {
    if (kind) {
      this.filterState.projectsClimbingKind.set(kind);
    }
  }

  protected readonly pyramidContainer =
    viewChild<ElementRef<HTMLDivElement>>('pyramidContainer');
  private readonly pyramidSlots = viewChildren<ElementRef<HTMLElement>>('slot');

  isCentered = signal(false);

  isLoading = computed(
    () =>
      this.slotsResource.isLoading() ||
      this.completedRoutesResource.isLoading() ||
      (!this.isCentered() && this.isBrowser),
  );

  currentYear = new Date().getFullYear();
  selectedYear = signal<number>(this.currentYear);

  constructor() {
    effect(() => {
      // Trigger when year or climbing kind changes
      this.selectedYear();
      this.selectedKind();
      if (this.isBrowser) {
        this.isCentered.set(false);
        setTimeout(() => this.centerPyramid(), 100);
      }
    });

    effect(() => {
      // Re-center when data actually arrives and potentially changes widths
      const slots = this.slotsResource.value();
      if (slots && this.isBrowser) {
        setTimeout(() => this.centerPyramid(), 150);
      }
    });
  }

  ngAfterViewInit(): void {
    if (this.isBrowser) {
      setTimeout(() => this.centerPyramid(), 50);
    }
  }

  private centerPyramid(): void {
    const peak = this.pyramidSlots()[0]?.nativeElement;
    if (peak) {
      peak.scrollIntoView({
        behavior: 'auto',
        inline: 'center',
        block: 'nearest',
      });
      setTimeout(() => this.isCentered.set(true), 50);
    }
  }

  years = computed(() => {
    const start = this.startingYear() || this.currentYear - 14;
    const years: number[] = [];
    for (let y = this.currentYear; y >= start; y--) {
      years.push(y);
    }
    return years;
  });

  slotsResource = resource({
    params: () => ({
      userId: this.userId(),
      year: this.selectedYear(),
      climbingKind: this.selectedKind(),
    }),
    loader: ({ params }) =>
      this.userProfilesService.getPyramidSlots(
        params.userId,
        params.year,
        params.climbingKind,
      ),
  });

  completedRoutesResource = resource({
    params: () => ({ userId: this.userId(), year: this.selectedYear() }),
    loader: async ({ params }) => {
      if (!this.isBrowser) return [];
      await this.supabase.whenReady();
      const { data, error } = await this.supabase.client
        .from('route_ascents')
        .select('route_id, type, grade, route:routes(grade)')
        .eq('user_id', params.userId)
        .neq('type', AscentTypes.ATTEMPT)
        .gte('date', `${params.year}-01-01`)
        .lte('date', `${params.year}-12-31`);

      if (error) {
        console.error(
          '[PyramidComponent] Error getting completed routes:',
          error,
        );
        return [];
      }
      return data || [];
    },
  });

  // Map of routeId -> Ascent info for completed routes
  completedRoutesMap = computed(() => {
    const ascents = this.completedRoutesResource.value() || [];
    const map: Record<number, { score: number; type: AscentType }> = {};
    ascents.forEach((a) => {
      if (a.route_id && a.type !== AscentTypes.ATTEMPT) {
        const type = (a.type || AscentTypes.RP) as AscentType;
        const gradeId =
          a.grade || (a.route as { grade: number } | null)?.grade || 0;
        if (gradeId) {
          const score = getScore(gradeId, type);
          if (!map[a.route_id] || score > map[a.route_id].score) {
            map[a.route_id] = { score, type };
          }
        }
      }
    });
    return map;
  });

  pyramidLevels = computed<PyramidLevel[]>(() => {
    const data = this.slotsResource.value() || [];
    const year = this.selectedYear();
    const userId = this.userId();
    const completedMap = this.completedRoutesMap();
    const isOwner = this.isOwner();
    const kind = this.selectedKind();

    const structure = [
      { level: 1, slotsCount: 1 },
      { level: 2, slotsCount: 2 },
      { level: 3, slotsCount: 3 },
      { level: 4, slotsCount: 5 },
      { level: 5, slotsCount: 6 },
    ];

    // Calc deduced top grade once
    let deducedTopGrade: number | undefined;
    for (const s of structure) {
      const filledSlot = data.find((d) => d.level === s.level && !!d.route);
      if (filledSlot?.route) {
        deducedTopGrade = filledSlot.route.grade + (s.level - 1);
        break;
      }
    }

    const levels = structure.map((s) => {
      const slots = Array.from({ length: s.slotsCount }, (_, i) => {
        const found = data.find((d) => d.level === s.level && d.position === i);
        const slotData = found || {
          id: '',
          user_id: userId,
          year: year,
          climbing_kind: kind,
          level: s.level,
          position: i,
          route_id: null,
          created_at: '',
          updated_at: '',
          route: null,
        };

        const isCompleted = !!(
          slotData.route_id && completedMap[slotData.route_id]
        );
        const ascent = slotData.route_id
          ? completedMap[slotData.route_id]
          : undefined;

        let expectedGradeLabel = '';
        if (!slotData.route && deducedTopGrade) {
          const expectedGrade = deducedTopGrade - (s.level - 1);
          const label =
            GRADE_NUMBER_TO_LABEL[expectedGrade as VERTICAL_LIFE_GRADES] || '';
          expectedGradeLabel =
            kind === ClimbingKinds.BOULDER ? label.toUpperCase() : label;
        }

        return {
          ...slotData,
          isCompleted,
          ascent,
          expectedGradeLabel,
        };
      });

      return {
        ...s,
        slots,
        hasFilledSlot: slots.some((slot) => !!slot.route_id),
      };
    });

    // Pass 2: canModify
    return levels.map((l, idx) => {
      const prevLevelHasFilledSlot =
        idx > 0 ? levels[idx - 1].hasFilledSlot : true;
      const slots = l.slots.map((slot) => ({
        ...slot,
        canModify:
          isOwner &&
          (!!slot.route_id || l.level === 1 || prevLevelHasFilledSlot),
      }));
      return { ...l, slots };
    });
  });

  canModifySlot(level: number, slot?: UserPyramidSlotDto): boolean {
    if (!this.isOwner()) return false;
    if (slot?.route_id) return true;
    if (level === 1) return true;

    // Check if previous level has at least one slot filled
    const prevLevelSlots =
      this.pyramidLevels().find((l) => l.level === level - 1)?.slots || [];
    return prevLevelSlots.some((s) => !!s.route_id);
  }

  getDeducedTopGrade(): number | undefined {
    const levels = this.pyramidLevels();
    for (const l of levels) {
      const filledSlot = l.slots.find((s) => !!s.route);
      if (filledSlot?.route) {
        return filledSlot.route.grade + (l.level - 1);
      }
    }
    return undefined;
  }

  async onSlotClick(
    level: number,
    position: number,
    slot: PyramidLevel['slots'][number],
  ): Promise<void> {
    if (!slot.canModify) {
      if (slot.route) {
        this.goToRoute(slot.route);
      }
      return;
    }

    const deducedTopGrade = this.getDeducedTopGrade();
    const expectedGrade = deducedTopGrade
      ? deducedTopGrade - (level - 1)
      : undefined;

    // We only restrict expected grade selection if there's actually a route
    // in the pyramid that establishes the baseline. If everything is empty,
    // expectedGrade is undefined.

    // Check if deleting this slot would break the pyramid structure.
    // We cannot delete if:
    // 1. We are NOT level 1 AND
    // 2. We are deleting the last filled slot in the current level AND
    // 3. The next level has at least one filled slot.
    // We CAN always delete level 1, but we'll be forced to replace it with
    // the correctly deduced grade because expectedGrade will be set.
    let canDelete = true;
    if (slot.route_id && level > 1) {
      const currentLevelSlots =
        this.pyramidLevels().find((l) => l.level === level)?.slots || [];
      const filledSlotsInCurrentLevel = currentLevelSlots.filter(
        (s) => !!s.route_id,
      ).length;

      const nextLevelSlots =
        this.pyramidLevels().find((l) => l.level === level + 1)?.slots || [];
      const nextLevelHasFilledSlot = nextLevelSlots.some((s) => !!s.route_id);

      if (filledSlotsInCurrentLevel === 1 && nextLevelHasFilledSlot) {
        canDelete = false;
      }
    }

    const route = await firstValueFrom(
      this.dialogs.open<RouteSearchResult | null>(
        new PolymorpheusComponent(PyramidSlotDialogComponent),
        {
          label: this.translate.instant('pyramid.level') + ' ' + level,
          data: {
            level,
            expectedGrade,
            currentRouteId: slot.route_id,
            currentRoute: slot.route,
            isCompleted: slot.isCompleted,
            ascent: slot.ascent,
            userId: this.userId(),
            year: this.selectedYear(),
            canDelete,
            kind: this.selectedKind(),
          },
          size: 's',
        },
      ),
      { defaultValue: undefined },
    );

    if (route === undefined) return; // Dialog dismissed

    let success = false;
    let errorMessage = '';

    if (route === null) {
      // Remove route
      if (!slot.id) return;
      const result = await this.userProfilesService.deletePyramidSlot(slot.id);
      success = result.success;
      errorMessage = result.error || 'Error deleting slot';
    } else {
      // Add/Update route
      const result = await this.userProfilesService.updatePyramidSlot({
        user_id: this.userId(),
        year: this.selectedYear(),
        climbing_kind: this.selectedKind(),
        level,
        position,
        route_id: route.id,
      });
      success = result.success;
      errorMessage = result.error || 'Error updating slot';
    }

    if (success) {
      this.slotsResource.reload();
    } else if (errorMessage) {
      this.toast.error(errorMessage);
    }
  }

  goToRoute(
    route: RouteDto & { crag?: { slug: string; area?: { slug: string } } },
  ): void {
    const areaSlug = route.crag?.area?.slug;
    const cragSlug = route.crag?.slug;
    const routeSlug = route.slug;

    if (areaSlug && cragSlug && routeSlug) {
      void this.router.navigate(['/area', areaSlug, cragSlug, routeSlug]);
    }
  }
}
