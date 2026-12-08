import {
  AfterViewInit,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  resource,
  signal,
  viewChildren,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import {
  TuiAppearance,
  TuiDataList,
  TuiDropdown,
  TuiHint,
  TuiInput,
  TuiScrollbar,
} from '@taiga-ui/core';
import {
  TuiChevron,
  TuiDataListWrapper,
  TuiSelect,
  TuiSkeleton,
} from '@taiga-ui/kit';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import {
  FilterStateService,
  ProjectClimbingKind,
} from '../../services/filter-state.service';
import { SupabaseService } from '../../services/supabase.service';

import {
  AscentType,
  AscentTypes,
  ClimbingKind,
  ClimbingKinds,
  GRADE_NUMBER_TO_LABEL,
  VERTICAL_LIFE_GRADES,
} from '../../models';

import { getScore } from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';

import { AscentTypeComponent } from '../ascent/ascent-type';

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

export const PYRAMID_STRUCTURE = [
  { level: 1, slotsCount: 1 },
  { level: 2, slotsCount: 2 },
  { level: 3, slotsCount: 3 },
  { level: 4, slotsCount: 5 },
] as const;

const ORDERED_GRADE_NUMBERS: readonly number[] = Object.keys(
  GRADE_NUMBER_TO_LABEL,
)
  .map(Number)
  .filter((grade) => grade > 0)
  .sort((a, b) => a - b);

export interface PyramidRouteRef {
  id: number;
  name: string;
  slug: string;
  grade: number;
  climbing_kind: ClimbingKind;
  crag?: { slug: string; area?: { slug: string } | null } | null;
}

export interface PyramidAscentRow {
  route_id: number | null;
  type: AscentType | null;
  grade: number | null;
  date: string | null;
  route: PyramidRouteRef | null;
}

export interface PyramidProjectRow {
  route_id: number | null;
  created_at: string | null;
  route: PyramidRouteRef | null;
}

export interface PyramidSlot {
  route: PyramidRouteRef | null;
  displayGrade: number | null;
  isCompleted: boolean;
  expectedGradeLabel: string;
  ascent?: { score: number; type: AscentType };
}

export interface PyramidLevel {
  level: number;
  slotsCount: number;
  slots: PyramidSlot[];
  hasFilledSlot: boolean;
}

export function buildAutomaticPyramid(
  ascents: readonly PyramidAscentRow[],
  projects: readonly PyramidProjectRow[],
  kind: ClimbingKind,
  includeProjects: boolean,
): PyramidLevel[] {
  const validGradesSet = new Set(ORDERED_GRADE_NUMBERS);

  // 1. Deduplicate completed ascents for the selected climbing kind, keeping best score per route
  const completedByRouteId = new Map<
    number,
    {
      route: PyramidRouteRef;
      grade: number;
      score: number;
      type: AscentType;
      date: string;
    }
  >();

  for (const row of ascents) {
    if (!row.route_id || !row.route || row.type === AscentTypes.ATTEMPT) {
      continue;
    }
    if (row.route.climbing_kind !== kind) continue;

    const effectiveGrade = row.grade || row.route.grade || 0;
    if (!validGradesSet.has(effectiveGrade)) continue;

    const type = (row.type || AscentTypes.RP) as AscentType;
    const score = getScore(effectiveGrade, type);
    const date = row.date || '';
    const existing = completedByRouteId.get(row.route_id);

    if (
      !existing ||
      score > existing.score ||
      (score === existing.score && date > existing.date)
    ) {
      completedByRouteId.set(row.route_id, {
        route: row.route,
        grade: effectiveGrade,
        score,
        type,
        date,
      });
    }
  }

  // 2. Collect uncompleted projects for the selected climbing kind (current year only)
  const uncompletedProjects: {
    route: PyramidRouteRef;
    grade: number;
    createdAt: string;
  }[] = [];

  if (includeProjects) {
    const seenProjectRouteIds = new Set<number>();
    for (const row of projects) {
      if (!row.route_id || !row.route) continue;
      if (row.route.climbing_kind !== kind) continue;
      if (completedByRouteId.has(row.route_id)) continue;
      if (seenProjectRouteIds.has(row.route_id)) continue;

      const grade = row.route.grade || 0;
      if (!validGradesSet.has(grade)) continue;

      seenProjectRouteIds.add(row.route_id);
      uncompletedProjects.push({
        route: row.route,
        grade,
        createdAt: row.created_at || '',
      });
    }
  }

  // 3. Determine top grade: max between hardest project and hardest completed ascent of the year
  let topGrade: number | undefined;
  for (const ascent of completedByRouteId.values()) {
    if (topGrade === undefined || ascent.grade > topGrade) {
      topGrade = ascent.grade;
    }
  }
  for (const project of uncompletedProjects) {
    if (topGrade === undefined || project.grade > topGrade) {
      topGrade = project.grade;
    }
  }

  const topIndex =
    topGrade !== undefined ? ORDERED_GRADE_NUMBERS.indexOf(topGrade) : -1;

  // 4. Fill each level from topGrade downwards: completed ascents first (green), then projects, then empty slots
  return PYRAMID_STRUCTURE.map((s) => {
    const gradeIndex = topIndex >= 0 ? topIndex - (s.level - 1) : -1;
    const expectedGrade =
      gradeIndex >= 0 ? ORDERED_GRADE_NUMBERS[gradeIndex] : undefined;

    const rawLabel =
      expectedGrade !== undefined
        ? GRADE_NUMBER_TO_LABEL[expectedGrade as VERTICAL_LIFE_GRADES] || ''
        : '';
    const expectedGradeLabel =
      kind === ClimbingKinds.BOULDER ? rawLabel.toUpperCase() : rawLabel;

    const levelCompleted =
      expectedGrade !== undefined
        ? Array.from(completedByRouteId.values())
            .filter((item) => item.grade === expectedGrade)
            .sort(
              (a, b) =>
                b.score - a.score ||
                b.date.localeCompare(a.date) ||
                a.route.name.localeCompare(b.route.name),
            )
        : [];

    const levelProjects =
      expectedGrade !== undefined
        ? uncompletedProjects
            .filter((item) => item.grade === expectedGrade)
            .sort(
              (a, b) =>
                b.createdAt.localeCompare(a.createdAt) ||
                a.route.name.localeCompare(b.route.name),
            )
        : [];

    const filledSlots: PyramidSlot[] = [
      ...levelCompleted.map((item) => ({
        route: item.route,
        displayGrade: item.grade,
        isCompleted: true,
        expectedGradeLabel,
        ascent: { score: item.score, type: item.type },
      })),
      ...levelProjects.map((item) => ({
        route: item.route,
        displayGrade: item.grade,
        isCompleted: false,
        expectedGradeLabel,
      })),
    ].slice(0, s.slotsCount);

    const slots: PyramidSlot[] = Array.from(
      { length: s.slotsCount },
      (_, i) => {
        return (
          filledSlots[i] || {
            route: null,
            displayGrade: null,
            isCompleted: false,
            expectedGradeLabel,
          }
        );
      },
    );

    return {
      level: s.level,
      slotsCount: s.slotsCount,
      slots,
      hasFilledSlot: slots.some((slot) => !!slot.route),
    };
  });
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
      <div class="flex items-center sm:justify-end gap-2 w-full">
        <tui-textfield
          tuiChevron
          class="flex-1 min-w-0 sm:flex-none sm:w-40"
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

        <tui-textfield
          tuiChevron
          class="w-28 shrink-0 sm:w-32"
          tuiTextfieldSize="m"
        >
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
      @if (!isLoading() && !hasData()) {
        <div
          class="flex items-center justify-center min-h-[260px] text-center opacity-50"
        >
          {{ 'statistics.noData' | translate }}
        </div>
      } @else {
        <tui-scrollbar class="w-full">
          <div
            class="pyramid-container flex flex-col items-center gap-4 min-h-[320px] pb-6"
            [class.opacity-0]="!isCentered() && !isLoading()"
          >
            @for (level of pyramidLevels(); track level.level) {
              <div class="pyramid-level flex justify-center gap-2 w-full">
                @for (slot of level.slots; track $index) {
                  <div
                    #slot
                    class="pyramid-slot relative group transition-all duration-300 rounded-xl shadow-sm"
                    [class.cursor-pointer]="!!slot.route"
                    [class.hover:scale-105]="!!slot.route"
                    [class.is-empty]="!slot.route"
                    [class.is-completed]="slot.isCompleted"
                    [tuiSkeleton]="isLoading()"
                    [tuiAppearance]="slot.isCompleted ? 'positive' : 'neutral'"
                    [tuiAppearanceState]="
                      isLoading() ? null : slot.isCompleted ? 'active' : null
                    "
                    [attr.tabindex]="slot.route ? 0 : null"
                    (click)="onSlotClick(slot)"
                    (keydown.enter)="onSlotClick(slot)"
                    [tuiHint]="
                      slot.route
                        ? slot.route.name
                        : slot.expectedGradeLabel ||
                          ('pyramid.emptySlot' | translate)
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
                            [grade]="slot.displayGrade ?? slot.route.grade"
                            [kind]="slot.route.climbing_kind"
                            [size]="'s'"
                          />
                          <span
                            class="text-[9px] font-bold truncate block w-full leading-tight uppercase opacity-80 group-hover:underline"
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
                        <span
                          class="text-xs opacity-40 uppercase font-semibold tracking-wide"
                        >
                          {{ slot.expectedGradeLabel }}
                        </span>
                      }
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        </tui-scrollbar>
      }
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
      max-width: 900px;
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

    .pyramid-slot.is-empty {
      opacity: 0.65;
    }

    .pyramid-slot.is-completed {
      box-shadow: 0 0 15px var(--tui-status-positive-pale);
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
  routeSelected = output<void>();

  protected readonly kindOptions = PYRAMID_KIND_OPTIONS;
  protected readonly kindLabelKeys = PYRAMID_KIND_LABEL_KEYS;

  private filterState = inject(FilterStateService);
  protected supabase = inject(SupabaseService);
  private translate = inject(TranslateService);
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

  private readonly pyramidSlots = viewChildren<ElementRef<HTMLElement>>('slot');

  isCentered = signal(false);

  currentYear = new Date().getFullYear();
  selectedYear = signal<number>(this.currentYear);

  years = computed(() => {
    const start = this.startingYear() || this.currentYear - 14;
    const years: number[] = [];
    for (let y = this.currentYear; y >= start; y--) {
      years.push(y);
    }
    return years;
  });

  projectsResource = resource({
    params: () => ({ userId: this.userId() }),
    loader: async ({ params }): Promise<PyramidProjectRow[]> => {
      if (!this.isBrowser || !params.userId) return [];
      await this.supabase.whenReady();
      const { data, error } = await this.supabase.client
        .from('route_projects')
        .select(
          'route_id, created_at, route:routes(id, name, slug, grade, climbing_kind, crag:crags(slug, area:areas(slug)))',
        )
        .eq('user_id', params.userId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('[PyramidComponent] Error getting projects:', error);
        return [];
      }
      return (data as unknown as PyramidProjectRow[]) || [];
    },
  });

  completedRoutesResource = resource({
    params: () => ({ userId: this.userId(), year: this.selectedYear() }),
    loader: async ({ params }): Promise<PyramidAscentRow[]> => {
      if (!this.isBrowser || !params.userId) return [];
      await this.supabase.whenReady();
      const { data, error } = await this.supabase.client
        .from('route_ascents')
        .select(
          'route_id, type, grade, date, route:routes(id, name, slug, grade, climbing_kind, crag:crags(slug, area:areas(slug)))',
        )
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
      return (data as unknown as PyramidAscentRow[]) || [];
    },
  });

  isLoading = computed(
    () =>
      this.completedRoutesResource.isLoading() ||
      (this.selectedYear() === this.currentYear &&
        this.projectsResource.isLoading()),
  );

  pyramidLevels = computed<PyramidLevel[]>(() =>
    buildAutomaticPyramid(
      this.completedRoutesResource.value() || [],
      this.projectsResource.value() || [],
      this.selectedKind(),
      this.selectedYear() === this.currentYear,
    ),
  );

  readonly hasData = computed(() =>
    this.pyramidLevels().some((level) => level.hasFilledSlot),
  );

  constructor() {
    effect(() => {
      // Trigger re-center when year, climbing kind, or data changes
      this.selectedYear();
      this.selectedKind();
      this.pyramidLevels();
      if (this.isBrowser) {
        this.isCentered.set(false);
        setTimeout(() => this.centerPyramid(), 100);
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
    } else {
      this.isCentered.set(true);
    }
  }

  protected onSlotClick(slot: PyramidSlot): void {
    if (slot.route) {
      this.goToRoute(slot.route);
    }
  }

  goToRoute(route: PyramidRouteRef): void {
    const areaSlug = route.crag?.area?.slug;
    const cragSlug = route.crag?.slug;
    const routeSlug = route.slug;

    if (areaSlug && cragSlug && routeSlug) {
      this.routeSelected.emit();
      void this.router.navigate(['/area', areaSlug, cragSlug, routeSlug]);
    }
  }
}
