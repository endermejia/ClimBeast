import {
  computed,
  Directive,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  Signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  TuiSortDirection,
  type TuiTableSortChange,
} from '@taiga-ui/addon-table';
import type { TuiComparator } from '@taiga-ui/addon-table/types';
import { TuiDialogService } from '@taiga-ui/core';

import { TranslateService } from '@ngx-translate/core';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { AscentsService } from '../../services/ascents.service';
import { BreadcrumbsService } from '../../services/breadcrumbs.service';
import { IndoorDataService } from '../../services/indoor-data.service';
import { OutdoorDataService } from '../../services/outdoor-data.service';
import { RoutesService } from '../../services/routes.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';
import { ToposService } from '../../services/topos.service';

import type { SectionHeaderAction } from '../../components/ui/section-header';

import {
  GRADE_NUMBER_TO_LABEL,
  ORDERED_GRADE_VALUES,
  PROJECT_GRADE_LABEL,
  type TopoDetail,
  type TopoListItem,
  type TopoRouteRow,
  type TopoRouteWithRoute,
  type VERTICAL_LIFE_GRADES,
} from '../../models';

import {
  getRouteStyleProperties,
  getRouteStrokeWidth,
  getPointsString as getPointsStringUtil,
  isRouteClimbed,
} from '../../utils/topo-styles.utils';

import { IS_BROWSER } from '../../app/is-browser';

@Directive()
export abstract class TopoPageBase {
  protected readonly outdoorData = inject(OutdoorDataService);
  protected readonly indoorData = inject(IndoorDataService);
  protected readonly breadcrumbsService = inject(BreadcrumbsService);
  protected readonly supabase = inject(SupabaseService);
  protected readonly ascentsService = inject(AscentsService);
  protected readonly toposService = inject(ToposService);

  protected readonly routesService = inject(RoutesService);
  protected readonly router = inject(Router);
  protected readonly isBrowser = inject(IS_BROWSER);
  protected readonly dialogs = inject(TuiDialogService);
  protected readonly appDialogs = inject(AppDialogsService);
  protected readonly translate = inject(TranslateService);
  protected readonly toast = inject(ToastService);

  abstract isIndoor: Signal<boolean>;

  countrySlug = input<string | undefined>(undefined);
  areaSlug = input<string | undefined>(undefined);
  cragSlug = input<string | undefined>(undefined);
  centerSlug = input<string | undefined>(undefined);
  id = input<string | undefined>();
  sectorSlug = input<string | undefined>();
  route = input<string | undefined>(undefined);

  private lastTopoIdForSelection: string | null = null;
  private lastAppliedRouteQueryKey: string | null = null;

  protected readonly topo = computed(() => {
    const expectedId = this.id() ? String(this.id()) : null;
    const detail = this.isIndoor()
      ? this.indoorData.topoDetail()
      : this.outdoorData.topoDetail();
    if (!detail) return null;
    if (expectedId && String(detail.id) !== expectedId) return null;
    return detail;
  });
  protected readonly isTopoLoading = computed(() => {
    const expectedId = this.id() ? String(this.id()) : null;
    const selectedId = this.isIndoor()
      ? this.indoorData.selectedTopoId()
      : this.outdoorData.selectedTopoId();
    if (expectedId && selectedId !== expectedId) return true;
    return this.isIndoor()
      ? this.indoorData.topoDetailResource.isLoading()
      : this.outdoorData.topoDetailResource.isLoading();
  });
  protected readonly crag = this.outdoorData.cragDetail;
  protected readonly allAreaTopos = computed(() => {
    return this.isIndoor()
      ? this.indoorData.centerToposResource.value()
      : this.outdoorData.areaTopos();
  });

  protected readonly selectedRouteId = signal<string | number | null>(null);
  protected readonly hoveredRouteId = signal<string | number | null>(null);

  protected readonly selectedRouteInfo = computed(() => {
    const routeId = this.selectedRouteId();
    const topo = this.topo();
    if (!routeId || !topo || !topo.topo_routes) return null;
    return (
      topo.topo_routes.find(
        (r: TopoRouteWithRoute) =>
          r?.route_id === routeId || String(r?.route_id) === String(routeId),
      ) || null
    );
  });

  protected readonly imageRatio = signal(1);

  protected readonly renderedTopoRoutes = computed(() => {
    const t = this.topo();
    if (!t) return [];
    const selectedId = this.selectedRouteId();
    const hoveredId = this.hoveredRouteId();
    const ratio = this.imageRatio();
    const hScale = 1000 / ratio;
    const hasSelection = selectedId !== null && selectedId !== undefined;
    const routes = [...t.topo_routes];
    routes.sort((a, b) => {
      const getPriority = (id: string | number) => {
        if (id === selectedId || String(id) === String(selectedId)) return 2;
        if (id === hoveredId || String(id) === String(hoveredId)) return 1;
        return 0;
      };
      return getPriority(a.route_id) - getPriority(b.route_id);
    });
    return routes.map((tr) => {
      const isSelected =
        tr.route_id === selectedId ||
        String(tr.route_id) === String(selectedId);
      const isHovered =
        tr.route_id === hoveredId || String(tr.route_id) === String(hoveredId);
      const routeColor = this.isIndoor()
        ? (tr.route.color ?? null)
        : tr.route.color || tr.path?.color;
      const style = getRouteStyleProperties(
        isSelected,
        isHovered,
        tr.route.grade,
        routeColor,
        hasSelection,
        isRouteClimbed(tr.route),
      );
      const width = getRouteStrokeWidth(
        isSelected,
        isHovered,
        5,
        'viewer',
        tr.path?.width,
      );
      const pointsString = tr.path
        ? getPointsStringUtil(tr.path.points, 1000, hScale)
        : '';
      return { ...tr, style, width, pointsString };
    });
  });

  protected readonly sortedAreaTopos = computed(() => {
    const topos = this.allAreaTopos() || [];
    return [...topos].sort((a, b) => a.name.localeCompare(b.name));
  });

  protected readonly direction = signal<TuiSortDirection>(TuiSortDirection.Asc);
  protected readonly sorter = signal<TuiComparator<TopoRouteRow>>(() => 0);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.isIndoor()) {
        this.breadcrumbsService.selectedIndoorCenter.set(null);
        this.indoorData.selectedTopoId.set(null);
      }
    });

    effect(() => {
      const t = this.topo();
      if (this.isIndoor() && t) {
        this.breadcrumbsService.selectedIndoorCenter.set({
          id: t.center_id || '',
          name: t.crag?.name || '',
          slug: t.crag?.slug || '',
        } as never);
      }
    });

    effect(() => {
      const topoId = this.id() ? String(this.id()) : null;
      if (this.isIndoor()) {
        const center = this.centerSlug();
        this.indoorData.selectedCenterSlug.set(center || null);
        this.outdoorData.selectTopo(null, null, topoId);
      } else {
        const area = this.areaSlug();
        const crag = this.cragSlug();
        this.indoorData.selectedCenterSlug.set(null);
        this.outdoorData.selectTopo(area || null, crag || null, topoId);
      }
      this.indoorData.selectedTopoId.set(topoId);
    });

    effect(() => {
      const t = this.topo();
      const requestedRoute = this.route();
      if (!t) return;

      const topoId = String(t.id);
      if (this.lastTopoIdForSelection !== topoId) {
        this.lastTopoIdForSelection = topoId;
        this.lastAppliedRouteQueryKey = null;
        if (!requestedRoute) {
          this.selectedRouteId.set(null);
          return;
        }
      }

      if (!requestedRoute) return;

      const key = `${topoId}:${requestedRoute}`;
      if (this.lastAppliedRouteQueryKey === key) return;

      const match = t.topo_routes?.find(
        (tr: TopoRouteWithRoute) =>
          String(tr.route_id) === String(requestedRoute),
      );
      if (match) {
        this.lastAppliedRouteQueryKey = key;
        untracked(() => this.onRouteParamSelected(match.route_id));
        this.selectedRouteId.set(match.route_id);
      }
    });

    effect(() => {
      if (!this.isBrowser) return;
      if (this.isTopoLoading()) return;
      const t = this.topo();
      if (!t) {
        if (!navigator.onLine) return;
        this.router.navigateByUrl('/page-not-found');
      }
    });
  }

  protected onRouteParamSelected(_routeId: string | number): void {
    // Hook for subclasses (e.g. topo filter reset)
  }

  protected readonly minGradeIndex = 0;
  protected readonly maxGradeIndex = ORDERED_GRADE_VALUES.length - 2;

  protected matchesTopoFilters(
    climbed: boolean,
    metricValue: number,
    gradeNum: number | null | undefined,
    gradeRange: [number, number],
    metricRange: [number, number],
    maxMetricValue: number,
    showClimbed: boolean,
  ): boolean {
    if (!showClimbed && climbed) {
      return false;
    }
    if (
      maxMetricValue > 0 &&
      (metricRange[0] > 0 || metricRange[1] < maxMetricValue)
    ) {
      if (metricValue < metricRange[0] || metricValue > metricRange[1]) {
        return false;
      }
    }
    if (gradeRange[0] > 0 || gradeRange[1] < this.maxGradeIndex) {
      const gradeLabel =
        GRADE_NUMBER_TO_LABEL[gradeNum as VERTICAL_LIFE_GRADES];
      if (gradeLabel && gradeLabel !== PROJECT_GRADE_LABEL) {
        const idx = ORDERED_GRADE_VALUES.indexOf(gradeLabel);
        if (idx !== -1 && (idx < gradeRange[0] || idx > gradeRange[1])) {
          return false;
        }
      }
    }
    return true;
  }

  protected onSortChange(sort: TuiTableSortChange<TopoRouteRow>): void {
    this.direction.set(sort.sortDirection);
    this.sorter.set(sort.sortComparator || (() => 0));
  }

  protected buildTopoHeaderActions(
    topo: TopoDetail,
    permissions: { canDraw: boolean; canEdit: boolean; canDelete: boolean },
    handlers: {
      onDraw: (topo: TopoDetail) => void;
      onEdit: (topo: TopoDetail) => void;
      onDelete: (topo: TopoDetail) => void;
    },
  ): SectionHeaderAction[] {
    const actions: SectionHeaderAction[] = [];
    if (permissions.canDraw) {
      actions.push({
        label: 'editLines',
        icon: '/image/topo.svg',
        appearance: 'neutral',
        action: () => handlers.onDraw(topo),
      });
    }
    if (permissions.canEdit) {
      actions.push({
        label: 'edit',
        icon: '@tui.square-pen',
        appearance: 'neutral',
        action: () => handlers.onEdit(topo),
      });
      if (permissions.canDelete) {
        actions.push({
          label: 'delete',
          icon: '@tui.trash',
          appearance: 'negative',
          action: () => handlers.onDelete(topo),
        });
      }
    }
    return actions;
  }

  protected mapTopoRouteToRow(
    tr: TopoRouteWithRoute,
    link: string[],
    extra?: Partial<TopoRouteRow>,
  ): TopoRouteRow {
    const r = tr.route;
    return {
      index: tr.number ?? 0,
      name: r.name,
      grade: r.grade,
      height: r.height || null,
      slug: r.slug,
      link,
      climbed: isRouteClimbed(r),
      project: !!r.project,
      ...extra,
      _ref: tr,
    };
  }

  protected mapTopoRoutesForEditor(topo: TopoDetail): TopoRouteWithRoute[] {
    return (topo.topo_routes || []).map((tr, i) => ({
      topo_id: topo.id,
      route_id: tr.route_id,
      number: tr.number ?? i,
      route: tr.route,
      path: tr.path,
      ...(tr.user_creator_id !== undefined
        ? { user_creator_id: tr.user_creator_id }
        : {}),
    })) as TopoRouteWithRoute[];
  }

  protected confirmDeleteTopo(
    topo: TopoDetail,
    onConfirm: () => Promise<unknown>,
  ): void {
    if (!this.isBrowser) return;
    void this.appDialogs
      .confirm({
        labelKey: 'topos.deleteTitle',
        contentKey: 'topos.deleteConfirm',
        contentParams: { name: topo.name },
        yesKey: 'delete',
        appearance: 'primary-destructive',
      })
      .then((confirmed) => {
        if (!confirmed) return;
        void onConfirm().catch(() => {
          // noop
        });
      });
  }

  protected navigateToTopo(
    topo: TopoDetail | (TopoListItem & { crag_slug: string }),
  ): void {
    if (this.isIndoor()) {
      void this.router.navigate([
        '/indoor',
        this.centerSlug()!,
        'topo',
        topo.id,
      ]);
    } else {
      const cragSlug =
        'crag_slug' in topo && topo.crag_slug
          ? topo.crag_slug
          : 'crag' in topo && topo.crag?.slug
            ? topo.crag.slug
            : this.cragSlug()!;
      void this.router.navigate([
        '/area',
        this.areaSlug()!,
        cragSlug,
        'topo',
        topo.id,
      ]);
    }
  }
}
