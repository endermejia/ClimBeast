import {
  Component,
  computed,
  effect,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';

import { IndoorService } from '../../services/indoor.service';
import { SupabaseService } from '../../services/supabase.service';

import { ChartAscentsByGradeComponent } from '../../components/charts/chart-ascents-by-grade';
import { ChartAscentsByStyleComponent } from '../../components/charts/chart-ascents-by-style';

import {
  GRADE_NUMBER_TO_LABEL,
  RouteAscentWithExtras,
  VERTICAL_LIFE_GRADES,
} from '../../models';

import { safeResourceValue } from '../../utils';

import { IS_BROWSER } from '../../app/is-browser';

@Component({
  selector: 'app-route-info-hint',
  imports: [ChartAscentsByGradeComponent, ChartAscentsByStyleComponent],
  host: {
    class: 'block w-80 max-w-full',
    '[attr.data-hint-loading]': 'isReady() ? null : ""',
    '[attr.data-hint-ready]': 'isReady() ? "" : null',
  },
  template: `
    <div
      class="w-full p-2 text-(--tui-text-primary) overflow-hidden min-w-0 flex flex-col gap-3"
    >
      <app-chart-ascents-by-grade
        [ascents]="ascents()"
        [gradeLabel]="gradeLabel()"
        [loading]="ascentsResource.isLoading()"
        class="w-full"
      />
      @if (!ascentsResource.isLoading() && ascents().length > 0) {
        <app-chart-ascents-by-style [ascents]="ascents()" class="w-full" />
      }
    </div>
  `,
})
export class RouteInfoHintComponent {
  routeId = input<number | string | null | undefined>();
  isIndoor = input<boolean>(false);
  grade = input<number | null | undefined>();

  private readonly supabase = inject(SupabaseService);
  private readonly indoor = inject(IndoorService);
  private readonly isBrowser = inject(IS_BROWSER);

  readonly gradeLabel = computed(() => {
    const g = this.grade();
    return g !== undefined && g !== null
      ? (GRADE_NUMBER_TO_LABEL[g as VERTICAL_LIFE_GRADES] ?? '?')
      : '?';
  });

  protected readonly ascentsResource = resource({
    params: () => ({
      routeId: this.routeId(),
      isIndoor: this.isIndoor(),
    }),
    loader: async ({ params }) => {
      const { routeId, isIndoor } = params;
      if (!routeId) return [];
      await this.supabase.whenReady();

      if (isIndoor) {
        return (await this.indoor.getRouteAscents(
          String(routeId),
        )) as unknown as RouteAscentWithExtras[];
      }

      const client = await this.supabase.getClient();
      const { data, error } = await client
        .from('route_ascents')
        .select('*')
        .eq('route_id', Number(routeId))
        .order('date', { ascending: false });

      if (error) {
        console.error('[RouteInfoHint] Error loading route ascents:', error);
        return [];
      }

      return (data || []) as unknown as RouteAscentWithExtras[];
    },
  });

  protected readonly ascents = computed(
    // `value()` throws when the query failed (offline) → degrade to [].
    () => safeResourceValue(this.ascentsResource) ?? [],
  );

  protected readonly isReady = signal(false);

  constructor() {
    effect((onCleanup) => {
      if (this.ascentsResource.isLoading()) {
        this.isReady.set(false);
        return;
      }

      if (!this.isBrowser || typeof requestAnimationFrame === 'undefined') {
        this.isReady.set(true);
        return;
      }

      let frame1: number | null = null;
      let frame2: number | null = null;

      frame1 = requestAnimationFrame(() => {
        frame1 = null;
        frame2 = requestAnimationFrame(() => {
          frame2 = null;
          this.isReady.set(true);
        });
      });

      onCleanup(() => {
        if (frame1 !== null) cancelAnimationFrame(frame1);
        if (frame2 !== null) cancelAnimationFrame(frame2);
      });
    });
  }
}
