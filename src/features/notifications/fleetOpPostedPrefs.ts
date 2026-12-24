import {
  POSTED_AUDIENCE_KINDS,
  type FleetOpPostedChoice,
  type PostedAudienceKind,
} from '@/engine/fleets/postedAlert';
import { FLEET_OP_TYPES } from '@/engine/fleets/types';
import type { NotificationPreferencesValue } from './preferencesStore';
import { is, shapeGuard } from './snapshotShape';

const DEFAULT_AUDIENCES: readonly PostedAudienceKind[] = ['corp', 'community'];

const isStoredChoice = shapeGuard<{
  audiences: readonly string[];
  types: readonly string[];
  flyableOnly: boolean;
}>({
  audiences: is.arrayOf(is.string),
  types: is.arrayOf(is.string),
  flyableOnly: is.boolean,
});

function knownOf<T extends string>(
  stored: readonly string[],
  known: readonly T[],
  fallback: readonly T[]
): readonly T[] {
  const kept = known.filter((entry) => stored.includes(entry));
  return kept.length === 0 && stored.length > 0 ? fallback : kept;
}

export function fleetOpPostedChoice(
  value: Pick<NotificationPreferencesValue, 'fleetOpPosted'>
): FleetOpPostedChoice {
  const stored = value.fleetOpPosted;
  if (!isStoredChoice(stored)) {
    return { audiences: DEFAULT_AUDIENCES, types: FLEET_OP_TYPES, flyableOnly: true };
  }
  return {
    audiences: knownOf(stored.audiences, POSTED_AUDIENCE_KINDS, DEFAULT_AUDIENCES),
    types: knownOf(stored.types, FLEET_OP_TYPES, FLEET_OP_TYPES),
    flyableOnly: stored.flyableOnly,
  };
}
