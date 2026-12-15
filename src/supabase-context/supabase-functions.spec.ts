import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

interface DbFunctionEntry {
  name: string;
  arguments: string;
  return_type: string;
  security_definer: boolean;
  acl: string;
  definition: string;
}

const FUNCTIONS: DbFunctionEntry[] = JSON.parse(
  readFileSync(
    resolve(
      process.cwd(),
      'src/supabase-context/supabase-database-functions.json',
    ),
    'utf-8',
  ),
);

function getFunction(name: string): DbFunctionEntry {
  const fn = FUNCTIONS.find((item) => item.name === name);
  if (!fn) {
    throw new Error(`Function ${name} not found in snapshot`);
  }
  return fn;
}

describe('Supabase Database Functions Contract', () => {
  describe('get_area_balance', () => {
    it('is public by design without Access denied guard and grants EXECUTE to anon and authenticated', () => {
      const fn = getFunction('get_area_balance');

      expect(fn.security_definer).toBe(true);
      expect(fn.definition).not.toContain('Access denied');
      expect(fn.definition).not.toContain('RAISE EXCEPTION');
      expect(fn.acl).toContain('authenticated=X/');
      expect(fn.acl).toContain('anon=X/');
    });
  });

  describe('route_ascents performance helpers and RPCs', () => {
    it.each([
      'get_crag_route_ascent_ids',
      'get_crag_route_ascents_count',
      'get_area_route_ascent_ids',
      'get_area_route_ascents_count',
    ])(
      '%s uses SECURITY INVOKER and grants EXECUTE only to authenticated/service_role',
      (fnName) => {
        const fn = getFunction(fnName);

        expect(fn.security_definer).toBe(false);
        expect(fn.acl).toContain('authenticated=X/');
        expect(fn.acl).not.toContain('anon=X/');
      },
    );

    it('crag.ts and area.ts avoid !inner embedded crag/area filters on route_ascents', () => {
      const cragSource = readFileSync(
        resolve(process.cwd(), 'src/pages/area/crag.ts'),
        'utf-8',
      );
      const areaSource = readFileSync(
        resolve(process.cwd(), 'src/pages/area/area.ts'),
        'utf-8',
      );

      expect(cragSource).toContain('get_crag_route_ascent_ids');
      expect(cragSource).toContain('get_crag_route_ascents_count');
      expect(cragSource).not.toContain(".eq('route.crag.id'");
      expect(cragSource).not.toContain(".eq('route.crag_id'");

      expect(areaSource).toContain('get_area_route_ascent_ids');
      expect(areaSource).toContain('get_area_route_ascents_count');
      expect(areaSource).not.toContain(".eq('route.crag.area_id'");
    });
  });

  describe('search_items_fuzzy', () => {
    it('pre-filters entity hit sets using trigram/prefix indexes and includes topos', () => {
      const fn = getFunction('search_items_fuzzy');

      expect(fn.definition).toContain('area_hit_ids as materialized');
      expect(fn.definition).toContain('crag_hit_ids as materialized');
      expect(fn.definition).toContain('topo_hit_ids as materialized');
      expect(fn.definition).toContain(
        'route_short_prefix_hits as materialized',
      );
      expect(fn.definition).toContain('user_hit_ids as materialized');
      expect(fn.definition).toContain('indoor_hit_ids as materialized');
      expect(fn.definition).toContain("'topos'");
    });
  });
});
