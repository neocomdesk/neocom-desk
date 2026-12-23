import { MINUTE_MS } from '../../lib/age';
import type { FleetOpRecord } from './sync';
import type { FleetOpType } from './types';
import { opState } from './ops';

export const POSTED_AUDIENCE_KINDS = ['corp', 'community', 'alliance'] as const;
export type PostedAudienceKind = (typeof POSTED_AUDIENCE_KINDS)[number];

export interface FleetOpPostedChoice {
  audiences: readonly PostedAudienceKind[];
  types: readonly FleetOpType[];
  flyableOnly: boolean;
}

export interface PostedOp {
  opId: string;
  title: string;
  type: FleetOpType;
  startsAt: number;
  postedAt: number;
  wanted: boolean;
}

export interface PostedList {
  pulledAt: number;
  ops: readonly PostedOp[];
}

export interface FleetPostedSnapshot {
  lists: readonly PostedList[];
  nowMs: number;
}

export interface FleetOpPostedFire {
  eventId: 'fleetOpPosted';
  characterId: number;
  opId: string;
  title: string;
  type: FleetOpType;
  startsAt: number;
}

const CLOCK_SKEW_MS = 2 * MINUTE_MS;

export function postedByOthers(
  ops: readonly FleetOpRecord[],
  mine: ReadonlySet<number>,
  now: number
): FleetOpRecord[] {
  return ops.filter(
    (op) =>
      op.server !== undefined &&
      (POSTED_AUDIENCE_KINDS as readonly string[]).includes(op.audience.kind) &&
      !mine.has(op.characterId) &&
      opState(op, now) !== 'done'
  );
}

export function matchesChoice(op: FleetOpRecord, choice: FleetOpPostedChoice): boolean {
  return (
    (choice.audiences as readonly string[]).includes(op.audience.kind) &&
    choice.types.includes(op.type)
  );
}

export function diffFleetOpPosted(
  characterId: number,
  prev: FleetPostedSnapshot | undefined,
  next: FleetPostedSnapshot
): FleetOpPostedFire[] {
  const before = prev?.lists[0];
  if (!before) return [];
  const known = new Set(before.ops.map((op) => op.opId));
  return next.lists
    .flatMap((list) => list.ops)
    .filter(
      (op) => op.wanted && !known.has(op.opId) && op.postedAt > before.pulledAt - CLOCK_SKEW_MS
    )
    .map(({ opId, title, type, startsAt }) => ({
      eventId: 'fleetOpPosted',
      characterId,
      opId,
      title,
      type,
      startsAt,
    }));
}
