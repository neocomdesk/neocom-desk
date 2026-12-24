import type { ComponentType } from 'react';
import type { CharacterRef } from './CharacterChipGrid';
import type { NotificationEventId } from './events';
import { FleetOpPostedOptions } from './FleetOpPostedOptions';
import type { NotificationPreferencesValue } from './preferences';

export interface EventOptions {
  labelKey: string;
  Body: ComponentType<{
    prefsValue: NotificationPreferencesValue;
    characters: readonly CharacterRef[];
  }>;
}

export const EVENT_OPTIONS: Partial<Record<NotificationEventId, EventOptions>> = {
  fleetOpPosted: {
    labelKey: 'settings.notifications.fleetOpPosted.whichOps',
    Body: FleetOpPostedOptions,
  },
};
