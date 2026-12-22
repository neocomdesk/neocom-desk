import { db } from '@/db';
import { requestNotificationPermission, type NotificationPermissionState } from './permission';
import { recordPushFailure, settlePushRegistration } from './pushFailure';
import { recordSeenEveTypes } from './seenEveTypes';
import { recordServerSupport } from './pushReach';
import { scheduleProjectionRebuild } from './projectionRebuildScheduler';
import { useNotificationPreferences } from './preferencesStore';
import { quietHoursPayload } from './quietTime';
import { recordAlertsGrantScopes } from './alertsGrant';
import { routeRulesForServer } from './nearbyRouteRules';
import { planDigestUpload, saveDigestState } from './dailyDigestUpload';
import { webPushSupport, type WebPushSupport } from '@/sync/webPushSupport';

export interface EnableWebPushResult {
  support: WebPushSupport;
  permission: NotificationPermissionState;
}

export async function enableWebPush(
  onAnswered?: (permission: NotificationPermissionState) => void
): Promise<EnableWebPushResult> {
  const support = webPushSupport();
  if (support === 'requires-install') {
    onAnswered?.('default');
    return { support, permission: 'default' };
  }

  const deviceRegistration =
    support === 'supported' ? import('@/sync/deviceRegistration') : undefined;
  deviceRegistration?.catch(() => {});

  const permission = await requestNotificationPermission();
  onAnswered?.(permission);
  if (permission === 'granted' && deviceRegistration) {
    try {
      const { registerDeviceForWebPush } = await deviceRegistration;
      const registration = await navigator.serviceWorker.ready;
      const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY ?? '';
      const [
        { enabledEveTypesByCharacter },
        { liveDependencies },
        { serverRegistrationsByCharacter },
      ] = await Promise.all([
        import('./projectionRebuild'),
        import('./foregroundPoller'),
        import('./serverEvents'),
      ]);
      const live = liveDependencies();
      const serverEventsByCharacter = await serverRegistrationsByCharacter(live);
      const { digest } = await planDigestUpload(
        new Map(),
        (await db.characters.toArray()).map((character) => character.characterId)
      );
      const result = await registerDeviceForWebPush(vapidKey, registration, new Map(), {
        digest,
        eveTypesByCharacter: await enabledEveTypesByCharacter(live),
        serverEventsByCharacter,
        quietHours: quietHoursPayload(useNotificationPreferences.getState().value),
        routeRules: await routeRulesForServer(serverEventsByCharacter),
      });
      settlePushRegistration(result);
      if (digest) await saveDigestState([]);
      await recordServerSupport(result);
      await recordSeenEveTypes(result?.seenTypes);
      await recordAlertsGrantScopes(result);
      scheduleProjectionRebuild(Promise.resolve());
    } catch (err) {
      console.error('Web Push device registration failed', err);
      void recordPushFailure(err);
    }
  }
  return { support, permission };
}
