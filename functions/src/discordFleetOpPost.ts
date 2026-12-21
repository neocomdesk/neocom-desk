import type { Firestore } from 'firebase-admin/firestore';
import {
  fleetOpKey,
  fleetOpMessage,
  fleetOpStartKey,
  fleetOpStartMessage,
  rsvpComponents,
} from './discordPostMessages.js';
import {
  installedCorporationIds,
  postOnce,
  readFeedInstall,
  wasPosted,
  type OfficerPostDeps,
} from './discordOfficerPost.js';
import type { FleetOpHeader } from './fleetModel.js';
import { FLEET_OPS_COLLECTION, type StoredFleetOp } from './fleetOps.js';
import { MINUTE_MS } from './timeConstants.js';

export const FLEET_START_LEAD_MS = 30 * MINUTE_MS;

export interface FleetOpPostDeps extends OfficerPostDeps {
  appUrl: string;
}

export type FleetOpDiscordPost = (
  opId: string,
  header: FleetOpHeader,
  creatorCorporationId: number | null
) => Promise<void>;

export function postableCorporation(
  header: FleetOpHeader,
  creatorCorporationId: number | null
): number | null {
  if (header.discordSkip === true || header.endedAt !== null) return null;
  if (header.audience.kind === 'corp') {
    const id = Number(header.audience.id);
    return Number.isInteger(id) && id > 0 ? id : null;
  }
  return header.audience.kind === 'alliance' ? creatorCorporationId : null;
}

export async function postFleetOpToDiscord(
  deps: FleetOpPostDeps,
  opId: string,
  header: FleetOpHeader,
  creatorCorporationId: number | null
): Promise<void> {
  const corporationId = postableCorporation(header, creatorCorporationId);
  if (corporationId === null) return;
  await postOnce(
    deps,
    corporationId,
    'fleetOps',
    fleetOpKey(opId),
    fleetOpMessage(
      {
        opId,
        name: header.name,
        type: header.type,
        startsAt: header.startsAt,
        formUp: header.formUp,
      },
      deps.appUrl
    ),
    header.takesSignUps ? { components: rsvpComponents(opId) } : {}
  );
}

export async function corporationOps(
  db: Firestore,
  corporationId: number,
  now: number
): Promise<StoredFleetOp[]> {
  const snap = await db
    .collection(FLEET_OPS_COLLECTION)
    .where('audienceKey', '==', `corp:${corporationId}`)
    .where('visibleUntil', '>', now)
    .get();
  return snap.docs.map((doc) => doc.data() as StoredFleetOp).filter((op) => op.deletedAt === null);
}

export const upcomingOps = (ops: readonly StoredFleetOp[], now: number): StoredFleetOp[] =>
  ops
    .filter((op) => op.endedAt === null && op.startedAt === null && op.startsAt > now)
    .sort((a, b) => a.startsAt - b.startsAt);

export async function runFleetOpReminders(
  deps: FleetOpPostDeps
): Promise<{ corporations: number; reminded: number }> {
  let corporations = 0;
  let reminded = 0;
  const now = deps.now();
  for (const corporationId of await installedCorporationIds(deps.db)) {
    try {
      if (!(await readFeedInstall(deps.db, corporationId, 'fleetOps'))) continue;
      corporations++;
      const due = upcomingOps(await corporationOps(deps.db, corporationId, now), now).filter(
        (op) => op.startsAt <= now + FLEET_START_LEAD_MS && op.discordSkip !== true
      );
      for (const op of due) {
        if (!(await wasPosted(deps, corporationId, fleetOpKey(op.id)))) continue;
        const outcome = await postOnce(
          deps,
          corporationId,
          'fleetOps',
          fleetOpStartKey(op.id),
          fleetOpStartMessage(
            {
              opId: op.id,
              name: op.name,
              type: op.type,
              startsAt: op.startsAt,
              formUp: op.formUp,
            },
            deps.appUrl
          )
        );
        if (outcome === 'sent') reminded++;
      }
    } catch (err) {
      deps.log('Discord Fleet Op reminder failed for a corporation', {
        corporationId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  return { corporations, reminded };
}
