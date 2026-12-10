import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TranslateModule } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AscentsService } from '../../services/ascents.service';
import { FollowsService } from '../../services/follows.service';
import { LanguageService } from '../../services/language.service';
import { SupabaseService } from '../../services/supabase.service';

import { AscentTypes } from '../../models';

import { IS_BROWSER } from '../../app/is-browser';

import { RouteFriendsAscentsHintComponent } from './route-friends-ascents-hint';

describe('RouteFriendsAscentsHintComponent', () => {
  let authUserIdSig: ReturnType<typeof signal<string | null>>;
  let followedIdsSig: ReturnType<typeof signal<Set<string>>>;
  let followChangeSig: ReturnType<typeof signal<number>>;

  let mockFrom: ReturnType<typeof vi.fn<(table: string) => unknown>>;
  let ensureFollowedIdsLoadedMock: ReturnType<
    typeof vi.fn<() => Promise<void>>
  >;

  beforeEach(async () => {
    authUserIdSig = signal<string | null>('current-user');
    followedIdsSig = signal<Set<string>>(new Set(['friend-1', 'friend-2']));
    followChangeSig = signal<number>(0);

    ensureFollowedIdsLoadedMock = vi
      .fn<() => Promise<void>>()
      .mockResolvedValue(undefined);
    mockFrom = vi.fn<(table: string) => unknown>();

    await TestBed.configureTestingModule({
      imports: [RouteFriendsAscentsHintComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: IS_BROWSER, useValue: false },
        {
          provide: SupabaseService,
          useValue: {
            authUserId: authUserIdSig,
            whenReady: vi.fn().mockResolvedValue(undefined),
            getClient: vi.fn().mockResolvedValue({
              from: (table: string) => mockFrom(table),
            }),
            buildAvatarUrl: (avatar: string) => `https://cdn.test/${avatar}`,
          },
        },
        {
          provide: FollowsService,
          useValue: {
            followedIds: followedIdsSig,
            followChange: followChangeSig,
            ensureFollowedIdsLoaded: ensureFollowedIdsLoadedMock,
          },
        },
        {
          provide: AscentsService,
          useValue: {
            ascentInfo: signal({
              rp: {
                icon: '@tui.circle-check',
                background: '#e53935',
                backgroundSubtle: '#ffebee',
              },
              os: {
                icon: '@tui.eye',
                background: '#43a047',
                backgroundSubtle: '#e8f5e9',
              },
              f: {
                icon: '@tui.zap',
                background: '#fb8c00',
                backgroundSubtle: '#fff3e0',
              },
              default: {
                icon: '@tui.circle-check',
                background: '#757575',
                backgroundSubtle: '#f5f5f5',
              },
            }),
          },
        },
        {
          provide: LanguageService,
          useValue: {
            selectedLanguage: signal('es'),
          },
        },
      ],
    }).compileComponents();
  });

  function setupSupabaseQuery(
    expectedTable: 'route_ascents' | 'indoor_ascents',
    ascentsData: {
      id: number | string;
      user_id: string;
      type: string | null;
      date: string | null;
    }[],
    profilesData: { id: string; name: string; avatar: string | null }[],
  ) {
    const neqSpy = vi.fn();
    mockFrom.mockImplementation((table: string) => {
      if (table === expectedTable) {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              in: vi.fn().mockReturnValue({
                neq: neqSpy.mockReturnValue({
                  order: vi.fn().mockResolvedValue({
                    data: ascentsData,
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === 'user_profiles') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({
              data: profilesData,
              error: null,
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    return { neqSpy };
  }

  it('loads and deduplicates followed users ascents for an outdoor route', async () => {
    const { neqSpy } = setupSupabaseQuery(
      'route_ascents',
      [
        { id: 10, user_id: 'friend-1', type: 'os', date: '2026-03-10' },
        { id: 9, user_id: 'friend-1', type: 'rp', date: '2026-01-05' },
        { id: 11, user_id: 'friend-2', type: 'rp', date: '2026-02-15' },
      ],
      [
        { id: 'friend-1', name: 'Ana', avatar: 'ana.jpg' },
        { id: 'friend-2', name: 'Luis', avatar: null },
      ],
    );

    const fixture = TestBed.createComponent(RouteFriendsAscentsHintComponent);
    fixture.componentRef.setInput('routeId', 42);
    fixture.componentRef.setInput('isIndoor', false);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(ensureFollowedIdsLoadedMock).toHaveBeenCalled();
    expect(neqSpy).toHaveBeenCalledWith('type', AscentTypes.ATTEMPT);

    const el = fixture.nativeElement as HTMLElement;
    // Uses tui-scrollbar instead of native overflow-y-auto and marks hint ready
    expect(el.querySelector('tui-scrollbar')).not.toBeNull();
    expect(el.querySelector('.overflow-y-auto')).toBeNull();
    expect(el.hasAttribute('data-hint-ready')).toBe(true);
    expect(el.hasAttribute('data-hint-loading')).toBe(false);

    const links = Array.from(el.querySelectorAll('a'));
    expect(links.length).toBe(2);
    expect(links[0].getAttribute('href')).toBe('/profile/friend-1');
    expect(links[0].textContent).toContain('Ana');
    expect(links[1].getAttribute('href')).toBe('/profile/friend-2');
    expect(links[1].textContent).toContain('Luis');
  });

  it('queries indoor_ascents when isIndoor is true', async () => {
    setupSupabaseQuery(
      'indoor_ascents',
      [{ id: 'ia-1', user_id: 'friend-1', type: 'f', date: '2026-04-01' }],
      [{ id: 'friend-1', name: 'Ana', avatar: null }],
    );

    const fixture = TestBed.createComponent(RouteFriendsAscentsHintComponent);
    fixture.componentRef.setInput('routeId', 'indoor-route-1');
    fixture.componentRef.setInput('isIndoor', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockFrom).toHaveBeenCalledWith('indoor_ascents');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Ana');
  });

  it('shows empty state when no followed users have climbed the route', async () => {
    setupSupabaseQuery('route_ascents', [], []);

    const fixture = TestBed.createComponent(RouteFriendsAscentsHintComponent);
    fixture.componentRef.setInput('routeId', 99);
    fixture.componentRef.setInput('isIndoor', false);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('ascent.noFriendsAscents');
  });

  it('skips querying when user follows nobody', async () => {
    followedIdsSig.set(new Set());

    const fixture = TestBed.createComponent(RouteFriendsAscentsHintComponent);
    fixture.componentRef.setInput('routeId', 99);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockFrom).not.toHaveBeenCalled();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('ascent.noFriendsAscents');
  });
});
