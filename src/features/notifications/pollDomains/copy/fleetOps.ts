import type { FleetOpStartingFire } from '@/engine/fleets/fleetAlert';
import type { FleetOpPostedFire } from '@/engine/fleets/postedAlert';
import { formatOpStart } from '@/features/fleets/opText';
import i18n from '@/i18n';
import { timeZoneFor, useTimeFormat } from '@/lib/timeFormat';
import { fired, type DomainCopy, type NoNames } from './shared';

export const fleetOpStartingCopy: DomainCopy<FleetOpStartingFire, NoNames> = {
  poll: (fire, character) => ({
    title: fired('fleetOpStarting', 'title'),
    body: fired('fleetOpStarting', 'body', { character, op: fire.title }),
  }),
};

export const fleetOpPostedCopy: DomainCopy<FleetOpPostedFire, NoNames> = {
  poll: (fire) => ({
    title: fired('fleetOpPosted', 'title'),
    body: fired('fleetOpPosted', 'body', {
      op: fire.title,
      type: i18n.t(`fleets.op.type.${fire.type}`),
      when: formatOpStart(fire.startsAt, timeZoneFor(useTimeFormat.getState().value), (key, vars) =>
        i18n.t(key, vars)
      ),
    }),
  }),
};
