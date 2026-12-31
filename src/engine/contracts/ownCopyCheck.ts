import { copyContractRates } from '../blueprintCopyValue';
import { median } from '../math';
import { MIN_COMPARABLE_OFFERS } from './belowMarket';
import { bpcPerRunCheck, copyPerRun, type BpcPerRunCheck } from './bpcPerRunCheck';
import type { BpcContractRow } from './bpcSearch';

export type OwnCopyCheck =
  | (BpcPerRunCheck & { kind: 'similar' })
  | {
      kind: 'any';
      perRun: number | null;
      medianPerRun: number;
      cheapestPerRun: number;
      count: number;
    };

export function ownCopyCheck({
  contractId,
  typeId,
  offers,
}: {
  contractId: number;
  typeId: number;
  offers: readonly BpcContractRow[];
}): OwnCopyCheck | null {
  const copies = offers.filter((row) => row.typeId === typeId);
  const listed = copies.filter((row) => row.contractId === contractId);
  const own = listed.length === 1 ? listed[0]! : null;
  const similar = own && bpcPerRunCheck(own, copies);
  if (similar) return { kind: 'similar', ...similar };

  const rates = copyContractRates(copies.filter((row) => row.contractId !== contractId)).map(
    (rate) => rate.iskPerRun
  );
  if (rates.length < MIN_COMPARABLE_OFFERS) return null;
  return {
    kind: 'any',
    perRun: own && copyPerRun(own),
    medianPerRun: median(rates),
    cheapestPerRun: Math.min(...rates),
    count: rates.length,
  };
}
