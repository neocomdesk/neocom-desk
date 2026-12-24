import { useTranslation } from 'react-i18next';
import { Pill } from '@/components/ui/Pill';

export function LeftCorpPill() {
  const { t } = useTranslation();
  return <Pill tone="warning">{t('vetting.withdraw.leftCorp')}</Pill>;
}
