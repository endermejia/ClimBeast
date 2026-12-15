import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { IS_BROWSER } from '../app/is-browser';

import { CacheService } from './cache.service';
import { OutdoorDataService } from './outdoor-data.service';
import { SupabaseService } from './supabase.service';

describe('OutdoorDataService - multi-crag topos & PostgREST embeds', () => {
  function setupService(mockTopoRow: Record<string, unknown> | null) {
    let capturedSelect = '';

    const chain = {
      select: vi.fn((query: string) => {
        capturedSelect = query;
        return chain;
      }),
      eq: vi.fn(() => chain),
      order: vi.fn(() => chain),
      maybeSingle: vi
        .fn()
        .mockResolvedValue({ data: mockTopoRow, error: null }),
    };

    const client = {
      from: vi.fn((table: string) => {
        if (table === 'topos') return chain;
        throw new Error(`Unexpected table: ${table}`);
      }),
    };

    const supabaseMock = {
      whenReady: vi.fn().mockResolvedValue(undefined),
      getClient: vi.fn().mockResolvedValue(client),
      authUser: signal<{ id: string } | null>({ id: 'user-1' }),
      authUserId: signal<string | null>('user-1'),
      session: signal(null),
    };

    const cacheMock = {
      get: vi.fn().mockReturnValue(null),
      set: vi.fn(),
      fetchOrCache: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        OutdoorDataService,
        { provide: IS_BROWSER, useValue: true },
        { provide: SupabaseService, useValue: supabaseMock },
        { provide: CacheService, useValue: cacheMock },
      ],
    });

    const service = TestBed.inject(OutdoorDataService);
    return {
      service,
      client,
      chain,
      cacheMock,
      getCapturedSelect: () => capturedSelect,
    };
  }

  it('disambiguates topos -> crags embed with Topo_crag_id_fkey to prevent PGRST201', async () => {
    const mockRow = {
      id: 90,
      name: 'Paredes del pantano',
      slug: 'paredes-del-pantano',
      photo: 'topos/90.webp',
      crag_id: 5733,
      shade_morning: true,
      shade_afternoon: true,
      shade_change_hour: null,
      crag: {
        id: 5733,
        name: 'Paredes del Pantano',
        slug: 'paredes-del-pantano',
        area_id: 2332,
        user_creator_id: null,
        area: {
          id: 2332,
          name: 'Chulilla',
          slug: 'algarrobo',
          is_public: true,
          price: 0,
          purchased: [],
        },
      },
      topo_crags: [
        {
          crag: {
            id: 5733,
            name: 'Paredes del Pantano',
            slug: 'paredes-del-pantano',
          },
        },
        { crag: { id: 4653, name: 'Oasis', slug: 'oasis' } },
        { crag: { id: 4736, name: 'Algarrobo', slug: 'algarrobo' } },
      ],
      topo_routes: [
        {
          topo_id: 90,
          route_id: 1001,
          number: 0,
          path: { points: [{ x: 0.1, y: 0.9 }] },
          route: {
            id: 1001,
            name: 'Ruta Oasis',
            slug: 'ruta-oasis',
            grade: 21,
            height: 30,
            climbing_kind: 'sport',
            crag_id: 4653,
            crag: { id: 4653, name: 'Oasis', slug: 'oasis' },
            own_ascent: [],
            project: [],
          },
        },
        {
          topo_id: 90,
          route_id: 1002,
          number: 1,
          path: { points: [{ x: 0.2, y: 0.9 }] },
          route: {
            id: 1002,
            name: 'Ruta Algarrobo',
            slug: 'ruta-algarrobo',
            grade: 24,
            height: 35,
            climbing_kind: 'sport',
            crag_id: 4736,
            crag: { id: 4736, name: 'Algarrobo', slug: 'algarrobo' },
            own_ascent: [],
            project: [],
          },
        },
      ],
    };

    const { service, getCapturedSelect } = setupService(mockRow);
    const detail = await service.cacheTopoDetail(90);

    const selectStr = getCapturedSelect();
    expect(selectStr).toContain('crag: crags!Topo_crag_id_fkey!inner');
    expect(selectStr).not.toMatch(/crag:\s*crags!inner\b/);
    expect(selectStr).toContain('topo_crags');

    expect(detail).not.toBeNull();
    expect(detail!.crags?.map((c) => c.slug)).toEqual([
      'algarrobo',
      'oasis',
      'paredes-del-pantano',
    ]);
    expect(detail!.topo_routes[0].route.crag_slug).toBe('oasis');
    expect(detail!.topo_routes[0].route.crag_name).toBe('Oasis');
    expect(detail!.topo_routes[1].route.crag_slug).toBe('algarrobo');
    expect(detail!.topo_routes[1].route.crag_name).toBe('Algarrobo');
  });

  it('returns null without throwing or caching when a topo is missing/deleted', async () => {
    const { service, chain, cacheMock } = setupService(null);
    const detail = await service.cacheTopoDetail(704);

    expect(chain.maybeSingle).toHaveBeenCalledTimes(1);
    expect(detail).toBeNull();
    expect(cacheMock.set).not.toHaveBeenCalled();
  });

  it('uses maybeSingle() instead of single() in detail queries to avoid HTTP 406 on deleted records', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/services/outdoor-data.service.ts'),
      'utf8',
    );
    expect(source).not.toContain('.single()');
    expect(source).toContain('.maybeSingle()');
  });

  it('keeps crags -> topos embeds disambiguated in map-data.service.ts', () => {
    const mapServicePath = resolve(
      process.cwd(),
      'src/services/map-data.service.ts',
    );
    const source = readFileSync(mapServicePath, 'utf8');
    // Bare `topos (` inside crags selects causes PGRST201 because both
    // Topo_crag_id_fkey and topo_crags link crags <-> topos.
    expect(source).not.toMatch(/\btopos\s*\(/);
    expect(source).toContain('topos!topo_crags');
  });
});
