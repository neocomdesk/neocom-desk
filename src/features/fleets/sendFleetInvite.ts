import { isOfflineFailure, isUnconfirmedWrite } from '@/esi/client';
import { getCharacterFleet, postFleetMember } from '@/esi/endpoints';
import { EsiError } from '@/esi/errors';
import type { EsiEndpointId } from '@/esi/registry';
import { reportWriteAuthFailure } from '@/esi/writeAuthFailure';
import type { FleetOp } from '@/engine/fleets/types';

export const FLEET_INVITE_ENDPOINTS: readonly EsiEndpointId[] = [
  'getCharacterFleet',
  'postFleetMember',
];

export type InviteFailure =
  | { kind: 'needs-permission' | 'no-fleet' | 'offline' | 'unconfirmed' }
  | { kind: 'refused'; message: string | null };

export type InviteResult = { ok: true } | { ok: false; failure: InviteFailure };

const isMissing = (error: unknown) => error instanceof EsiError && error.status === 404;

async function currentFleetId(bossId: number): Promise<number | null> {
  try {
    return (await getCharacterFleet(bossId)).data?.fleet_id ?? null;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

async function invite(op: Pick<FleetOp, 'bossId' | 'fleetId'>, characterId: number) {
  if (op.fleetId !== null) {
    try {
      await postFleetMember(op.bossId, op.fleetId, characterId);
      return true;
    } catch (error) {
      if (!isMissing(error)) throw error;
    }
  }
  const fleetId = await currentFleetId(op.bossId);
  if (fleetId === null || fleetId === op.fleetId) return false;
  await postFleetMember(op.bossId, fleetId, characterId);
  return true;
}

export async function sendFleetInvite(
  op: Pick<FleetOp, 'bossId' | 'fleetId'>,
  characterId: number
): Promise<InviteResult> {
  try {
    return (await invite(op, characterId))
      ? { ok: true }
      : { ok: false, failure: { kind: 'no-fleet' } };
  } catch (error) {
    if (isOfflineFailure(error)) {
      return {
        ok: false,
        failure: { kind: isUnconfirmedWrite(error) ? 'unconfirmed' : 'offline' },
      };
    }
    const outcome = await reportWriteAuthFailure(op.bossId, error, 'postFleetMember');
    if (outcome === 'grant-needed') return { ok: false, failure: { kind: 'needs-permission' } };
    const message = error instanceof EsiError && error.message !== '' ? error.message : null;
    return { ok: false, failure: { kind: 'refused', message } };
  }
}
