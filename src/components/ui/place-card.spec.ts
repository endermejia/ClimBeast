import { Component, ComponentRef, PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it } from 'vitest';

import { SupabaseService } from '../../services/supabase.service';

import { IS_BROWSER } from '../../app/is-browser';
import { MockSupabaseService } from '../../testing/mock-supabase.service';

import { PlaceCardComponent, PlaceCardItem } from './place-card';

@Component({
  template: `
    <app-place-card appearance="floating">
      <span title>Shell title</span>
      <div content>Shell content</div>
      <div extra>Shell extra</div>
    </app-place-card>
  `,
  imports: [PlaceCardComponent],
})
class ShellHostComponent {}

describe('PlaceCardComponent', () => {
  let fixture: ComponentFixture<PlaceCardComponent>;
  let component: PlaceCardComponent;
  let componentRef: ComponentRef<PlaceCardComponent>;

  const mockArea: Partial<PlaceCardItem> = {
    name: 'El Chorro',
    slug: 'el-chorro',
    crags_count: 12,
    crags: [
      { id: 1, name: 'Amptrax', slug: 'amptrax' },
      { id: 2, name: 'Escalera Árabe', slug: 'escalera-arabe' },
      { id: 3, name: 'Frontales', slug: 'frontales' },
      { id: 4, name: 'Makinodromo', slug: 'makinodromo' },
    ],
    topos_count: 2,
    topos: [
      {
        id: 10,
        name: 'Frontales Izquierda',
        slug: 'frontales-izq',
        crag_slug: 'frontales',
      },
      {
        id: 11,
        name: 'Amptrax Central',
        slug: 'amptrax-central',
        crag_slug: 'amptrax',
      },
    ],
    liked: true,
    grades: { 16: 5, 18: 10 }, // 6a: 5, 6b: 10
  };

  const mockCrag: Partial<PlaceCardItem> = {
    name: 'La Ceja',
    slug: 'la-ceja',
    area_name: 'El Chorro',
    area_slug: 'el-chorro',
    routes_count: 24,
    topos_count: 2,
    approach: 15,
    grades: { 16: 14, 18: 10 },
  };

  const mockIndoor: Partial<PlaceCardItem> = {
    name: 'Boulder Bloc',
    slug: 'boulder-bloc',
    city: 'Madrid',
    routes_count: 40,
    topos: [{ id: 1, name: 'Topo 1', slug: 'topo-1' }],
    grades: { 16: 40 },
  };

  const linksOf = (f: ComponentFixture<unknown>): (string | null)[] =>
    Array.from(f.nativeElement.querySelectorAll('a')).map((a) =>
      (a as HTMLAnchorElement).getAttribute('href'),
    );

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        PlaceCardComponent,
        ShellHostComponent,
        TranslateModule.forRoot(),
      ],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: IS_BROWSER, useValue: true },
        { provide: SupabaseService, useClass: MockSupabaseService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PlaceCardComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
    componentRef.setInput('kind', 'area');
  });

  describe('shell mode (no kind/item)', () => {
    it('should project title, content and extra slots', () => {
      const hostFixture = TestBed.createComponent(ShellHostComponent);
      hostFixture.detectChanges();

      const text = hostFixture.nativeElement.textContent as string;
      expect(text).toContain('Shell title');
      expect(text).toContain('Shell content');
      expect(text).toContain('Shell extra');
    });

    it('should not render the place chart in shell mode', () => {
      const hostFixture = TestBed.createComponent(ShellHostComponent);
      hostFixture.detectChanges();

      expect(
        hostFixture.nativeElement.querySelector('app-chart-routes-by-grade'),
      ).toBeNull();
    });
  });

  describe('place mode', () => {
    it('should create component instance', () => {
      componentRef.setInput('item', mockArea);
      fixture.detectChanges();
      expect(component).toBeTruthy();
    });

    it('should transform item input and set default liked and grades', () => {
      componentRef.setInput('item', { name: 'Rodellar', slug: 'rodellar' });
      fixture.detectChanges();

      const result = component.item();
      expect(result?.name).toBe('Rodellar');
      expect(result?.slug).toBe('rodellar');
      expect(result?.liked).toBe(false);
      expect(result?.grades).toEqual({});
    });

    it('should set custom appearance input', () => {
      componentRef.setInput('item', mockArea);
      componentRef.setInput('appearance', 'flat');
      fixture.detectChanges();

      expect(component.appearance()).toBe('flat');
    });

    it('should render up to 3 sectors and showMore link instead of counts in area mode', () => {
      componentRef.setInput('item', mockArea);
      fixture.detectChanges();

      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('15'); // sum of grades (routes across sectors in chart)
      expect(text).toContain('Amptrax');
      expect(text).toContain('Escalera Árabe');
      expect(text).toContain('Frontales');
      expect(text).not.toContain('Makinodromo');
      expect(text).toContain('showMore');
      expect(text).not.toContain('12 crags');
      expect(text).not.toContain('2 topos');
    });

    it('should not render showMore when area has 3 or fewer sectors', () => {
      componentRef.setInput('item', {
        ...mockArea,
        crags: [
          { id: 1, name: 'Amptrax', slug: 'amptrax' },
          { id: 2, name: 'Frontales', slug: 'frontales' },
        ],
      });
      fixture.detectChanges();

      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('Amptrax');
      expect(text).toContain('Frontales');
      expect(text).not.toContain('showMore');
      expect(linksOf(fixture)).not.toContain('/area/el-chorro?tab=crags');
    });

    it('should link area sectors, showMore and topo chips to their routes', () => {
      componentRef.setInput('item', mockArea);
      fixture.detectChanges();

      const hrefs = linksOf(fixture);
      expect(hrefs).toContain('/area/el-chorro?tab=routes');
      expect(hrefs).toContain('/area/el-chorro/amptrax');
      expect(hrefs).toContain('/area/el-chorro/escalera-arabe');
      expect(hrefs).toContain('/area/el-chorro/frontales');
      expect(hrefs).toContain('/area/el-chorro?tab=crags');
      expect(hrefs).toContain('/area/el-chorro/frontales/topo/10');
      expect(hrefs).toContain('/area/el-chorro/amptrax/topo/11');
      expect(hrefs).not.toContain('/area/el-chorro?tab=topos');
    });

    it('should render topo chips with appearance="info" capped at 3 in area mode', () => {
      componentRef.setInput('item', {
        ...mockArea,
        topos: [
          { id: 10, name: 'Topo 1', slug: 'topo-1', crag_slug: 'frontales' },
          { id: 11, name: 'Topo 2', slug: 'topo-2', crag_slug: 'amptrax' },
          { id: 12, name: 'Topo 3', slug: 'topo-3', crag_slug: 'frontales' },
          { id: 13, name: 'Topo 4', slug: 'topo-4', crag_slug: 'amptrax' },
        ],
      });
      fixture.detectChanges();

      const topoChips = Array.from(
        fixture.nativeElement.querySelectorAll(
          'a:has(tui-icon[icon="/image/topo.svg"])',
        ),
      ) as HTMLElement[];
      expect(topoChips.length).toBe(3);
      expect(topoChips.map((el) => el.textContent?.trim())).toEqual([
        'Topo 1',
        'Topo 2',
        'Topo 3',
      ]);
      expect(linksOf(fixture)).toContain('/area/el-chorro?tab=topos');
    });

    it('should prioritize area crags and topos from crags with the most ascents', () => {
      componentRef.setInput('item', {
        ...mockArea,
        crags: [
          {
            id: 1,
            name: 'Cuerno de Rino',
            slug: 'cuerno-de-rino',
            ascents_count: 5,
          },
          { id: 2, name: 'Wild Side', slug: 'wild-side', ascents_count: 120 },
          {
            id: 3,
            name: 'Ojo de Odra',
            slug: 'ojo-de-odra',
            ascents_count: 85,
          },
          {
            id: 4,
            name: 'El Coliseo',
            slug: 'el-coliseo',
            ascents_count: 40,
          },
        ],
        topos: [
          {
            id: 10,
            name: 'Cuerno de Rino (1)',
            slug: 'cuerno-1',
            crag_slug: 'cuerno-de-rino',
          },
          {
            id: 11,
            name: 'El Coliseo (1)',
            slug: 'coliseo-1',
            crag_slug: 'el-coliseo',
          },
          {
            id: 12,
            name: 'Wild Side (1)',
            slug: 'wild-1',
            crag_slug: 'wild-side',
          },
          {
            id: 13,
            name: 'Ojo de Odra (1)',
            slug: 'ojo-1',
            crag_slug: 'ojo-de-odra',
          },
        ],
      });
      fixture.detectChanges();

      const cragItems = Array.from(
        fixture.nativeElement.querySelectorAll('ul li a'),
      ).map((el) => (el as HTMLElement).textContent?.trim());
      expect(cragItems).toEqual(['Wild Side', 'Ojo de Odra', 'El Coliseo']);

      const topoChips = Array.from(
        fixture.nativeElement.querySelectorAll(
          'a:has(tui-icon[icon="/image/topo.svg"])',
        ),
      ).map((el) => (el as HTMLElement).textContent?.trim());
      expect(topoChips).toEqual([
        'Wild Side (1)',
        'Ojo de Odra (1)',
        'El Coliseo (1)',
      ]);
    });

    it('should render sectors as a list without repeating icons', () => {
      componentRef.setInput('item', mockArea);
      fixture.detectChanges();

      const listItems = fixture.nativeElement.querySelectorAll('ul li');
      expect(listItems.length).toBe(3);
      const gridIcons = fixture.nativeElement.querySelectorAll(
        'tui-icon[icon="@tui.layout-grid"]',
      );
      expect(gridIcons.length).toBe(0);
    });

    it('should show the liked heart when item is liked', () => {
      componentRef.setInput('item', mockArea);
      fixture.detectChanges();

      expect(
        fixture.nativeElement.querySelector('[aria-label="favorite"]'),
      ).toBeTruthy();
    });

    it('should show the liked heart for indoor center when liked', () => {
      componentRef.setInput('kind', 'indoor');
      componentRef.setInput('item', { ...mockIndoor, liked: true });
      fixture.detectChanges();

      expect(
        fixture.nativeElement.querySelector('[aria-label="favorite"]'),
      ).toBeTruthy();
    });

    it('should hide the topos stat when the area has no topos', () => {
      componentRef.setInput('item', {
        name: 'Rodellar',
        slug: 'rodellar',
        crags_count: 4,
        topos_count: 0,
        grades: { 16: 5 },
      });
      fixture.detectChanges();

      const text = fixture.nativeElement.textContent as string;
      expect(text).not.toContain('topos');
      expect(linksOf(fixture)).not.toContain('/area/rodellar?tab=topos');
      expect(fixture.nativeElement.querySelector('.bg-current')).toBeNull();
    });

    it('should render crag stats with approach', () => {
      componentRef.setInput('kind', 'crag');
      componentRef.setInput('item', mockCrag);
      fixture.detectChanges();

      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('24'); // routes_count in chart
      expect(text).toContain('15 min.');
      expect(text).toContain('(El Chorro)'); // area next to the name, in parentheses
    });

    it('should link the area name in the title to the area page', () => {
      componentRef.setInput('kind', 'crag');
      componentRef.setInput('item', mockCrag);
      fixture.detectChanges();

      expect(linksOf(fixture)).toContain('/area/el-chorro');
    });

    it('should not show the area name when showAreaName is false', () => {
      componentRef.setInput('kind', 'crag');
      componentRef.setInput('showAreaName', false);
      componentRef.setInput('item', mockCrag);
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent as string).not.toContain(
        'El Chorro',
      );
      expect(linksOf(fixture)).not.toContain('/area/el-chorro');
    });

    it('should render crag topo chips with appearance="info" capped at 3 and link routes tab', () => {
      componentRef.setInput('kind', 'crag');
      componentRef.setInput('item', {
        ...mockCrag,
        topos: [
          { id: 1, name: 'Placa 1', slug: 'placa-1' },
          { id: 2, name: 'Placa 2', slug: 'placa-2' },
          { id: 3, name: 'Placa 3', slug: 'placa-3' },
          { id: 4, name: 'Placa 4', slug: 'placa-4' },
        ],
      });
      fixture.detectChanges();

      const text = fixture.nativeElement.textContent as string;
      expect(text).not.toContain('4 topos');

      const topoChips = Array.from(
        fixture.nativeElement.querySelectorAll(
          'a:has(tui-icon[icon="/image/topo.svg"])',
        ),
      ) as HTMLElement[];
      expect(topoChips.length).toBe(3);
      expect(topoChips.map((el) => el.textContent?.trim())).toEqual([
        'Placa 1',
        'Placa 2',
        'Placa 3',
      ]);

      const hrefs = linksOf(fixture);
      expect(hrefs).toContain('/area/el-chorro/la-ceja?tab=routes');
      expect(hrefs).toContain('/area/el-chorro/la-ceja/topo/1');
      expect(hrefs).toContain('/area/el-chorro/la-ceja/topo/2');
      expect(hrefs).toContain('/area/el-chorro/la-ceja/topo/3');
      expect(hrefs).toContain('/area/el-chorro/la-ceja?tab=topos');
    });

    it('should hide the topos stat when the crag has no topos', () => {
      componentRef.setInput('kind', 'crag');
      componentRef.setInput('item', {
        name: 'La Ceja',
        slug: 'la-ceja',
        area_slug: 'el-chorro',
        routes_count: 10,
        topos_count: 0,
      });
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent as string).not.toContain(
        'topos',
      );
      expect(fixture.nativeElement.querySelector('.bg-current')).toBeNull();
    });

    it('should render indoor topo chips with appearance="info" capped at 3 and link routes and city search', () => {
      componentRef.setInput('kind', 'indoor');
      componentRef.setInput('item', {
        ...mockIndoor,
        topos: [
          { id: 't1', name: 'Sala 1', slug: 'sala-1' },
          { id: 't2', name: 'Sala 2', slug: 'sala-2' },
          { id: 't3', name: 'Sala 3', slug: 'sala-3' },
          { id: 't4', name: 'Sala 4', slug: 'sala-4' },
        ],
      });
      fixture.detectChanges();

      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('40');
      expect(text).toContain('(Madrid)');
      expect(text).not.toContain('4 topos');

      const topoChips = Array.from(
        fixture.nativeElement.querySelectorAll(
          'a:has(tui-icon[icon="/image/topo.svg"])',
        ),
      ) as HTMLElement[];
      expect(topoChips.length).toBe(3);
      expect(topoChips.map((el) => el.textContent?.trim())).toEqual([
        'Sala 1',
        'Sala 2',
        'Sala 3',
      ]);

      const hrefs = linksOf(fixture);
      expect(hrefs).toContain('/indoor/boulder-bloc?tab=routes');
      expect(hrefs).toContain('/indoor/boulder-bloc/topo/t1');
      expect(hrefs).toContain('/indoor/boulder-bloc/topo/t2');
      expect(hrefs).toContain('/indoor/boulder-bloc/topo/t3');
      expect(hrefs).toContain('/indoor/boulder-bloc?tab=topos');
      expect(hrefs).toContain('/indoor?q=Madrid');
    });

    it('should hide the topos stat when the indoor center has no topos', () => {
      componentRef.setInput('kind', 'indoor');
      componentRef.setInput('item', {
        name: 'Boulder Bloc',
        slug: 'boulder-bloc',
        city: 'Madrid',
        routes_count: 40,
        topos: [],
      });
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent as string).not.toContain(
        'topos',
      );
      expect(linksOf(fixture)).not.toContain('/indoor/boulder-bloc?tab=topos');
    });

    it('should compute routes count from grades when routes_count is absent', () => {
      componentRef.setInput('item', {
        name: 'Rodellar',
        slug: 'rodellar',
        grades: { 23: 7, 25: 8 }, // 7a: 7, 7b: 8
      });
      fixture.detectChanges();

      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('15'); // 7 + 8 in chart
    });
  });
});
