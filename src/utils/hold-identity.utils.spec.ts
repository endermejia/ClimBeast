import { describe, expect, it } from 'vitest';

import { DetectedHold, TopoPoint } from '../models';

import {
  diffRoutePointsByHold,
  matchHoldForPoint,
  recognizePathHolds,
  snapPointToHold,
} from './hold-identity.utils';

function hold(partial: Partial<DetectedHold>): DetectedHold {
  return {
    id: 'h1',
    x: 0.5,
    y: 0.5,
    w: 0.06,
    h: 0.06,
    confidence: 0.9,
    source: 'manual',
    role: 'both',
    difficulty: 2,
    ...partial,
  };
}

describe('matchHoldForPoint', () => {
  it('matches a point inside the hold box', () => {
    const match = matchHoldForPoint({ x: 0.51, y: 0.49 }, [hold({})]);
    expect(match?.hold.id).toBe('h1');
    expect(match?.insideBox).toBe(true);
  });

  it('always matches the nearest hold, however far (no threshold)', () => {
    expect(matchHoldForPoint({ x: 0.05, y: 0.05 }, [hold({})])?.hold.id).toBe(
      'h1',
    );
    expect(matchHoldForPoint({ x: 0.05, y: 0.05 }, [])).toBeNull();
  });

  it('prefers a foot hold for a foot point', () => {
    const hand = hold({ id: 'hand', role: 'hand' });
    const foot = hold({ id: 'foot', role: 'foot', x: 0.52 });
    const match = matchHoldForPoint({ x: 0.51, y: 0.5, state: 'foot' }, [
      hand,
      foot,
    ]);
    expect(match?.hold.id).toBe('foot');
  });
});

describe('snapPointToHold', () => {
  it('snaps to the hold center and adopts its identity', () => {
    const { point, match } = snapPointToHold(
      { x: 0.52, y: 0.48, state: 'neutral' },
      [hold({})],
    );
    expect(match?.hold.id).toBe('h1');
    expect(point).toMatchObject({ x: 0.5, y: 0.5, hold_id: 'h1' });
  });

  it('snaps even a far point to the nearest identified hold', () => {
    const { point, match } = snapPointToHold(
      { x: 0.05, y: 0.05, state: 'neutral' },
      [hold({})],
    );
    expect(match?.hold.id).toBe('h1');
    expect(point).toMatchObject({ x: 0.5, y: 0.5, hold_id: 'h1' });
  });
});

describe('recognizePathHolds', () => {
  it('adopts clear matches and keeps existing identities', () => {
    const points: TopoPoint[] = [
      { x: 0.5, y: 0.5, state: 'start' },
      { x: 0.1, y: 0.1, state: 'neutral', hold_id: 'kept' },
      { x: 0.02, y: 0.98, state: 'top' },
    ];
    const recognized = recognizePathHolds(points, [hold({})]);
    expect(recognized[0].hold_id).toBe('h1');
    expect(recognized[1].hold_id).toBe('kept');
    expect(recognized[2].hold_id).toBe('h1');
  });
});

describe('diffRoutePointsByHold', () => {
  const pt = (
    id: string,
    state: TopoPoint['state'] = 'neutral',
  ): TopoPoint => ({
    x: 0.5,
    y: 0.5,
    state,
    hold_id: id,
  });

  it('ignores pixel movement inside the same hold', () => {
    const generated = [pt('a', 'start'), pt('b'), pt('c', 'top')];
    const final = generated.map((p) => ({
      ...p,
      x: p.x + 0.01,
      y: p.y - 0.01,
    }));
    const diff = diffRoutePointsByHold(generated, final);
    expect(diff.kept).toBe(3);
    expect(diff.editRatio).toBe(0);
  });

  it('detects substitution, insertion, removal and state change', () => {
    const generated = [pt('a', 'start'), pt('b'), pt('c'), pt('d', 'top')];
    const final = [
      pt('a', 'start'),
      pt('x'),
      pt('c', 'match'),
      pt('e'),
      pt('d', 'top'),
    ];
    const diff = diffRoutePointsByHold(generated, final);
    expect(diff.substituted).toBe(1);
    expect(diff.inserted).toBe(1);
    expect(diff.removed).toBe(0);
    expect(diff.stateChanged).toBe(1);
    expect(diff.editRatio).toBeGreaterThan(0);
  });

  it('counts free points separately', () => {
    const generated = [pt('a', 'start'), pt('b', 'top')];
    const final: TopoPoint[] = [
      pt('a', 'start'),
      { x: 0.3, y: 0.3, state: 'neutral', hold_id: null },
      pt('b', 'top'),
    ];
    const diff = diffRoutePointsByHold(generated, final);
    expect(diff.freePoints).toBe(1);
  });
});
