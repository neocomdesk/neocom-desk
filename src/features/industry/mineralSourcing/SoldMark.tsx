import { useTranslation } from 'react-i18next';
import { Pill } from '@/components/ui/Pill';
import { formatIsk } from '@/lib/isk';

export function SoldMark({ gain }: { gain: number }) {
  const { t } = useTranslation();
  if (gain <= 0) return null;
  return (
    <Pill tone="warning">{t('industry.minerals.worthMoreSold', { amount: formatIsk(gain) })}</Pill>
  );
}
