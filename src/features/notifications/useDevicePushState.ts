import { useHydratedStore } from '@/lib/useHydratedStore';
import { webPushSupport } from '@/sync/webPushSupport';
import { channelOffReasons } from './channelOff';
import { useNotificationPermission } from './permission';
import { useNotificationPreferences } from './preferencesStore';
import { usePushFailure } from './pushFailure';
import { devicePushState, type PushState } from './pushState';

export function useDevicePushState(): PushState {
  const { permission } = useNotificationPermission();
  const prefsValue = useNotificationPreferences((state) => state.value);
  const pushFailure = usePushFailure((state) => state.value);
  useHydratedStore(usePushFailure);
  return devicePushState(
    channelOffReasons({
      permission,
      installRequired: webPushSupport() === 'requires-install',
      prefsValue,
    }),
    pushFailure
  );
}
