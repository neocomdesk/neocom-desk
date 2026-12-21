import { PROJECTABLE_EVENT_IDS } from '@/engine/projection';
import { NOTIFICATION_EVENT_IDS } from './events';
import { isServerPushedEvent } from './serverEvents';

export const OPEN_ONLY_EVENT_COUNT = NOTIFICATION_EVENT_IDS.filter(
  (id) => !(PROJECTABLE_EVENT_IDS as readonly string[]).includes(id) && !isServerPushedEvent(id)
).length;
