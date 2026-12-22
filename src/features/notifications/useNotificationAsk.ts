import { webPushSupport } from '@/sync/webPushSupport';
import { useHydratedStore } from '@/lib/useHydratedStore';
import {
  promptStateAfterAsk,
  shouldShowPermissionExplainer,
  useGrantedHere,
  useNotificationPermission,
  useNotificationPromptState,
} from './permission';
import { enableWebPush } from './webPush';

export function useNotificationAsk(eligible: boolean) {
  const { value, setValue } = useNotificationPromptState();
  const { permission, refresh } = useNotificationPermission();
  const hydrated = useHydratedStore(useNotificationPromptState);
  const support = webPushSupport();
  const installRequired = support === 'requires-install';

  const visible = shouldShowPermissionExplainer({
    hydrated,
    seen: value.seen,
    hasCharacter: eligible,
    permission,
    installRequired,
  });

  const dismiss = () => void setValue({ seen: true, outcome: value.outcome });
  const enable = async (onGranted?: () => void) => {
    await enableWebPush((outcome) => {
      if (outcome === 'granted') {
        refresh();
        useGrantedHere.setState({ granted: true });
        onGranted?.();
      }
      void setValue(promptStateAfterAsk(outcome));
    });
  };

  return { visible, permission, installRequired, support, dismiss, enable };
}
