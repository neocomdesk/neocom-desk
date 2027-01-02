import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui';
import { SkillFarmCheck } from './SkillFarmCheck';

interface SkillFarmModalProps {
  open: boolean;
  onClose: () => void;
  characterId?: number;
}

export function SkillFarmModal({ open, onClose, characterId }: SkillFarmModalProps) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={t('skillFarm.title')}>
      <SkillFarmCheck characterId={characterId} />
    </Modal>
  );
}
