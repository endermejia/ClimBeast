export interface PushSubscriptionRow {
  id: string;
  subscription: unknown;
}

export interface PushSendResult {
  status: 'fulfilled' | 'rejected';
  reason?: unknown;
}

export interface PushSubscriptionsDeleteQuery {
  in(
    column: string,
    values: string[],
  ): PromiseLike<{ error: { message?: string } | null }>;
}

export interface PushSubscriptionsDeleteTable {
  delete(): PushSubscriptionsDeleteQuery;
}

export interface PushSubscriptionsCleanupClient {
  from(table: string): PushSubscriptionsDeleteTable;
}

export function getInvalidSubscriptionIds(
  subscriptions: readonly PushSubscriptionRow[],
  results: readonly PushSendResult[],
): string[] {
  const invalidIds: string[] = [];

  for (let i = 0; i < results.length; i++) {
    const res = results[i];
    if (res?.status !== 'rejected') continue;

    const statusCode =
      typeof res.reason === 'object' &&
      res.reason !== null &&
      'statusCode' in res.reason
        ? (res.reason as { statusCode?: unknown }).statusCode
        : undefined;

    if (statusCode === 410 || statusCode === 404) {
      const id = subscriptions[i]?.id;
      if (id && !invalidIds.includes(id)) {
        invalidIds.push(id);
      }
    }
  }

  return invalidIds;
}

export async function cleanupInvalidSubscriptions(
  supabase: PushSubscriptionsCleanupClient,
  subscriptions: readonly PushSubscriptionRow[],
  results: readonly PushSendResult[],
): Promise<{ deletedIds: string[]; error: { message?: string } | null }> {
  const invalidIds = getInvalidSubscriptionIds(subscriptions, results);
  if (invalidIds.length === 0) {
    return { deletedIds: [], error: null };
  }

  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .in('id', invalidIds);

  return { deletedIds: invalidIds, error: error ?? null };
}
