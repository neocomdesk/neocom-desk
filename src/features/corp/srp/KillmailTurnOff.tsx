import { useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useIsPhone } from '@/lib/useIsPhone';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useActiveCorporationId } from '../owner';
import type { KillmailSource } from '../srpClaimTypes';
import { turnOffCorpKillmails } from './killmailGrant';

export function KillmailTurnOff({
  source,
  onChanged,
}: {
  source: KillmailSource;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const corporationId = useActiveCorporationId();
  const [open, setOpen] = useState(false);
  const isHolder = source.characterId === characterId;
  if (characterId === null || corporationId === null) return null;
  if (source.status !== 'on' || source.late || !(source.canManage || isHolder)) return null;
  const label = t('srp.detected.source.turnOffKillmails');
  return (
    <>
      <Button size="sm" aria-haspopup="dialog" aria-label={label} onClick={() => setOpen(true)}>
        {phone ? t('srp.detected.source.turnOff') : label}
      </Button>
      <ConfirmDialog
        open={open}
        title={t('srp.detected.source.offTitle')}
        body={t('srp.detected.source.offBody', { name: source.characterName ?? '' })}
        actionLabel={t('srp.detected.source.turnOff')}
        failedLabel={t('srp.detected.source.result.offFailed')}
        onConfirm={async () => {
          await turnOffCorpKillmails({ characterId, corporationId, asHolder: isHolder });
          flushSync(() => setOpen(false));
          onChanged();
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
