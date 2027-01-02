import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { SkillFarmModal } from './SkillFarmModal';

export function SkillFarmButton({ characterId }: { characterId?: number }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Icon.SpFarm size={Icon.ICON_SIZE.sm} aria-hidden="true" />
        {t('skillFarm.title')}
      </Button>
      <SkillFarmModal characterId={characterId} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
