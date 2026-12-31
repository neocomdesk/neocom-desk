import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { UnpricedBlueprintKind } from '@/engine/blueprintKind';
import { ownCopyCheck, type OwnCopyCheck } from '@/engine/contracts/ownCopyCheck';
import { loadPublicBpcContracts } from '@/features/bpcContracts/syncedContracts';
import type { PriceCheckRowModel } from '@/features/contracts/ContractPriceCheck';
import { similarCopyRows } from '@/features/contracts/copyPriceRows';
import type { ContractPriceCheckView } from '@/features/contracts/useContractPriceCheck';
import { formatSignedPercent } from '@/lib/formatSignedPercent';
import { formatContractIsk } from '@/lib/isk';
import type { Translate } from '@/lib/translate';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

async function loadListings() {
  const listings = await loadPublicBpcContracts();
  if (listings === null) throw new Error('blueprint listings unavailable');
  return listings.data;
}

function copyRows(t: Translate, check: OwnCopyCheck, asking: number): PriceCheckRowModel[] {
  if (check.kind === 'similar') {
    const rows = similarCopyRows(t, check);
    if (check.diff === null) return rows;
    const difference = {
      label: t('contractDetail.priceCheckDifferenceMedian'),
      value: formatSignedPercent(check.diff),
    };
    return [...rows, difference];
  }
  return [
    check.perRun === null
      ? { label: t('contractDetail.priceCheckAskingWhole'), value: formatContractIsk(asking) }
      : { label: t('contractDetail.priceCheckBpcThis'), value: formatContractIsk(check.perRun) },
    {
      label: t('contractDetail.priceCheckCopiesMedian'),
      value: formatContractIsk(check.medianPerRun),
    },
    {
      label: t('contractDetail.priceCheckCopiesCheapest'),
      value: formatContractIsk(check.cheapestPerRun),
    },
  ];
}

function footnoteKey(runsKnown: boolean, kind: UnpricedBlueprintKind | null) {
  if (runsKnown) return 'contractDetail.priceCheckCopiesNote';
  return kind === 'unstated'
    ? 'contractDetail.priceCheckCopiesNoteUnstated'
    : 'contractDetail.priceCheckCopiesNoteUnlisted';
}

export function useOwnCopyCheck({
  contractId,
  copyTypeId,
  kind,
  asking,
  plainHeading,
  now,
}: {
  contractId: number;
  copyTypeId: number | null;
  kind: UnpricedBlueprintKind | null;
  asking: number;
  plainHeading: string;
  now: number;
}): ContractPriceCheckView | null {
  const { t } = useTranslation();
  const load = useKeyedLoad(copyTypeId === null ? null : 'blueprint-listings', loadListings);
  const listings = load.data;
  const listedAsOriginal =
    listings?.originals?.some(
      (row) => row.contractId === contractId && row.typeId === copyTypeId
    ) ?? false;
  const check = useMemo(
    () =>
      copyTypeId === null || listings === undefined || listedAsOriginal
        ? null
        : ownCopyCheck({ contractId, typeId: copyTypeId, offers: listings.rows, now }),
    [contractId, copyTypeId, listings, listedAsOriginal, now]
  );

  if (copyTypeId === null) return null;
  const empty = { heading: plainHeading, rows: [], busy: false };
  if (load.status === 'loading') return { ...empty, busy: true };
  if (load.status === 'failed') {
    return { ...empty, message: t('contractDetail.priceCheckCopiesFailed') };
  }
  if (check === null) {
    if (kind === 'unstated') return null;
    return { ...empty, message: t('contractDetail.priceCheckCopiesTooFew') };
  }
  const rows = copyRows(t, check, asking);
  if (check.kind === 'similar') {
    return {
      heading: t('contractDetail.priceCheckHeadingBpc', { count: check.count }),
      rows,
      busy: false,
    };
  }
  return {
    heading: t('contractDetail.priceCheckHeadingCopies', { count: check.count }),
    rows,
    busy: false,
    footnote: t(footnoteKey(check.perRun !== null, kind)),
  };
}
