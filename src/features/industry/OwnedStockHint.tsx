import { useTranslation } from 'react-i18next';
import { Tooltip, textActionClassName } from '@/components/ui';
import { formatCount } from '@/lib/formatCount';
import { useOwnedStockNotes, type OwnedStockOffer } from './useOwnedStockNotes';

export function OwnedStockHint(props: OwnedStockOffer) {
  const { t } = useTranslation();
  const { jobNote, offerNotes, owned } = useOwnedStockNotes(props);
  const { inJobs = 0, suggestion, materialName, onApply } = props;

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
          : offerNotes.length === 0
            ? t('industry.useDetected')
            : t('industry.useDetectedQuantity', { quantity: formatCount(suggestion) })}
      </button>
    </Tooltip>
  );
  if (offerNotes.length === 0) return offer;
  return (
    <span className="flex flex-wrap items-baseline justify-end gap-x-1">
      <span className="text-[0.6875rem] text-text-dim">
        {offerNotes.join(' · ')}
        <span aria-hidden="true"> ·</span>
      </span>
      {offer}
    </span>
  );
}
