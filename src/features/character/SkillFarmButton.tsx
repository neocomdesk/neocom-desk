import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Modal } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { SkillFarmCheck } from './SkillFarmCheck';

export function SkillFarmButton({ characterId }: { characterId?: number }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <div data-card-click-ignore onContextMenu={(event) => open && event.stopPropagation()}>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Icon.SpFarm size={Icon.ICON_SIZE.sm} aria-hidden="true" />
        {t('skillFarm.open')}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t('skillFarm.title')}>
        <SkillFarmCheck characterId={characterId} />
      </Modal>
    </div>
  );
}
