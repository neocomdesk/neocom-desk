import { POSTED_AUDIENCE_KINDS, type FleetOpPostedChoice } from '@/engine/fleets/postedAlert';
import { FLEET_ROLES, type FleetOpType } from '@/engine/fleets/types';
import { isRecord } from '@/engine/guards';
import type { NotificationPreferencesValue } from './preferencesStore';

export const FLEET_OP_TYPES = Object.keys(FLEET_ROLES) as FleetOpType[];

const DEFAULT_CHOICE: FleetOpPostedChoice = {
  audiences: ['corp', 'community'],
  types: FLEET_OP_TYPES,
  flyableOnly: true,
};

const isListOf = (raw: unknown, allowed: readonly string[]) =>
  Array.isArray(raw) && raw.every((entry) => allowed.includes(entry as string));

export function isFleetOpPostedChoice(raw: unknown): raw is FleetOpPostedChoice {
  return (
    isRecord(raw) &&
    isListOf(raw.audiences, POSTED_AUDIENCE_KINDS) &&
    isListOf(raw.types, FLEET_OP_TYPES) &&
    typeof raw.flyableOnly === 'boolean'
  );
}

export function fleetOpPostedChoice(value: NotificationPreferencesValue): FleetOpPostedChoice {
  return value.fleetOpPosted ?? DEFAULT_CHOICE;
}
