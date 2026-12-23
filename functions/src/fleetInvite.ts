import { HttpsError } from 'firebase-functions/v2/https';
import type { Caller } from './actorAuth.js';
import { invitesCollection, listCollection, nextStamp, opRef } from './fleetOpsDocs.js';
import { endedAtOf } from './fleetModel.js';
import { runsAsBoss } from './fleetOps.js';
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
export const INVITE_PUSH_CAP = 5;
export const INVITE_PENDING_MS = 5_000;

export type FleetInviteDeps = FleetDeps & Omit<ServerEventNotifyDeps, 'ignoreQuietHours'>;

interface InvitePushes {
  at: number;
  pushes: number;
  pending: boolean;
}

const NO_PUSHES: InvitePushes = { at: 0, pushes: 0, pending: false };

const inFlight = (held: InvitePushes, now: number) =>
  held.pending && now - held.at < INVITE_PENDING_MS;

const mayPush = (held: InvitePushes, now: number) =>
  held.pending || (held.pushes < INVITE_PUSH_CAP && now - held.at >= INVITE_PUSH_GAP_MS);

export async function recordFleetInvite(
  deps: FleetInviteDeps,
  caller: Caller,
  input: { opId: string; characterId: number }
): Promise<{ invitedAt: number }> {
  const viewer = viewerOfCaller(caller);
  const ref = opRef(deps.db, input.opId);
  const before = await readOp(deps, input.opId);
  const member = await isAudienceMember(deps, viewer, before.audience);
  const pilot = String(input.characterId);
  const pushesRef = invitesCollection(ref).doc(pilot);
  const { invitedAt, push } = await deps.db.runTransaction(async (tx) => {
    const op = await liveOp(tx, ref);
    if (!runsAsBoss(op, viewer, member)) throw denied();
    const now = deps.now();
    if (endedAtOf(op, op.lastReadAt, now) !== null) {
      throw refused('This Fleet Op is over', 'over');
    }
    const [waiting, signUp, pushes] = await tx.getAll(
      listCollection(ref, 'waitlist').doc(pilot),
      listCollection(ref, 'signup').doc(pilot),
      pushesRef
    );
    const entries = [waiting!, signUp!].filter((entry) => entry.exists);
    if (entries.length === 0) {
      throw new HttpsError('not-found', 'This pilot is not on this Fleet Op', {
        reason: 'not-listed',
      });
    }
    const held = (pushes!.data() as InvitePushes | undefined) ?? NO_PUSHES;
    if (inFlight(held, now)) {
      throw new HttpsError('unavailable', 'This invite is already being sent', {
        reason: 'push-pending',
      });
    }
    for (const entry of entries) tx.update(entry.ref, { invitedAt: now });
    tx.update(ref, { updatedAt: nextStamp(now, op.updatedAt) });
    if (op.rosterIds.includes(input.characterId) || !mayPush(held, now)) {
      return { invitedAt: now, push: null };
    }
    const count = held.pending ? held.pushes : held.pushes + 1;
    tx.set(pushesRef, { at: now, pushes: count, pending: true } satisfies InvitePushes);
    const fire: FleetInviteSentFire = {
      eventId: 'fleetInviteSent',
      characterId: input.characterId,
      opId: op.id,
      opName: op.name,
      list: waiting!.exists ? 'waitlist' : 'signup',
      invitedAt: now,
    };
    return { invitedAt: now, push: { fire, count } };
  });
  if (!push) return { invitedAt };

  const { fire, count } = push;
  const outcome = await notifyServerEvent(
    fire.eventId,
    { ...deps, ignoreQuietHours: count === 1 },
    async () => [fire],
    { opId: fire.opId }
  );
  if (outcome === 'failed') {
    await pushesRef.set({ at: 0, pushes: count - 1, pending: false } satisfies InvitePushes);
    throw new HttpsError('unavailable', 'The pop-up could not be sent', { reason: 'push-failed' });
  }
  await pushesRef.update({ pending: false });
  return { invitedAt };
}
