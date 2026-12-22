import { extractorExpiryMs } from '@/engine/pi/colonyPins';
import type { CharacterPlanetDetail } from '@/esi/endpoints';
import { isEventEnabledFor } from '@/features/notifications/eventSelection';
import {
  characterEventPrefs,
  isBrowserChannelEnabled,
  reachPathsOff,
  type NotificationPreferencesValue,
} from '@/features/notifications/preferencesStore';

export interface ColonyDetailOwner {
  characterId: number;
  detail: CharacterPlanetDetail | null;
}

export function charactersWithRunningExtractor(
  colonies: readonly ColonyDetailOwner[],
  nowMs: number
): number[] {
  const running = colonies.filter((colony) =>
    colony.detail?.pins.some((pin) => (extractorExpiryMs(pin) ?? 0) > nowMs)
  );
  return [...new Set(running.map((colony) => colony.characterId))];
}

export function extractorAlertOn(
  prefs: NotificationPreferencesValue,
  characterIds: readonly number[]
): boolean {
  if (!prefs.masterEnabled || !isBrowserChannelEnabled(prefs)) return false;
  if (reachPathsOff(prefs).has('timed')) return false;
  return characterIds.some((id) =>
    isEventEnabledFor(characterEventPrefs(prefs, id), 'planetaryExtractorExpiring', 'browser')
  );
}
