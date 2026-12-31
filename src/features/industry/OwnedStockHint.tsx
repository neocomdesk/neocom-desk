import { useTranslation } from 'react-i18next';
import { Tooltip, textActionClassName } from '@/components/ui';
import type { SiblingClaim } from '@/engine/industry/groupStockClaims';
import type { JobReduction, OwnedStockDetection } from './ownedStockDetection';
import { formatCompactNumber } from '@/lib/compactNumber';
import { formatCount } from '@/lib/formatCount';
import { suggestionClassName } from './materialsTableStyle';

interface OwnedStockHintProps {
  inJobs?: number;
  scopedQuantity: number;
  fromOre?: number;
  detection: OwnedStockDetection;
  materialName: string;
  suggestion: number;
  claimedAhead?: readonly SiblingClaim[];
  reduction?: JobReduction | null;
  compact?: boolean;
  onApply: () => void;
}

export function OwnedStockHint({
  inJobs = 0,
  scopedQuantity,
  fromOre = 0,
  detection,
  materialName,
  suggestion,
  claimedAhead = [],
  reduction = null,
  compact = false,
  onApply,
}: OwnedStockHintProps) {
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
  const owned = [detected, jobNote, oreNote, claim, reducedNote]
    .filter((part) => part !== null)
    .join(' · ');

  const exact = t('industry.useDetectedQuantity', { quantity: formatCount(suggestion) });
  if (compact) {
    const action = t('industry.useDetectedQuantity', { quantity: formatCompactNumber(suggestion) });
    const compactNote = [jobNote, oreNote, claim, reducedNote].filter((part) => part !== null);
    return (
      <span className="flex flex-col items-start">
        <Tooltip content={action === exact ? owned : `${exact} · ${owned}`}>
          <button
            type="button"
            onClick={onApply}
            aria-label={t('industry.errands.actionFor', { action, material: materialName })}
            className={suggestionClassName('accent')}
          >
            {action}
          </button>
        </Tooltip>
        {compactNote.length > 0 && (
          <span className="text-[0.6875rem] text-text-dim">{compactNote.join(' · ')}</span>
        )}
      </span>
    );
  }

  const offer = (
    <Tooltip content={owned}>
      <button
        type="button"
        onClick={onApply}
        aria-label={
          jobNote
            ? t('industry.useJobsFor', {
                quantity: formatCount(suggestion),
                material: materialName,
                detected: owned,
              })
            : t('industry.useDetectedFor', {
                quantity: formatCount(suggestion),
                material: materialName,
                detected: owned,
              })
        }
        className={textActionClassName(
          jobNote ? 'justify-end whitespace-pre-line text-right' : 'justify-end whitespace-nowrap'
        )}
      >
        {jobNote
          ? t('industry.useWithJobs', {
              quantity: formatCount(suggestion),
              jobs: formatCount(inJobs),
            })
          : claim === null && reducedNote === null && oreNote === null
            ? t('industry.useDetected')
            : exact}
      </button>
    </Tooltip>
  );
  const note = [oreNote, claim, reducedNote].filter((part) => part !== null).join(' · ');
  if (note === '') return offer;
  return (
    <span className="flex flex-wrap items-baseline justify-end gap-x-1">
      <span className="text-[0.6875rem] text-text-dim">
        {note}
        <span aria-hidden="true"> ·</span>
      </span>
      {offer}
    </span>
  );
}
