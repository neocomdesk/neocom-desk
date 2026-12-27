import type { HaulingCost } from '@/engine/industry/hauling';
import { maskNumber } from '@/lib/numberMask';
import type { Translate } from '@/lib/translate';
import { formatVolume } from './format';

export function haulingMath({ rate, volume, anyUnknown }: HaulingCost, t: Translate): string {
  const known = formatVolume(volume);
  return t('industry.ledger.quantityTimesPrice', {
    quantity: anyUnknown ? t('industry.totalVolumeAtLeast', { volume: known }) : known,
    price: maskNumber(rate.iskPerM3),
  });
}
