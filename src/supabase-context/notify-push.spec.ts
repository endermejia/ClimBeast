import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import {
  cleanupInvalidSubscriptions,
  getInvalidSubscriptionIds,
} from '../../supabase/functions/notify-push/cleanup';

describe('notify-push subscription cleanup', () => {
  it('extracts unique ids only for rejected 404/410 web-push responses', () => {
    const subs = [
      { id: 'sub-1', subscription: { endpoint: 'https://push.example/1' } },
      { id: 'sub-2', subscription: { endpoint: 'https://push.example/2' } },
      { id: 'sub-3', subscription: { endpoint: 'https://push.example/3' } },
      { id: 'sub-4', subscription: { endpoint: 'https://push.example/4' } },
      { id: 'sub-1', subscription: { endpoint: 'https://push.example/1' } },
    ];

    const ids = getInvalidSubscriptionIds(subs, [
      { status: 'rejected', reason: { statusCode: 410 } },
      { status: 'fulfilled' },
      { status: 'rejected', reason: { statusCode: 404 } },
      { status: 'rejected', reason: new Error('network timeout') },
      { status: 'rejected', reason: { statusCode: 410 } },
    ]);

    expect(ids).toEqual(['sub-1', 'sub-3']);
  });

  it('handles null/undefined rejection reasons safely without throwing', () => {
    const subs = [
      { id: 'sub-1', subscription: { endpoint: 'https://push.example/1' } },
    ];

    const ids = getInvalidSubscriptionIds(subs, [
      { status: 'rejected', reason: null },
    ]);

    expect(ids).toEqual([]);
  });

  it('deletes expired subscriptions by primary key id using .in() instead of eq(subscription, object)', async () => {
    const inSpy = vi.fn().mockResolvedValue({ error: null });
    const deleteSpy = vi.fn().mockReturnValue({ in: inSpy });
    const fromSpy = vi.fn().mockReturnValue({ delete: deleteSpy });

    const subs = [
      {
        id: 'uuid-expired',
        subscription: { endpoint: 'https://push.example/expired' },
      },
      {
        id: 'uuid-valid',
        subscription: { endpoint: 'https://push.example/valid' },
      },
    ];

    const res = await cleanupInvalidSubscriptions(
      { from: fromSpy },
      subs,
      [
        { status: 'rejected', reason: { statusCode: 410 } },
        { status: 'fulfilled' },
      ],
    );

    expect(res).toEqual({ deletedIds: ['uuid-expired'], error: null });
    expect(fromSpy).toHaveBeenCalledWith('push_subscriptions');
    expect(deleteSpy).toHaveBeenCalledTimes(1);
    expect(inSpy).toHaveBeenCalledWith('id', ['uuid-expired']);
  });

  it('skips delete query when there are no 404/410 subscriptions', async () => {
    const fromSpy = vi.fn();
    const res = await cleanupInvalidSubscriptions(
      { from: fromSpy },
      [{ id: 'sub-1', subscription: { endpoint: 'https://push.example/1' } }],
      [{ status: 'fulfilled' }],
    );

    expect(res).toEqual({ deletedIds: [], error: null });
    expect(fromSpy).not.toHaveBeenCalled();
  });

  it('notify-push index.ts selects id and never filters delete by jsonb subscription object', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'supabase/functions/notify-push/index.ts'),
      'utf-8',
    );

    expect(source).toContain(".select('id, subscription')");
    expect(source).not.toMatch(/\.eq\(\s*['"]subscription['"]\s*,/);
  });
});
