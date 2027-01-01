import { SIMILAR_COPY_WINDOW, type BpcPerRunCheck } from '@/engine/contracts/bpcPerRunCheck';
import { formatContractIsk } from '@/lib/isk';
import type { Translate } from '@/lib/translate';
import type { PriceCheckRowModel } from './ContractPriceCheck';

export function similarCopyRows(t: Translate, check: BpcPerRunCheck): PriceCheckRowModel[] {
  return [
    { label: t('contractDetail.priceCheckBpcThis'), value: formatContractIsk(check.perRun) },
    {
      label: t('contractDetail.priceCheckBpcMedian'),
      value: formatContractIsk(check.medianPerRun),
      note: t('contractDetail.priceCheckBpcMedianNote', SIMILAR_COPY_WINDOW),
    },
    {
      label: t('contractDetail.priceCheckBpcCheapest'),
      value: formatContractIsk(check.cheapestPerRun),
    },
  ];
}
