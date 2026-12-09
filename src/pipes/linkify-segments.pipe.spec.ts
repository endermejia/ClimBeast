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

  it('parses markdown [label](url) links directly onto the label text', () => {
    const res = pipe.transform(
      'Los croquis proceden de [Alex Kammerlander](https://www.akamerlander.xyz/inicio) y [theCrag](https://www.thecrag.com).',
    );
    expect(res).toEqual([
      { text: 'Los croquis proceden de ' },
      {
        text: 'Alex Kammerlander',
        url: 'https://www.akamerlander.xyz/inicio',
      },
      { text: ' y ' },
      { text: 'theCrag', url: 'https://www.thecrag.com' },
      { text: '.' },
    ]);
  });
});
