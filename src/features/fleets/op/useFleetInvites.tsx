import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantBanner } from '@/app/GrantNote';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import { Button, Modal, Tooltip } from '@/components/ui';
import { focusRingClassName, interactiveClassName } from '@/components/ui/controlStyles';
import { Pill } from '@/components/ui/Pill';
import { invitedAtOf } from '@/engine/fleets/invites';
import { opState, type FleetViewer } from '@/engine/fleets/ops';
import type { FleetOp, FleetPilotShip } from '@/engine/fleets/types';
import { writeToClipboard } from '@/lib/clipboard';
import { cx } from '@/lib/cx';
import { InvitedPill } from './InvitedPill';
import { recordInvite } from '../fleetStore';
import { FLEET_INVITE_ENDPOINTS, sendFleetInvite, type InviteFailure } from '../sendFleetInvite';

const FAILURE_KEY = {
  'no-fleet': 'fleets.invite.noFleet',
  offline: 'fleets.invite.offline',
  unconfirmed: 'fleets.invite.unconfirmed',
} as const;

export interface FleetInvites {
  available: boolean;
  mark: (characterId: number) => ReactNode;
  actions: (pilot: FleetPilotShip) => ReactNode;
  dialog: ReactNode;
}

export function useFleetInvites(op: FleetOp, viewer: FleetViewer, now: number): FleetInvites {
  const { t } = useTranslation();
  const live = opState(op, now) === 'live';
  const available = live && viewer.boss;
  const lacks = useCharacterLacksEndpoints(available ? op.bossId : null, FLEET_INVITE_ENDPOINTS);
  const [asking, setAsking] = useState(false);
  const [sending, setSending] = useState<ReadonlySet<number>>(new Set());
  const [failures, setFailures] = useState<ReadonlyMap<number, InviteFailure>>(new Map());

  const settle = (characterId: number, failure: InviteFailure | null) => {
    setSending((held) => new Set([...held].filter((id) => id !== characterId)));
    setFailures((held) => {
      const next = new Map(held);
      if (failure) next.set(characterId, failure);
      else next.delete(characterId);
      return next;
    });
  };

  const invite = async (characterId: number) => {
    if (lacks) {
      setAsking(true);
      return;
    }
    setSending((held) => new Set(held).add(characterId));
    const result = await sendFleetInvite(op, characterId);
    if (result.ok) await recordInvite(op, characterId, Date.now()).catch(() => undefined);
    settle(characterId, result.ok ? null : result.failure);
    if (!result.ok && result.failure.kind === 'needs-permission') setAsking(true);
  };

  const failureText = (failure: InviteFailure) => {
    if (failure.kind === 'refused' && failure.message !== null) {
      return t('fleets.invite.refused', { message: failure.message });
    }
    return failure.kind === 'refused' || failure.kind === 'needs-permission'
      ? t('fleets.invite.unknown')
      : t(FAILURE_KEY[failure.kind]);
  };

  const mark = (characterId: number) => {
    if (!live) return undefined;
    const failure = failures.get(characterId);
    if (failure) {
      return (
        <Tooltip content={failureText(failure)} openOnTap>
          <button
            type="button"
            className={cx('inline-flex rounded-xs', interactiveClassName, focusRingClassName)}
          >
            <Pill tone="warning">{t('fleets.invite.failed')}</Pill>
          </button>
        </Tooltip>
      );
    }
    const invitedAt = invitedAtOf(op, characterId);
    return invitedAt === null ? undefined : <InvitedPill invitedAt={invitedAt} now={now} />;
  };

  const actions = ({ characterId, name }: FleetPilotShip) => (
    <>
      {available && characterId !== op.bossId && (
        <Button
          size="sm"
          loading={sending.has(characterId)}
          onClick={() => {
            if (!sending.has(characterId)) void invite(characterId);
          }}
        >
          {t(
            invitedAtOf(op, characterId) === null ? 'fleets.invite.action' : 'fleets.invite.again'
          )}
        </Button>
      )}
      {(!available || lacks || failures.has(characterId)) && (
        <Button size="sm" onClick={() => void writeToClipboard(name).catch(() => undefined)}>
          {t('fleets.signups.menu.copyName')}
        </Button>
      )}
    </>
  );

  const dialog = (
    <Modal open={asking} onClose={() => setAsking(false)} title={t('fleets.invite.grantTitle')}>
      <div className="space-y-3 p-4 text-sm">
        <p className="text-text-dim">{t('fleets.invite.grantHint')}</p>
        <GrantBanner
          variant="ghost"
          characterId={op.bossId}
          endpoints={FLEET_INVITE_ENDPOINTS}
          standalone
        />
      </div>
    </Modal>
  );

  return { available, mark, actions, dialog };
}
