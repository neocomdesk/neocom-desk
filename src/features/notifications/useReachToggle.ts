import { isBrowserChannelEnabled, useNotificationPreferences } from './preferencesStore';
import { setDeviceNotificationPrefs } from './preferences';
import {
  promptStateAfterAsk,
  useNotificationPermission,
  useNotificationPromptState,
} from './permission';
import { REACH_PATHS, withReachPath, type ReachPath } from './reachPaths';
import { enableWebPush } from './webPush';

export function useReachToggle(): (path: ReachPath, on: boolean) => void {
  const { permission, refresh } = useNotificationPermission();
  const setPromptState = useNotificationPromptState((state) => state.setValue);
  return (path, on) => {
    const prefs = useNotificationPreferences.getState().value;
    const pushWasOff =
      !prefs.masterEnabled || !isBrowserChannelEnabled(prefs) || permission !== 'granted';
    const pathsOff = withReachPath(prefs.pathsOff, path, on);
    if (!on) {
      void setDeviceNotificationPrefs({ ...prefs, pathsOff });
      return;
    }
    void setDeviceNotificationPrefs({
      ...prefs,
      pathsOff,
      masterEnabled: true,
      browserEnabled: true,
    });
    if (!pushWasOff) return;
    void enableWebPush().then(async ({ permission: outcome }) => {
      if (outcome === 'granted') {
        await setDeviceNotificationPrefs({
          ...useNotificationPreferences.getState().value,
          pathsOff: REACH_PATHS.filter((other) => other !== path),
        });
      }
      await setPromptState(promptStateAfterAsk(outcome));
      refresh();
    });
  };
}
