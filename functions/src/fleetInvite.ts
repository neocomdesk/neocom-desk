import { HttpsError } from 'firebase-functions/v2/https';
import type { Caller } from './actorAuth.js';
import { listCollection, nextStamp, opRef } from './fleetOpsDocs.js';
import { endedAtOf } from './fleetModel.js';
import { bossRights, creatorRights, type FleetList } from './fleetOps.js';
import {
  denied,
  isAudienceMember,
  liveOp,
  readOp,
  refused,
  viewerOfCaller,
  type FleetDeps,
} from './fleetOpsStore.js';
import { notifyServerEvent, type ServerEventNotifyDeps } from './serverEventNotify.js';
import type { FleetInviteSentFire } from './serverEvents.js';
import { MINUTE_MS } from './timeConstants.js';

export const INVITE_PUSH_GAP_MS = 2 * MINUTE_MS;
const INVITABLE_LISTS: readonly FleetList[] = ['waitlist', 'signup'];

export type FleetInviteDeps = FleetDeps & ServerEventNotifyDeps;

export async function recordFleetInvite(
  deps: FleetInviteDeps,
  caller: Caller,
  input: { opId: string; characterId: number }
): Promise<{ invitedAt: number }> {
  const viewer = viewerOfCaller(caller);
  const ref = opRef(deps.db, input.opId);
  const before = await readOp(deps, input.opId);
  const member = await isAudienceMember(deps, viewer, before.audience);
  const { invitedAt, fire } = await deps.db.runTransaction(async (tx) => {
    const op = await liveOp(tx, ref);
    if (!creatorRights(op, [caller], member) && !bossRights(op, [viewer.characterId])) {
      throw denied();
    }
    const now = deps.now();
    if (op.startedAt === null || endedAtOf(op, op.lastReadAt, now) !== null) {
      throw refused('This Fleet Op is not under way', 'not-live');
    }
    const found = await tx.getAll(
      ...INVITABLE_LISTS.map((list) => listCollection(ref, list).doc(String(input.characterId)))
    );
    const held = found.filter((entry) => entry.exists);
    if (held.length === 0) {
      throw new HttpsError('not-found', 'This pilot is not on this Fleet Op', {
        reason: 'not-listed',
      });
    }
    const last = Math.max(0, ...held.map((entry) => Number(entry.get('invitedAt') ?? 0)));
    if (now - last < INVITE_PUSH_GAP_MS) return { invitedAt: last, fire: null };
    for (const entry of held) tx.update(entry.ref, { invitedAt: now });
    tx.update(ref, { updatedAt: nextStamp(now, op.updatedAt) });
    const invited: FleetInviteSentFire = {
      eventId: 'fleetInviteSent',
      characterId: input.characterId,
      opId: op.id,
      opName: op.name,
      list: found[0]!.exists ? 'waitlist' : 'signup',
      invitedAt: now,
    };
    return { invitedAt: now, fire: invited };
  });
  if (fire) await notifyServerEvent(fire.eventId, deps, async () => [fire], { opId: fire.opId });
  return { invitedAt };
}
