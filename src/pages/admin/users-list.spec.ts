import { PLATFORM_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppDialogsService } from '../../services/app-dialogs.service';
import { CacheService } from '../../services/cache.service';
import { IndoorService } from '../../services/indoor.service';
import { OutdoorDataService } from '../../services/outdoor-data.service';
import { SupabaseService } from '../../services/supabase.service';
import { ToastService } from '../../services/toast.service';

import { AreaListItem, IndoorCenterDto } from '../../models';

import { IS_BROWSER } from '../../app/is-browser';
import { MockSupabaseService } from '../../testing/mock-supabase.service';
import { AdminUsersListComponent, UserWithRole } from './users-list';

const AREA_A = { id: 1, name: 'Chulilla' } as AreaListItem;
const AREA_B = { id: 2, name: 'Montanejos' } as AreaListItem;
const AREA_C = { id: 3, name: 'Siurana' } as AreaListItem;
const AREA_D = { id: 4, name: 'Margalef' } as AreaListItem;

const CENTER_A = { id: 'c-1', name: 'Natural Climb' } as IndoorCenterDto;
const CENTER_B = { id: 'c-2', name: 'Sputnik' } as IndoorCenterDto;

const MOCK_USERS: UserWithRole[] = [
  {
    id: 'u-1',
    name: 'Carlos',
    email: 'carlos@example.com',
    avatar: null,
    is_admin: false,
    canDelete: false,
    assignedAreas: [AREA_A, AREA_B, AREA_C, AREA_D],
    assignedCenters: [],
    routesetterCenters: [CENTER_B],
  },
  {
    id: 'u-2',
    name: 'Ana',
    email: 'ana@example.com',
    avatar: null,
    is_admin: true,
    canDelete: false,
    assignedAreas: [],
    assignedCenters: [CENTER_A],
    routesetterCenters: [],
  },
  {
    id: 'u-3',
    name: 'Bea',
    email: 'bea@example.com',
    avatar: null,
    is_admin: false,
    canDelete: true,
    assignedAreas: [],
    assignedCenters: [],
    routesetterCenters: [],
  },
];

describe('AdminUsersListComponent', () => {
  let fixture: ComponentFixture<AdminUsersListComponent>;
  let component: AdminUsersListComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminUsersListComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'browser' },
        // Avoid triggering Supabase RPC in constructor; tests seed state directly.
        { provide: IS_BROWSER, useValue: false },
        { provide: SupabaseService, useClass: MockSupabaseService },
        {
          provide: OutdoorDataService,
          useValue: {
            clearSelection: vi.fn(),
            areasList: signal<AreaListItem[]>([AREA_A, AREA_B, AREA_C, AREA_D]),
            areasListResource: { isLoading: () => false },
          },
        },
        {
          provide: IndoorService,
          useValue: {
            getAllCenters: vi.fn().mockResolvedValue([CENTER_A, CENTER_B]),
          },
        },
        {
          provide: AppDialogsService,
          useValue: { confirm: vi.fn().mockResolvedValue(false) },
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn() },
        },
        {
          provide: CacheService,
          useValue: { remove: vi.fn() },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminUsersListComponent);
    component = fixture.componentInstance;

    const internal = component as unknown as {
      loading: { set: (v: boolean) => void };
      users: { set: (v: UserWithRole[]) => void };
      availableCenters: { set: (v: IndoorCenterDto[]) => void };
    };
    internal.loading.set(false);
    internal.availableCenters.set([CENTER_A, CENTER_B]);
    internal.users.set(MOCK_USERS.map((u) => ({ ...u })));
    fixture.detectChanges();
  });

  const getCards = (): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll('article'));

  it('renders a list of user cards without any table element', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('table')).toBeNull();
    expect(getCards().length).toBe(3);

    // Default sort is by role: Ana (admin) first, then Bea, then Carlos
    const names = getCards().map((c) =>
      c.querySelector('a[tuiLink]')?.textContent?.trim(),
    );
    expect(names).toEqual(['Ana', 'Bea', 'Carlos']);
  });

  it('filters by name, email, assigned area, and assigned center', () => {
    const internal = component as unknown as {
      searchQuery: { set: (v: string) => void };
    };

    internal.searchQuery.set('bea@example.com');
    fixture.detectChanges();
    expect(getCards().length).toBe(1);
    expect(getCards()[0].textContent).toContain('Bea');

    internal.searchQuery.set('Chulilla');
    fixture.detectChanges();
    expect(getCards().length).toBe(1);
    expect(getCards()[0].textContent).toContain('Carlos');

    internal.searchQuery.set('Natural Climb');
    fixture.detectChanges();
    expect(getCards().length).toBe(1);
    expect(getCards()[0].textContent).toContain('Ana');

    internal.searchQuery.set('Sputnik');
    fixture.detectChanges();
    expect(getCards().length).toBe(1);
    expect(getCards()[0].textContent).toContain('Carlos');
  });

  it('filters by role chips and resets with clearFilters', () => {
    const internal = component as unknown as {
      roleFilter: { set: (v: string) => void };
      clearFilters: () => void;
    };

    internal.roleFilter.set('admins');
    fixture.detectChanges();
    expect(getCards().length).toBe(1);
    expect(getCards()[0].textContent).toContain('Ana');

    internal.roleFilter.set('areaAdmins');
    fixture.detectChanges();
    expect(getCards().length).toBe(1);
    expect(getCards()[0].textContent).toContain('Carlos');

    internal.roleFilter.set('routesetters');
    fixture.detectChanges();
    expect(getCards().length).toBe(1);
    expect(getCards()[0].textContent).toContain('Carlos');

    internal.clearFilters();
    fixture.detectChanges();
    expect(getCards().length).toBe(3);
  });

  it('sorts users by permissions count when selected', () => {
    const internal = component as unknown as {
      selectSort: (v: 'role' | 'name' | 'email' | 'permissions') => void;
    };

    internal.selectSort('permissions');
    fixture.detectChanges();

    const names = getCards().map((c) =>
      c.querySelector('a[tuiLink]')?.textContent?.trim(),
    );
    // Carlos has 5 permissions, Ana has 1, Bea has 0
    expect(names).toEqual(['Carlos', 'Ana', 'Bea']);
  });

  it('collapses excess badges and expands them on toggleExpand', () => {
    // Carlos has 4 areas -> shows 3 + "+1" button
    const carlosCard = getCards()[2];
    expect(carlosCard.textContent).toContain('+1');

    const internal = component as unknown as {
      toggleExpand: (
        u: UserWithRole,
        field: 'areas' | 'centers' | 'routesetters',
      ) => void;
    };
    internal.toggleExpand(MOCK_USERS[0], 'areas');
    fixture.detectChanges();

    const updatedCarlosCard = getCards()[2];
    expect(updatedCarlosCard.textContent).toContain('Margalef');
    expect(updatedCarlosCard.textContent).not.toContain('+1');
  });

  it('shows skeleton cards while loading', () => {
    const internal = component as unknown as {
      loading: { set: (v: boolean) => void };
    };
    internal.loading.set(true);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(getCards().length).toBe(0);
  });
});
