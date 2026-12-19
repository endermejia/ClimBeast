import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'https://esm.sh/web-push@3.6.4';

import { cleanupInvalidSubscriptions } from './cleanup.ts';

const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY')!;
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')!;
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT')!;

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

function formatActorsText(
  actors: string[],
  lang: string,
  totalCount?: number,
): string {
  const count =
    totalCount && totalCount > actors.length ? totalCount : actors.length;
  if (actors.length === 0) {
    if (lang === 'en') return 'Someone';
    if (lang === 'de') return 'Jemand';
    return 'Alguien';
  }

  if (actors.length === 1) {
    if (count > 1) {
      const others = count - 1;
      if (lang === 'en')
        return `${actors[0]} and ${others} other${others > 1 ? 's' : ''}`;
      if (lang === 'de') return `${actors[0]} und ${others} andere`;
      return `${actors[0]} y ${others} más`;
    }
    return actors[0];
  }

  if (actors.length === 2 && count === 2) {
    if (lang === 'en') return `${actors[0]} and ${actors[1]}`;
    if (lang === 'de') return `${actors[0]} und ${actors[1]}`;
    return `${actors[0]} y ${actors[1]}`;
  }

  const others = count - 1;
  if (lang === 'en')
    return `${actors[0]} and ${others} other${others > 1 ? 's' : ''}`;
  if (lang === 'de') return `${actors[0]} und ${others} andere`;
  return `${actors[0]} y ${others} más`;
}

function getNotificationBody(
  type: string,
  lang: string,
  actorsText: string,
  actorCount: number,
  routeName?: string,
  text?: string,
): string {
  const hasRoute = !!routeName;
  const isPlural = actorCount > 1;

  switch (type) {
    case 'like': {
      if (lang === 'en') {
        return hasRoute
          ? `${actorsText} liked your ascent on '${routeName}'`
          : `${actorsText} liked your ascent`;
      }
      if (lang === 'de') {
        if (isPlural) {
          return hasRoute
            ? `${actorsText} mögen deine Begehung von '${routeName}'`
            : `${actorsText} mögen deine Begehung`;
        }
        return hasRoute
          ? `${actorsText} mag deine Begehung von '${routeName}'`
          : `${actorsText} mag deine Begehung`;
      }
      // Spanish default
      if (isPlural) {
        return hasRoute
          ? `A ${actorsText} les ha gustado tu encadene en '${routeName}'`
          : `A ${actorsText} les ha gustado tu encadene`;
      }
      return hasRoute
        ? `A ${actorsText} le ha gustado tu encadene en '${routeName}'`
        : `A ${actorsText} le ha gustado tu encadene`;
    }

    case 'comment': {
      if (lang === 'en') {
        return hasRoute
          ? `${actorsText} commented on your ascent on '${routeName}'`
          : `${actorsText} commented on your ascent`;
      }
      if (lang === 'de') {
        if (isPlural) {
          return hasRoute
            ? `${actorsText} haben deine Begehung von '${routeName}' kommentiert`
            : `${actorsText} haben deine Begehung kommentiert`;
        }
        return hasRoute
          ? `${actorsText} hat deine Begehung von '${routeName}' kommentiert`
          : `${actorsText} hat deine Begehung kommentiert`;
      }
      // Spanish default
      if (isPlural) {
        return hasRoute
          ? `${actorsText} han comentado en tu encadene en '${routeName}'`
          : `${actorsText} han comentado en tu encadene`;
      }
      return hasRoute
        ? `${actorsText} ha comentado en tu encadene en '${routeName}'`
        : `${actorsText} ha comentado en tu encadene`;
    }

    case 'mention': {
      if (lang === 'en') {
        return hasRoute
          ? `${actorsText} mentioned you in a comment on '${routeName}'`
          : `${actorsText} mentioned you in a comment`;
      }
      if (lang === 'de') {
        if (isPlural) {
          return hasRoute
            ? `${actorsText} haben dich in Kommentaren zu '${routeName}' erwähnt`
            : `${actorsText} haben dich in einem Kommentar erwähnt`;
        }
        return hasRoute
          ? `${actorsText} hat dich in einem Kommentar zu '${routeName}' erwähnt`
          : `${actorsText} hat dich in einem Kommentar erwähnt`;
      }
      // Spanish default
      if (isPlural) {
        return hasRoute
          ? `${actorsText} te han mencionado en comentarios en '${routeName}'`
          : `${actorsText} te han mencionado en comentarios`;
      }
      return hasRoute
        ? `${actorsText} te ha mencionado en un comentario en '${routeName}'`
        : `${actorsText} te ha mencionado en un comentario`;
    }

    case 'likedComment':
    case 'liked_comment': {
      if (lang === 'en') {
        return hasRoute
          ? `${actorsText} liked your comment on '${routeName}'`
          : `${actorsText} liked your comment`;
      }
      if (lang === 'de') {
        if (isPlural) {
          return hasRoute
            ? `${actorsText} mögen deinen Kommentar zu '${routeName}'`
            : `${actorsText} mögen deinen Kommentar`;
        }
        return hasRoute
          ? `${actorsText} mag deinen Kommentar zu '${routeName}'`
          : `${actorsText} mag deinen Kommentar`;
      }
      // Spanish default
      if (isPlural) {
        return hasRoute
          ? `A ${actorsText} les ha gustado tu comentario en '${routeName}'`
          : `A ${actorsText} les ha gustado tu comentario`;
      }
      return hasRoute
        ? `A ${actorsText} le ha gustado tu comentario en '${routeName}'`
        : `A ${actorsText} le ha gustado tu comentario`;
    }

    case 'message': {
      if (text) return text;
      if (lang === 'en') return 'You received a new message';
      if (lang === 'de') return 'Du hast eine neue Nachricht erhalten';
      return 'Has recibido un nuevo mensaje';
    }

    case 'follow': {
      if (lang === 'en') return `${actorsText} started following you`;
      if (lang === 'de') return `${actorsText} folgt dir jetzt`;
      return `${actorsText} ha empezado a seguirte`;
    }

    case 'follow_request': {
      if (lang === 'en') return `${actorsText} sent you a follow request`;
      if (lang === 'de')
        return `${actorsText} hat dir eine Folgeanfrage gesendet`;
      return `${actorsText} te ha enviado una solicitud de seguimiento`;
    }

    case 'follow_accepted': {
      if (lang === 'en') return `${actorsText} accepted your follow request`;
      if (lang === 'de')
        return `${actorsText} hat deine Folgeanfrage akzeptiert`;
      return `${actorsText} ha aceptado tu solicitud de seguimiento`;
    }

    default: {
      if (lang === 'en') return 'New notification';
      if (lang === 'de') return 'Neue Benachrichtigung';
      return 'Nueva notificación';
    }
  }
}

interface NotificationPreferences {
  notifications_enabled: boolean | null;
  notify_messages: boolean | null;
  notify_likes: boolean | null;
  notify_comments: boolean | null;
  notify_follows: boolean | null;
}

/** Aplica el maestro de cuenta y la preferencia de la categoría del tipo. */
function isNotificationAllowed(
  prefs: NotificationPreferences,
  type: string,
): boolean {
  if (prefs.notifications_enabled === false) return false;

  switch (type) {
    case 'message':
      return prefs.notify_messages !== false;
    case 'like':
    case 'likedComment':
    case 'liked_comment':
      return prefs.notify_likes !== false;
    case 'comment':
    case 'mention':
      return prefs.notify_comments !== false;
    case 'follow':
    case 'follow_request':
    case 'follow_accepted':
      return prefs.notify_follows !== false;
    default:
      return true;
  }
}

serve(async (req) => {
  try {
    const authHeader =
      req.headers.get('authorization') ||
      req.headers.get('Authorization') ||
      '';
    const apiKey = req.headers.get('apikey') || '';
    const secretHeader = req.headers.get('x-webhook-secret') || '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const supabaseSecretKey = Deno.env.get('SB_SECRET_KEY') || serviceRoleKey;
    const webhookSecret = Deno.env.get('NOTIFY_PUSH_SECRET') || '';

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      supabaseSecretKey,
    );

    const token = authHeader.replace(/^Bearer\s+/i, '');
    let isAuthorized =
      Boolean(
        webhookSecret &&
        (token === webhookSecret || secretHeader === webhookSecret),
      ) ||
      Boolean(
        supabaseSecretKey &&
        (token === supabaseSecretKey || apiKey === supabaseSecretKey),
      ) ||
      Boolean(
        serviceRoleKey &&
        (token === serviceRoleKey || apiKey === serviceRoleKey),
      );

    if (!isAuthorized && secretHeader) {
      const { data: validSecret } = await supabase.rpc(
        'verify_notify_push_secret',
        { p_secret: secretHeader },
      );
      isAuthorized = Boolean(validSecret);
    }

    if (!isAuthorized) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const { record } = await req.json();

    if (!record || !record.user_id) {
      return new Response(
        JSON.stringify({ error: 'Missing user_id in record' }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }

    // 0. Validate event against persisted database record to prevent spoofing
    if (record.type === 'message') {
      if (!record.id || !record.room_id) {
        return new Response(
          JSON.stringify({ error: 'Missing message id or room_id' }),
          {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

      const { data: persistedMsg } = await supabase
        .from('chat_messages')
        .select('id, room_id, sender_id, text')
        .eq('id', record.id)
        .eq('room_id', record.room_id)
        .maybeSingle();

      const { data: recipientParticipant } = await supabase
        .from('chat_participants')
        .select('user_id')
        .eq('room_id', record.room_id)
        .eq('user_id', record.user_id)
        .maybeSingle();

      if (
        !persistedMsg ||
        !recipientParticipant ||
        persistedMsg.sender_id === record.user_id
      ) {
        return new Response(
          JSON.stringify({ error: 'Invalid or non-existent message record' }),
          {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

      record.sender_id = persistedMsg.sender_id;
      record.text = persistedMsg.text;
    } else {
      if (!record.id) {
        return new Response(
          JSON.stringify({ error: 'Missing notification id' }),
          {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

      const { data: persistedNotif } = await supabase
        .from('notifications')
        .select('id, user_id, actor_id, type, resource_id')
        .eq('id', record.id)
        .eq('user_id', record.user_id)
        .maybeSingle();

      if (!persistedNotif) {
        return new Response(
          JSON.stringify({
            error: 'Invalid or non-existent notification record',
          }),
          {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

      record.type = persistedNotif.type;
      record.actor_id = persistedNotif.actor_id;
      record.resource_id = persistedNotif.resource_id;
    }

    // 1. Fetch recipient subscriptions
    const { data: subscriptions, error: subError } = await supabase
      .from('push_subscriptions')
      .select('id, subscription')
      .eq('user_id', record.user_id);

    if (subError) throw subError;

    if (!subscriptions || subscriptions.length === 0) {
      console.log('No subscriptions found for user:', record.user_id);
      return new Response(
        JSON.stringify({ success: true, message: 'No subscriptions' }),
        {
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }

    // 2. Fetch user profile preferences (master switch, categories, language)
    const { data: userProfile } = await supabase
      .from('user_profiles')
      .select(
        'notifications_enabled, notify_messages, notify_likes, notify_comments, notify_follows, language',
      )
      .eq('id', record.user_id)
      .maybeSingle();

    if (userProfile && !isNotificationAllowed(userProfile, record.type)) {
      return new Response(
        JSON.stringify({ success: true, message: 'Disabled by user' }),
        {
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }

    const lang = userProfile?.language || 'es';

    // 3. Fetch actor information and grouping info
    let actorName = '';
    const actorId = record.actor_id || record.sender_id;
    if (actorId) {
      const { data: actorProfile } = await supabase
        .from('user_profiles')
        .select('name')
        .eq('id', actorId)
        .maybeSingle();
      if (actorProfile?.name) {
        actorName = actorProfile.name;
      }
    }

    // 4. Fetch route name if resource_id is present
    let routeName = '';
    if (
      record.resource_id &&
      ['like', 'comment', 'mention', 'likedComment', 'liked_comment'].includes(
        record.type,
      )
    ) {
      const ascentId = Number(record.resource_id);
      if (!isNaN(ascentId) && ascentId > 0) {
        const { data: ascent } = await supabase
          .from('route_ascents')
          .select('routes(name)')
          .eq('id', ascentId)
          .maybeSingle();
        if (ascent?.routes) {
          routeName = (ascent.routes as { name: string }).name || '';
        }
      }
    }

    // 5. Query unread notifications for grouping
    const actorNames: string[] = [];
    if (actorName) {
      actorNames.push(actorName);
    }

    let unreadCount = 1;
    if (
      record.type &&
      record.type !== 'message' &&
      ['like', 'comment', 'mention', 'likedComment', 'liked_comment'].includes(
        record.type,
      ) &&
      record.resource_id
    ) {
      const { data: unreadRows, count } = await supabase
        .from('notifications')
        .select(
          'id, actor_id, actor:user_profiles!notifications_actor_id_fkey(name)',
          { count: 'exact' },
        )
        .eq('user_id', record.user_id)
        .eq('type', record.type)
        .eq('resource_id', record.resource_id)
        .is('read_at', null)
        .order('created_at', { ascending: false });

      if (count && count > 0) {
        unreadCount = count;
      }

      if (unreadRows && unreadRows.length > 0) {
        for (const row of unreadRows) {
          const name = (row.actor as { name: string } | null)?.name;
          if (name && !actorNames.includes(name)) {
            actorNames.push(name);
          }
        }
      }
    }

    const actorsText = formatActorsText(actorNames, lang, unreadCount);
    const body = getNotificationBody(
      record.type,
      lang,
      actorsText,
      Math.max(actorNames.length, unreadCount),
      routeName,
      record.text,
    );

    const title =
      record.type === 'message' && actorName ? actorName : 'ClimBeast';

    // 6. Group tag determination
    let tag = `cb-notif-${record.type || 'general'}`;
    if (record.type === 'message') {
      tag = `msg-${record.room_id || 'chat'}`;
    } else if (record.resource_id) {
      tag = `cb-notif-${record.type}-${record.resource_id}`;
    }

    // 7. Navigation target URL
    let targetUrl = record.url || '/home';
    if (
      !targetUrl.startsWith('/') &&
      !targetUrl.startsWith('https://climbeast.com')
    ) {
      targetUrl = '/home';
    }
    if (record.type === 'message' && record.room_id) {
      targetUrl = `/home?roomId=${record.room_id}`;
    } else if (
      record.resource_id &&
      ['like', 'comment', 'mention', 'likedComment', 'liked_comment'].includes(
        record.type,
      )
    ) {
      targetUrl = `/home?ascent=${record.resource_id}`;
    } else if (
      ['follow', 'follow_request', 'follow_accepted'].includes(record.type) &&
      record.actor_id
    ) {
      targetUrl = `/profile/${record.actor_id}`;
    }

    console.log(
      `Sending push (tag: ${tag}, unread: ${unreadCount}) to ${subscriptions.length} subs: "${body}"`,
    );

    const results = await Promise.allSettled(
      subscriptions.map((sub) => {
        const payload = JSON.stringify({
          notification: {
            title,
            body,
            icon: 'https://climbeast.com/logo/android-chrome-192x192.png',
            badge: 'https://climbeast.com/logo/climbeast-small.png',
            vibrate: [200, 100, 200],
            tag,
            renotify: true,
            data: {
              url: targetUrl,
              type: record.type,
              resource_id: record.resource_id,
            },
          },
        });

        const pushOptions = {
          TTL: 86400,
          urgency: 'high',
        };

        return webpush.sendNotification(sub.subscription, payload, pushOptions);
      }),
    );

    // Cleanup invalid subscriptions
    const { deletedIds, error: cleanupError } =
      await cleanupInvalidSubscriptions(supabase, subscriptions, results);

    if (deletedIds.length > 0) {
      console.log(`Cleaned up ${deletedIds.length} invalid subscriptions`);
    }
    if (cleanupError) {
      console.error('Error cleaning up invalid subscriptions:', cleanupError);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('Error sending push:', err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
