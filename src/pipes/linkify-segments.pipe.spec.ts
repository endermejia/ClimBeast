import { describe, expect, it } from 'vitest';

import { LinkifySegmentsPipe } from './linkify-segments.pipe';

describe('LinkifySegmentsPipe', () => {
  const pipe = new LinkifySegmentsPipe();

  it('returns empty array for empty or nullish input', () => {
    expect(pipe.transform('')).toEqual([]);
    expect(pipe.transform(null)).toEqual([]);
    expect(pipe.transform(undefined)).toEqual([]);
  });

  it('splits plain text and https URLs cleanly without capturing trailing punctuation', () => {
    const res = pipe.transform(
      'Los croquis de esta zona provienen de ClimbMaps (https://climbmaps.com).',
    );
    expect(res).toEqual([
      { text: 'Los croquis de esta zona provienen de ClimbMaps (' },
      { text: 'https://climbmaps.com', url: 'https://climbmaps.com' },
      { text: ').' },
    ]);
  });
});
