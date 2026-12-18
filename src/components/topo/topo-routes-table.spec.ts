import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it } from 'vitest';

import { AscentsService } from '../../services/ascents.service';
import { RoutesService } from '../../services/routes.service';

import { TopoRoutesTableComponent } from './topo-routes-table';
import type { TopoRouteRow } from './topo.types';

function createMockTopoRouteRow(
  routeId: number,
  name = `Route ${routeId}`,
): TopoRouteRow {
  return {
    index: 0,
    name,
    grade: 15,
    slug: `route-${routeId}`,
    height: 12,
    moves: 20,
    climbed: false,
    project: false,
    link: ['/route', `${routeId}`],
    _ref: {
      topo_id: 1,
      route_id: routeId,
      order: 1,
      route: {
        id: routeId,
        name,
        grade: '6a',
        climbing_kind: 'sport',
        own_ascent: null,
      },
    } as unknown as TopoRouteRow['_ref'],
  };
}

@Component({
  standalone: true,
  imports: [TopoRoutesTableComponent],
  template: `
    <app-topo-routes-table
      [sortedTableData]="data()"
      [columns]="columns()"
      [isMobile]="isMobile()"
      [isIndoor]="isIndoor()"
      [hasAccess]="true"
      [selectedRouteId]="selectedRouteId()"
      [sorter]="sorter"
      [topoId]="1"
    />
  `,
})
class TestHostComponent {
  data = signal<TopoRouteRow[]>([
    createMockTopoRouteRow(101, 'Via Uno'),
    createMockTopoRouteRow(102, 'Via Dos'),
  ]);
  columns = signal<string[]>(['name']);
  isMobile = signal(false);
  isIndoor = signal(false);
  selectedRouteId = signal<number | null>(null);
  sorter = () => 0;
}

describe('TopoRoutesTableComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        {
          provide: AscentsService,
          useValue: {
            ascentInfo: signal({
              attempt: {
                icon: '@tui.circle-dashed',
                background: 'var(--tui-status-neutral)',
                backgroundSubtle: 'var(--tui-status-neutral-pale)',
              },
              rp: {
                icon: '@tui.circle',
                background: 'var(--tui-status-negative)',
                backgroundSubtle: 'var(--tui-status-positive-pale)',
              },
              default: {
                icon: '@tui.circle',
                background: '',
                backgroundSubtle: 'transparent',
              },
            }),
            viewAscent: () => undefined,
          },
        },
        {
          provide: RoutesService,
          useValue: { toggleProject: () => Promise.resolve() },
        },
      ],
    }).compileComponents();
  });

  it('does not display route link button on any row when no route is selected', async () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const linkButtons = fixture.nativeElement.querySelectorAll(
      'td a[iconstart="@tui.arrow-up-right"], td a[data-icon-start="tui"]',
    );
    expect(linkButtons.length).toBe(0);
  });

  it('displays route link button only on the selected route row', async () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.componentInstance.selectedRouteId.set(102);
    fixture.detectChanges();
    await fixture.whenStable();

    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);

    const firstRowLink = rows[0].querySelector('a');
    const secondRowLink = rows[1].querySelector('a');

    expect(firstRowLink).toBeNull();
    expect(secondRowLink).not.toBeNull();
    expect(secondRowLink?.getAttribute('href')).toBe('/route/102');
  });

  describe('actions column (project vs ascent)', () => {
    it('shows attempt button with dropdown when route has attempt ascent and is a project', async () => {
      const fixture = TestBed.createComponent(TestHostComponent);
      fixture.componentInstance.columns.set(['name', 'actions']);
      const row = createMockTopoRouteRow(101, 'Via Proyecto');
      row.project = true;
      row.climbed = false;
      row._ref.route.own_ascent = {
        id: 10,
        type: 'attempt',
      } as unknown as TopoRouteRow['_ref']['route']['own_ascent'];
      fixture.componentInstance.data.set([row]);
      fixture.detectChanges();
      await fixture.whenStable();

      const ascentBtn = fixture.nativeElement.querySelector(
        'app-button-ascent-type',
      );
      const actionBtn = fixture.nativeElement.querySelector(
        'tbody tr td:last-child button',
      );

      expect(ascentBtn).toBeNull();
      expect(actionBtn).not.toBeNull();
      expect(actionBtn?.getAttribute('data-appearance')).toBe('neutral');
      expect(actionBtn?.getAttribute('data-mode')).toBe('checked');
    });

    it('shows ascent button when route has attempt ascent and is not a project', async () => {
      const fixture = TestBed.createComponent(TestHostComponent);
      fixture.componentInstance.columns.set(['name', 'actions']);
      const row = createMockTopoRouteRow(101, 'Via Intento');
      row.project = false;
      row.climbed = false;
      row._ref.route.own_ascent = {
        id: 10,
        type: 'attempt',
      } as unknown as TopoRouteRow['_ref']['route']['own_ascent'];
      fixture.componentInstance.data.set([row]);
      fixture.detectChanges();
      await fixture.whenStable();

      const ascentBtn = fixture.nativeElement.querySelector(
        'app-button-ascent-type',
      );
      const directButton = fixture.nativeElement.querySelector(
        'tbody tr td:last-child > button',
      );

      expect(ascentBtn).not.toBeNull();
      expect(directButton).toBeNull();
    });

    it('shows ascent button when route was climbed even if project is true', async () => {
      const fixture = TestBed.createComponent(TestHostComponent);
      fixture.componentInstance.columns.set(['name', 'actions']);
      const row = createMockTopoRouteRow(101, 'Via Encadenada');
      row.project = true;
      row.climbed = true;
      row._ref.route.own_ascent = {
        id: 10,
        type: 'rp',
      } as unknown as TopoRouteRow['_ref']['route']['own_ascent'];
      fixture.componentInstance.data.set([row]);
      fixture.detectChanges();
      await fixture.whenStable();

      const ascentBtn = fixture.nativeElement.querySelector(
        'app-button-ascent-type',
      );
      const directButton = fixture.nativeElement.querySelector(
        'tbody tr td:last-child > button',
      );

      expect(ascentBtn).not.toBeNull();
      expect(directButton).toBeNull();
    });
  });

  it('shows the foot-rule indication next to the moves on indoor rows', async () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.componentInstance.isIndoor.set(true);
    fixture.componentInstance.columns.set(['index', 'grade', 'name']);
    const byType = createMockTopoRouteRow(101, 'Via Tipos');
    byType._ref.path = {
      points: [],
      foot_rule: 'type',
      foot_types: ['wooden', '#3B82F6'],
    };
    const campus = createMockTopoRouteRow(102, 'Via Campus');
    campus._ref.path = { points: [], foot_rule: 'campus' };
    const marked = createMockTopoRouteRow(103, 'Via Marcados');
    marked._ref.path = { points: [], foot_rule: 'marked' };
    fixture.componentInstance.data.set([byType, campus, marked]);
    fixture.detectChanges();
    await fixture.whenStable();

    const hints = fixture.nativeElement.querySelectorAll(
      '[data-foot-rule-hint]',
    );
    expect(hints.length).toBe(2);
    expect(hints[0].getAttribute('data-foot-rule')).toBe('type');
    expect(hints[0].textContent).toContain('autoRoutes.footRule.wooden');
    expect(hints[0].textContent).toContain('autoRoutes.footOnly.blue');
    expect(hints[1].getAttribute('data-foot-rule')).toBe('campus');
    expect(hints[1].textContent).toContain('autoRoutes.footRule.campus');
  });

  it('compacts height and moves under bold name without horizontal table scroll', async () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.componentInstance.columns.set([
      'index',
      'grade',
      'name',
      'height',
      'moves',
      'actions',
    ]);
    fixture.componentInstance.isIndoor.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const hostEl = fixture.nativeElement as HTMLElement;
    const tableEl = hostEl.querySelector('table') as HTMLTableElement;
    expect(tableEl.classList.contains('table-fixed')).toBe(true);
    expect(tableEl.classList.contains('min-w-max')).toBe(false);
    expect(hostEl.querySelector('.sticky-col-right')).toBeNull();

    const headerCols = Array.from(hostEl.querySelectorAll('thead th')).map(
      (th) => th.getAttribute('data-col'),
    );
    expect(headerCols).toEqual(['index', 'grade', 'name', 'actions']);

    const nameCell = hostEl.querySelector('td[data-col="name"]') as HTMLElement;
    const nameSpan = nameCell.querySelector('span.font-bold\\!') as HTMLElement;
    expect(nameSpan?.textContent?.trim()).toBe('Via Uno');
    expect(nameCell.textContent).toContain('12m');
    expect(nameCell.textContent).toContain('20');
  });

  it('renders gradeShort header without truncation and with widened width on mobile and desktop', async () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.componentInstance.columns.set([
      'index',
      'grade',
      'name',
      'actions',
    ]);
    fixture.componentInstance.isMobile.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const hostEl = fixture.nativeElement as HTMLElement;
    const gradeTh = hostEl.querySelector('th[data-col="grade"]') as HTMLElement;
    const gradeSpan = gradeTh.querySelector('span') as HTMLSpanElement;

    expect(gradeSpan.textContent?.trim()).toBe('gradeShort');
    expect(gradeSpan.classList.contains('truncate')).toBe(false);
    expect(gradeSpan.classList.contains('whitespace-nowrap')).toBe(true);
    expect(gradeSpan.classList.contains('shrink-0')).toBe(true);
    expect(gradeTh.classList.contains('w-14!')).toBe(false);
    expect(gradeTh.classList.contains('w-18!')).toBe(true);

    fixture.componentInstance.isMobile.set(false);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(gradeSpan.classList.contains('truncate')).toBe(false);
    expect(gradeSpan.classList.contains('whitespace-nowrap')).toBe(true);
    expect(gradeTh.classList.contains('w-14!')).toBe(false);
    expect(gradeTh.classList.contains('w-20!')).toBe(true);
  });

  it('shows route crag name subtitle only when topo spans multiple crags', async () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    const rowOasis = createMockTopoRouteRow(201, 'Via Uno');
    rowOasis._ref.route.crag_id = 4653;
    rowOasis._ref.route.crag_name = 'Oasis';
    const rowAlgarrobo = createMockTopoRouteRow(202, 'Via Dos');
    rowAlgarrobo._ref.route.crag_id = 4736;
    rowAlgarrobo._ref.route.crag_name = 'Algarrobo';

    // Single crag: crag name should not render
    fixture.componentInstance.data.set([rowOasis]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Oasis',
    );

    // Multiple crags: each row shows its crag name
    fixture.componentInstance.data.set([rowOasis, rowAlgarrobo]);
    fixture.detectChanges();
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Oasis');
    expect(text).toContain('Algarrobo');
  });
});
