import { useTranslation } from 'react-i18next';
import { Pill } from '@/components/ui/Pill';
import { fleetLength } from '@/engine/fleets/opView';
import { MINUTE_MS } from '@/lib/age';

export function InvitedPill({ invitedAt, now }: { invitedAt: number; now: number }) {
  const { t } = useTranslation();
  const ago = now - invitedAt;
  return (
    <Pill tone="success">
      {ago < MINUTE_MS
        ? t('fleets.invite.sent')
        : t('fleets.invite.sentAgo', { ago: fleetLength(ago) })}
    </Pill>
  );
}
