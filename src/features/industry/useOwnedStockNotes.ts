import { useTranslation } from 'react-i18next';
import type { SiblingClaim } from '@/engine/industry/groupStockClaims';
import type { JobReduction, OwnedStockDetection } from './ownedStockDetection';
import { formatCount } from '@/lib/formatCount';

export interface OwnedStockOffer {
  inJobs?: number;
  scopedQuantity: number;
  fromOre?: number;
  detection: OwnedStockDetection;
  materialName: string;
  suggestion: number;
  claimedAhead?: readonly SiblingClaim[];
  reduction?: JobReduction | null;
  onApply: () => void;
}

export function useOwnedStockNotes({
  inJobs = 0,
  scopedQuantity,
  fromOre = 0,
  detection,
  claimedAhead = [],
  reduction = null,
}: OwnedStockOffer) {
  const { t } = useTranslation();
  const quantity = formatCount(scopedQuantity);
  const detected = detection.lowerBound
    ? t('industry.detectedOwnedAtLeast', { quantity })
    : t('industry.detectedOwned', { quantity });
  const claimedQuantity = claimedAhead.reduce((sum, claim) => sum + claim.quantity, 0);
  const claim =
    claimedAhead.length === 0
      ? null
      : claimedAhead.length === 1
        ? t('industry.groupClaimedIn', {
            quantity: formatCount(claimedQuantity),
            plan: claimedAhead[0].name,
          })
        : t('industry.groupClaimedInPlans', {
            quantity: formatCount(claimedQuantity),
            count: claimedAhead.length,
          });
  const reducedNote =
    reduction === null
      ? null
      : t('industry.jobReducedOffer', {
          quantity: formatCount(reduction.quantity),
          jobs: reduction.blueprintNames.join(', '),
        });
  const oreNote =
    fromOre > 0 ? t('industry.detectedFromOre', { quantity: formatCount(fromOre) }) : null;
  const jobNote = inJobs > 0 ? t('industry.inJobs', { quantity: formatCount(inJobs) }) : null;
  const present = (part: string | null): part is string => part !== null;
  const offerNotes = [oreNote, claim, reducedNote].filter(present);
  return {
    jobNote,
    offerNotes,
    owned: [detected, jobNote, ...offerNotes].filter(present).join(' · '),
  };
}
