import { useTranslation } from 'react-i18next';
import { EMPTY_RIG_FIT } from '@/engine/industry/types';
import { securityBand } from '@/engine/securityStatus';
import { formatIsk } from '@/lib/isk';
import { textActionClassName } from '@/components/ui/textActionClassName';
import { shortStructureName } from '@/features/corp/structures/structureRows';
import { formatCostIndex } from './format';
import { pilotStructurePatch } from './buildLocationPatch';
import { clearedBuildLocation, type PlanPatch } from './planPatch';
import { UnknownTaxMark } from './UnknownTaxMark';
import type { useCheaperNearbySystems } from './useCheaperNearbySystems';

interface CheaperNearbyLineProps {
  cheapest: ReturnType<typeof useCheaperNearbySystems>[number];
  saving: number;
  movePlan: (patch: PlanPatch) => void;
}

export function CheaperNearbyLine({ cheapest, saving, movePlan }: CheaperNearbyLineProps) {
  const { t } = useTranslation();
  return (
    <>
      {t(
        cheapest.structure
          ? 'industry.ledger.cheaperNearbyStructure'
          : 'industry.ledger.cheaperNearby',
        {
          system: cheapest.name,
          count: cheapest.jumps,
          index: formatCostIndex(cheapest.index),
          amount: formatIsk(saving),
          structure: cheapest.structure && shortStructureName(cheapest.structure.name),
        }
      )}{' '}
      {cheapest.structure && (
        <>
          <UnknownTaxMark />{' '}
        </>
      )}
      <button
        type="button"
        className={textActionClassName('inline-flex')}
        onClick={() =>
          movePlan({
            buildSystemId: cheapest.id,
            buildSystemName: cheapest.name,
            ...clearedBuildLocation,
            security: securityBand(cheapest.security),
            ...(cheapest.structure ? pilotStructurePatch(cheapest.structure) : {}),
            ...(cheapest.npcStation
              ? {
                  facility: 'npcStation' as const,
                  rigFit: EMPTY_RIG_FIT,
                  facilityTaxPct: undefined,
                }
              : {}),
          })
        }
      >
        {t('industry.ledger.buildThere')}
      </button>
    </>
  );
}
