import { describe, expect, it } from 'vitest';

import { AreaCragSummary, AreaTopoSummary } from '../models';

import {
  AreaCardSummaryRow,
  enrichAreasWithCragsAndTopos,
} from './area-enrichment';

interface TestArea {
  id: number;
  name: string;
  crags?: AreaCragSummary[];
  topos?: AreaTopoSummary[];
}

describe('enrichAreasWithCragsAndTopos', () => {
  it('attaches crags sorted by ascents_count desc then name, and topos sorted alphabetically', () => {
    const areas: TestArea[] = [
      { id: 1, name: 'El Chorro' },
      { id: 2, name: 'Rodellar' },
    ];
    const summaryRows: AreaCardSummaryRow[] = [
      {
        area_id: 1,
        crags: [
          { id: 10, name: 'Amptrax', slug: 'amptrax', ascents_count: 5 },
          { id: 20, name: 'Frontales', slug: 'frontales', ascents_count: 42 },
          { id: 30, name: 'Albercones', slug: 'albercones', ascents_count: 5 },
        ],
        topos: [
          { id: 101, name: 'Zeta', slug: 'zeta', crag_slug: 'frontales' },
          { id: 100, name: 'Alfa', slug: 'alfa', crag_slug: 'amptrax' },
        ],
      },
    ];

    const result = enrichAreasWithCragsAndTopos(areas, summaryRows);

    expect(result[0].crags).toEqual([
      { id: 20, name: 'Frontales', slug: 'frontales', ascents_count: 42 },
      { id: 30, name: 'Albercones', slug: 'albercones', ascents_count: 5 },
      { id: 10, name: 'Amptrax', slug: 'amptrax', ascents_count: 5 },
    ]);
    expect(result[0].topos).toEqual([
      { id: 100, name: 'Alfa', slug: 'alfa', crag_slug: 'amptrax' },
      { id: 101, name: 'Zeta', slug: 'zeta', crag_slug: 'frontales' },
    ]);
    expect(result[1].crags).toEqual([]);
    expect(result[1].topos).toEqual([]);
  });

  it('returns areas unchanged when summaryRows is empty or null', () => {
    const areas: TestArea[] = [{ id: 1, name: 'El Chorro' }];
    expect(enrichAreasWithCragsAndTopos(areas, null)).toBe(areas);
    expect(enrichAreasWithCragsAndTopos(areas, [])).toBe(areas);
  });
});
