import { db } from '@/db';
import {
  matchesChoice,
  postedByOthers,
  type FleetOpPostedFire,
  type FleetPostedSnapshot,
  type PostedList,
  type PostedOp,
} from '@/engine/fleets/postedAlert';
import type { FleetOpRecord } from '@/engine/fleets/sync';
import { resolveAffiliations } from '@/features/character/affiliations';
import { lastPullFor } from '@/features/fleets/fleetSync';
import { SNAPSHOT_SOURCES } from '../eventEntries';
import { fleetOpPostedChoice } from '../fleetOpPostedPrefs';
import { FLEET_OP_TYPES } from '@/engine/fleets/types';
import { hydrateNotificationPreferences, useNotificationPreferences } from '../preferences';
import { is, shapeGuard } from '../snapshotShape';
import { defineDomain } from './defineDomain';

const isPostedOp = shapeGuard<PostedOp>({
  opId: is.string,
  title: is.string,
  type: is.oneOf(FLEET_OP_TYPES),
  startsAt: is.number,
  postedAt: is.nullable(is.number),
  wanted: is.boolean,
});

const isPostedList = shapeGuard<PostedList>({
  listedAt: is.number,
  ops: is.arrayOf(isPostedOp),
});

async function communitiesOf(characterId: number) {
  const { loadMyCommunitiesCached } = await import('@/features/communities/communityStore');
  return loadMyCommunitiesCached(characterId);
}

async function audienceIds(
  characterId: number,
  ops: readonly FleetOpRecord[]
): Promise<ReadonlySet<string>> {
  const [affiliations, communities] = await Promise.all([
    resolveAffiliations([characterId]),
    ops.some((op) => op.audience.kind === 'community') ? communitiesOf(characterId) : [],
  ]);
  const affiliation = affiliations.get(characterId);
  if (!affiliation && ops.some((op) => op.audience.kind !== 'community')) {
    throw new Error('affiliation unknown');
  }
  return new Set([
    `corp:${affiliation?.corporation_id}`,
    `alliance:${affiliation?.alliance_id}`,
    ...communities.map(({ id }) => `community:${id}`),
  ]);
}

const flyable = new Set<string>();

async function mayFly(characterId: number, op: FleetOpRecord): Promise<boolean> {
  const key = `${characterId}:${op.id}:${op.server?.headerStamp}`;
  if (flyable.has(key)) return true;
  const { canFlyAny } = await import('@/features/fleets/fleetFits');
  const verdict = await canFlyAny(characterId, op.fits);
  if (verdict) flyable.add(key);
  return verdict !== false;
}

async function loadPosted(characterId: number): Promise<PostedList[] | null> {
  const listedAt = await lastPullFor(characterId);
  if (listedAt === null) return null;
  const [records, characters] = await Promise.all([
    db.fleetOps.toArray() as Promise<FleetOpRecord[]>,
    db.characters.toArray(),
  ]);
  const ops = postedByOthers(records, new Set(characters.map((c) => c.characterId)), Date.now());
  if (ops.length === 0) return [{ listedAt, ops: [] }];

  const visible = await audienceIds(characterId, ops).catch(() => null);
  if (visible === null) return null;
  await hydrateNotificationPreferences();
  const choice = fleetOpPostedChoice(useNotificationPreferences.getState().value);
  const seen = ops.filter((op) => visible.has(`${op.audience.kind}:${op.audience.id}`));
  return [
    {
      listedAt,
      ops: await Promise.all(
        seen.map(async (op) => ({
          opId: op.id,
          title: op.name,
          type: op.type,
          startsAt: op.startsAt,
          postedAt: op.server?.postedAt ?? null,
          wanted:
            matchesChoice(op, choice) && (!choice.flyableOnly || (await mayFly(characterId, op))),
        }))
      ),
    },
  ];
}

export const fleetOpsPostedDomain = defineDomain<
  PostedList,
  FleetPostedSnapshot,
  FleetOpPostedFire
>({
  source: SNAPSHOT_SOURCES.fleetOpsPosted,
  stateKey: 'notifications.pollerState.fleetOpsPosted',
  entriesKey: 'lists',
  forgetWhenOff: true,
  isEntry: isPostedList,
  load: loadPosted,
  toSnapshot: (lists, nowMs) => ({ lists: [...lists], nowMs }),
});
