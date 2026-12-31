import { useTranslation } from 'react-i18next';
import { Tooltip } from '@/components/ui';
import { formatCompactNumber } from '@/lib/compactNumber';
import { formatCount } from '@/lib/formatCount';
import { suggestionClassName } from './materialsTableStyle';
import { useOwnedStockNotes, type OwnedStockOffer } from './useOwnedStockNotes';

export function OwnedStockSuggestion(offer: OwnedStockOffer) {
  const { t } = useTranslation();
  const { jobNote, offerNotes, owned } = useOwnedStockNotes(offer);
  const { suggestion, materialName, onApply } = offer;
  const exact = t('industry.useDetectedQuantity', { quantity: formatCount(suggestion) });
  const action = t('industry.useDetectedQuantity', { quantity: formatCompactNumber(suggestion) });
  const notes = jobNote === null ? offerNotes : [jobNote, ...offerNotes];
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
      {notes.length > 0 && (
        <span className="text-[0.6875rem] text-text-dim">{notes.join(' · ')}</span>
      )}
    </span>
  );
}
