import { describe, expect, it } from 'vitest';

import { type SearchItem } from '../models';

import {
  rankSearchItems,
  scoreSearchMatch,
  sortSearchGroups,
} from './search-ranking.utils';

describe('search-ranking.utils', () => {
  it('ranks exact indoor center match above partial area/crag/route matches for "polideportivo ibi"', () => {
    const groups = sortSearchGroups(
      [
        {
          key: 'areas',
          items: [
            { title: 'Ibi', href: '/area/ibi' },
            { title: 'Barranc d Ibi', href: '/area/barranc-d-ibi' },
          ],
        },
        {
          key: 'crags',
          items: [{ title: 'Sector Ibi Norte', href: '/area/ibi/norte' }],
        },
        {
          key: 'routes',
          items: [
            {
              title: 'Poli loco',
              href: '/area/ibi/norte/poli-loco',
              ascentCount: 50,
            },
          ],
        },
        {
          key: 'indoor.title',
          items: [
            {
              title: 'Polideportivo Ibi',
              href: '/indoor/polideportivo-ibi',
              type: 'indoor',
            },
          ],
        },
      ],
      'polideportivo ibi',
    );

    expect(groups[0].key).toBe('indoor.title');
    expect(groups[0].items[0].title).toBe('Polideportivo Ibi');
    expect(groups[0].topScore).toBe(1000);
  });

  it('sorts routes by match relevance tier first and then by ascent count descending', () => {
    const routes: SearchItem[] = [
      { title: 'La Maria Directa', href: '/r/1', ascentCount: 4 },
      { title: 'La Maria Extension', href: '/r/2', ascentCount: 38 },
      { title: 'La Maria', href: '/r/3', ascentCount: 2 },
      { title: 'Via de la Maria', href: '/r/4', ascentCount: 100 },
    ];

    const ranked = rankSearchItems(routes, 'la maría', { isRoute: true });

    // Exact match wins even with fewer ascents
    expect(ranked[0].title).toBe('La Maria');
    // Both prefix matches are in the same tier -> higher ascentCount wins
    expect(ranked[1].title).toBe('La Maria Extension');
    expect(ranked[2].title).toBe('La Maria Directa');
    // Substring match comes after prefix matches
    expect(ranked[3].title).toBe('Via de la Maria');
  });

  it('ignores accents and punctuation when scoring matches', () => {
    expect(scoreSearchMatch('penon de ifach', 'Peñón de Ifach')).toBe(1000);
    expect(scoreSearchMatch('polideportivo ibi', 'Polideportivo Ibi')).toBe(
      1000,
    );
    expect(
      scoreSearchMatch('polideportivo ibi', 'Polideportivo Ibi'),
    ).toBeGreaterThan(scoreSearchMatch('polideportivo ibi', 'Ibi'));
  });
});
