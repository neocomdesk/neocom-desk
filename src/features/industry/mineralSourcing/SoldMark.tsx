import { useTranslation } from 'react-i18next';
import { Tooltip } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { formatIsk } from '@/lib/isk';

export function SoldMark({ gain }: { gain: number }) {
  const { t } = useTranslation();
  const text = t('industry.minerals.sellingSaves', { amount: formatIsk(gain) });
  return (
    <Tooltip content={text} openOnTap>
      <span
        role="img"
        aria-label={text}
        tabIndex={0}
        className="inline-flex min-h-6 min-w-6 items-center justify-center text-warning pointer-coarse:min-h-11 pointer-coarse:min-w-11"
      >
        <Icon.SellInstead size={Icon.ICON_SIZE.sm} aria-hidden="true" />
      </span>
    </Tooltip>
  );
}
