import { useTranslation } from 'react-i18next';
import { Pill } from '@/components/ui/Pill';
import { inviteIsOpen } from '@/engine/fleets/invites';
import { fleetLength } from '@/engine/fleets/opView';
import { MINUTE_MS } from '@/lib/age';

export function InvitedPill({ invitedAt, now }: { invitedAt: number; now: number }) {
  const { t } = useTranslation();
  const ago = now - invitedAt;
  return (
    <Pill tone={inviteIsOpen(invitedAt, now) ? 'success' : 'neutral'} className="whitespace-nowrap">
      {ago < MINUTE_MS
        ? t('fleets.invite.sent')
        : t('fleets.invite.sentAgo', { ago: fleetLength(ago) })}
    </Pill>
  );
}
