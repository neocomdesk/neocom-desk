import { ignoreIdbTeardown } from '@/db/teardown';
import { setAppBadgeCount } from './badge';
import { readFeed } from './feed';
import { waitingFeedEntries } from './feedSelection';
import {
  useNotificationPreferences,
  hydrateNotificationPreferences,
  isFeedChannelEnabled,
} from './preferencesStore';
import { useSnoozeStore } from './snooze';

export async function refreshAppBadge(): Promise<void> {
  await ignoreIdbTeardown(deriveAppBadge());
}

async function deriveAppBadge(): Promise<void> {
  await hydrateNotificationPreferences();
  const prefs = useNotificationPreferences.getState().value;
  if (!prefs.masterEnabled || !isFeedChannelEnabled(prefs)) {
    await setAppBadgeCount(0);
    return;
  }
  await useSnoozeStore.getState().hydrate();
  const waiting = waitingFeedEntries(
    await readFeed(),
    prefs,
    useSnoozeStore.getState().value,
    Date.now()
  );
  await setAppBadgeCount(waiting.length);
}
