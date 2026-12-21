import { isBrowserChannelEnabled, useNotificationPreferences } from './preferencesStore';
import { setDeviceNotificationPrefs } from './preferences';
import {
  promptStateAfterAsk,
  useNotificationPermission,
  useNotificationPromptState,
} from './permission';
import { withReachPath, type ReachPath } from './reachPaths';
import { enableWebPush } from './webPush';

export function useReachToggle(): (path: ReachPath, on: boolean) => void {
  const { permission, refresh } = useNotificationPermission();
  const setPromptState = useNotificationPromptState((state) => state.setValue);
  return (path, on) => {
    const prefs = useNotificationPreferences.getState().value;
    const pathsOff = withReachPath(prefs.pathsOff, path, on);
    if (!on) {
      void setDeviceNotificationPrefs({ ...prefs, pathsOff });
      return;
    }
    const pushWasOff =
      !prefs.masterEnabled || !isBrowserChannelEnabled(prefs) || permission !== 'granted';
    void setDeviceNotificationPrefs({
      ...prefs,
      pathsOff,
      masterEnabled: true,
      browserEnabled: path === 'open' ? prefs.browserEnabled : true,
    });
    if (!pushWasOff) return;
    void enableWebPush().then(async ({ permission: outcome }) => {
      await setPromptState(promptStateAfterAsk(outcome));
      refresh();
    });
  };
}
