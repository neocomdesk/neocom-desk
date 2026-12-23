import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import { invitedAtOf } from '@/engine/fleets/invites';
import { managesOp, opState, type FleetViewer } from '@/engine/fleets/ops';
import type { FleetOp, FleetPilotShip } from '@/engine/fleets/types';
import { recordInvite } from '../fleetStore';
import { FLEET_INVITE_ENDPOINTS, sendFleetInvite, type InviteFailure } from '../sendFleetInvite';

const FAILURE_KEY = {
  'no-fleet': 'fleets.invite.noFleet',
  offline: 'fleets.invite.offline',
  unconfirmed: 'fleets.invite.unconfirmed',
  'needs-permission': 'fleets.invite.unknown',
} as const;

export type InviteState =
  { kind: 'failed'; reason: string; unanswered: boolean } | { kind: 'invited'; at: number };

export interface FleetInvites {
  op: FleetOp;
  now: number;
  available: boolean;
  lacksPermission: boolean;
  stateOf: (characterId: number) => InviteState | null;
  isSending: (characterId: number) => boolean;
  invite: (pilot: FleetPilotShip) => void;
  notice: { message: string; press: number } | null;
  closeNotice: () => void;
  asking: boolean;
  stopAsking: () => void;
}

export function useFleetInvites(op: FleetOp, viewer: FleetViewer, now: number): FleetInvites {
  const { t } = useTranslation();
  const live = opState(op, now) === 'live';
  const available = live && viewer.boss;
  const shows = live && managesOp(viewer);
  const lacks = useCharacterLacksEndpoints(available ? op.bossId : null, FLEET_INVITE_ENDPOINTS);
  const [asking, setAsking] = useState(false);
  const [sending, setSending] = useState<ReadonlySet<number>>(new Set());
  const [failures, setFailures] = useState<ReadonlyMap<number, InviteFailure>>(new Map());
  const [notice, setNotice] = useState<FleetInvites['notice']>(null);

  const reasonOf = (failure: InviteFailure) => {
    if (failure.kind !== 'refused') return t(FAILURE_KEY[failure.kind]);
    return failure.message === null
      ? t('fleets.invite.unknown')
      : t('fleets.invite.refused', { message: failure.message });
  };
  const say = (message: string) =>
    setNotice((last) => ({ message, press: (last?.press ?? 0) + 1 }));

  const settle = (characterId: number, failure: InviteFailure | null) => {
    setSending((held) => new Set([...held].filter((id) => id !== characterId)));
    setFailures((held) => {
      const next = new Map(held);
      if (failure) next.set(characterId, failure);
      else next.delete(characterId);
      return next;
    });
  };

  const send = async ({ characterId, name }: FleetPilotShip) => {
    setSending((held) => new Set(held).add(characterId));
    const result = await sendFleetInvite(op, characterId);
    settle(characterId, result.ok ? null : result.failure);
    if (!result.ok) {
      if (result.failure.kind === 'needs-permission') setAsking(true);
      else say(t('fleets.invite.failedFor', { name, reason: reasonOf(result.failure) }));
      return;
    }
    const recorded = await recordInvite(op, characterId, Date.now()).catch(() => false);
    if (!recorded) say(t('fleets.invite.unrecorded', { name }));
  };

  return {
    op,
    now,
    available,
    lacksPermission: lacks,
    stateOf: (characterId) => {
      if (!shows) return null;
      const failure = failures.get(characterId);
      if (failure) {
        return {
          kind: 'failed',
          reason: reasonOf(failure),
          unanswered: failure.kind === 'unconfirmed',
        };
      }
      const at = invitedAtOf(op, characterId);
      return at === null ? null : { kind: 'invited', at };
    },
    isSending: (characterId) => sending.has(characterId),
    invite: (pilot) => {
      if (lacks) setAsking(true);
      else if (!sending.has(pilot.characterId)) void send(pilot);
    },
    notice,
    closeNotice: () => setNotice(null),
    asking,
    stopAsking: () => setAsking(false),
  };
}
