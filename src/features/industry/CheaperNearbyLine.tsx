import { useTranslation } from 'react-i18next';
import { InfoTooltip } from '@/components/ui';
import { formatIsk } from '@/lib/isk';
import { textActionClassName } from '@/components/ui/textActionClassName';
import { shortStructureName } from '@/features/corp/structures/structureRows';
import { formatCostIndex } from './format';
import { cheaperNearbyPatch } from './buildLocationPatch';
import type { PlanPatch } from './planPatch';
import { UnknownTaxMark } from './UnknownTaxMark';
import type { useCheaperNearbySystems } from './useCheaperNearbySystems';

interface CheaperNearbyLineProps {
  cheapest: ReturnType<typeof useCheaperNearbySystems>[number];
  saving: number;
  movePlan: (patch: PlanPatch) => void;
}

export function CheaperNearbyLine({ cheapest, saving, movePlan }: CheaperNearbyLineProps) {
  const { t } = useTranslation();
  const patch = cheaperNearbyPatch(cheapest);
  const amount = formatIsk(saving);
  const summary = t('industry.ledger.cheaperNearbyShort', { system: cheapest.name, amount });
  const detail = t(
    cheapest.structure ? 'industry.ledger.cheaperNearbyStructure' : 'industry.ledger.cheaperNearby',
    {
      system: cheapest.name,
      count: cheapest.jumps,
      index: formatCostIndex(cheapest.index),
      amount,
      structure: cheapest.structure && shortStructureName(cheapest.structure.name),
    }
  );
  return (
    <>
      {summary}{' '}
      <InfoTooltip
        glyph="info"
        label={t('common.aboutLabel', { label: summary })}
        content={detail}
      />{' '}
      {cheapest.structure && (
        <>
          <UnknownTaxMark />{' '}
        </>
      )}
      {patch && (
        <button
          type="button"
          className={textActionClassName('inline-flex')}
          onClick={() => movePlan(patch)}
        >
          {t('industry.ledger.buildThere')}
        </button>
      )}
    </>
  );
}
