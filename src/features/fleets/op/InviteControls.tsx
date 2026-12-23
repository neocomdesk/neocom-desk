import { useTranslation } from 'react-i18next';
import { GrantBanner } from '@/app/GrantNote';
import { Button, Modal, Toast } from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { Pill } from '@/components/ui/Pill';
import type { FleetPilotShip } from '@/engine/fleets/types';
import { writeToClipboard } from '@/lib/clipboard';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { FLEET_INVITE_ENDPOINTS } from '../sendFleetInvite';
import { InvitedPill } from './InvitedPill';
import type { FleetInvites, InviteState } from './useFleetInvites';

export function InviteMark({ state, now }: { state: InviteState; now: number }) {
  const { t } = useTranslation();
  if (state.kind === 'invited') return <InvitedPill invitedAt={state.at} now={now} />;
  return (
    <Pill tone="warning" className="whitespace-nowrap">
      <HintText content={state.reason}>
        {t(state.unanswered ? 'fleets.invite.noAnswer' : 'fleets.invite.failed')}
      </HintText>
    </Pill>
  );
}

function CopyNameButton({ name }: { name: string }) {
  const { t } = useTranslation();
  const { copied, flash } = useCopyFeedback<'copied' | 'copyFailed'>(2000);
  const copy = () =>
    void writeToClipboard(name).then(
      () => flash('copied'),
      () => flash('copyFailed')
    );
  return (
    <Button size="sm" onClick={copy}>
      <span aria-live="polite">
        {copied ? t(`fleets.readiness.${copied}`) : t('fleets.signups.menu.copyName')}
      </span>
    </Button>
  );
}

export function InviteActions({
  invites,
  pilot,
}: {
  invites: FleetInvites;
  pilot: FleetPilotShip;
}) {
  const { t } = useTranslation();
  const { available, lacksPermission, op } = invites;
  const state = invites.stateOf(pilot.characterId);
  return (
    <>
      {(!available || lacksPermission || state?.kind === 'failed') && (
        <CopyNameButton name={pilot.name} />
      )}
      {available && pilot.characterId !== op.bossId && (
        <Button
          size="sm"
          className="max-sm:ml-auto"
          loading={invites.isSending(pilot.characterId)}
          onClick={() => invites.invite(pilot)}
        >
          {t(state?.kind === 'invited' ? 'fleets.invite.again' : 'fleets.invite.action')}
        </Button>
      )}
    </>
  );
}

export function InviteNotices({ invites }: { invites: FleetInvites }) {
  const { t } = useTranslation();
  const { op, notice } = invites;
  return (
    <>
      <Modal
        open={invites.asking}
        onClose={invites.stopAsking}
        title={t('fleets.invite.grantTitle')}
      >
        <div className="space-y-3 text-sm">
          <p className="text-text-dim">{t('fleets.invite.grantHint')}</p>
          <GrantBanner
            variant="ghost"
            characterId={op.bossId}
            endpoints={FLEET_INVITE_ENDPOINTS}
            standalone
          />
        </div>
      </Modal>
      {notice && (
        <Toast
          tone="danger"
          message={notice.message}
          instance={notice.press}
          onClose={invites.closeNotice}
        />
      )}
    </>
  );
}
