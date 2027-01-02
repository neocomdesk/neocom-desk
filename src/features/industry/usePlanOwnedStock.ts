import { materialJobs } from '@/engine/industry/materialJobs';
import {
  offerableStock,
  offerableWithJobs,
  pendingUnits,
  takeEveryOffer,
} from '@/engine/industry/ownedStockOffer';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { BuildPlanRecord } from '@/db';
import { groupStockClaims, type GroupClaimMember } from '@/engine/industry/groupStockClaims';
import {
  evaluateSkillGate,
  mergeSkillGates,
  type SkillGateVerdict,
} from '@/engine/industry/skillGate';
import { useAccountSkillLevels } from '@/features/skills/useAccountSkillLevels';
import type { BlueprintCatalog } from './blueprintCatalog';
import type { BuildGroup } from './buildGroups';
import type { CorpOwnedStockState } from './corpOwnedStock';
import type { MaterialTableRow } from './subBuildPlan';
import type { OwnedStockSnapshot } from './ownedStockDetection';
import { useMaterialsInJobs } from './useMaterialsInJobs';
import { materialTypeIdKey, ownedStockView, typeIdsFromKey } from './planMaterialsView';
import { useOwnOreMinerals } from './useOwnOreMinerals';
import { useDetectedOwnedStock } from './useDetectedOwnedStock';

export type PlanGroup = Pick<BuildGroup, 'id' | 'name'> & { ownedStock?: Record<number, number> };

function withUnitsInJobs<C extends { free: number } | null>(
  claimsFor: (typeID: number) => C,
  inJobs: ReadonlyMap<number, number>
) {
  return (typeID: number) => {
    const claims = claimsFor(typeID);
    return claims && { ...claims, free: claims.free + (inJobs.get(typeID) ?? 0) };
  };
}

export function usePlanOwnedStock(
  plan: BuildPlanRecord,
  catalog: BlueprintCatalog,
  visibleMaterials: readonly MaterialTableRow[],
  ownedStockSnapshot: OwnedStockSnapshot,
  corpOwnedStock: CorpOwnedStockState,
  group: PlanGroup | null,
  groupMembers: readonly GroupClaimMember[]
) {
  const materialTypeIdsKey = useMemo(() => materialTypeIdKey(visibleMaterials), [visibleMaterials]);
  const materialTypeIds = useMemo(() => typeIdsFromKey(materialTypeIdsKey), [materialTypeIdsKey]);
  const {
    detectedStock,
    detection: baseDetection,
    characterNames,
  } = usePlanStockDetection(plan, materialTypeIds, ownedStockSnapshot, corpOwnedStock);

  const inJobs = useMaterialsInJobs([plan.id]);
  const assetClaimsFor = useMemo(
    () =>
      group !== null && groupMembers.length > 1
        ? withUnitsInJobs(groupStockClaims(plan, groupMembers, detectedStock), inJobs)
        : undefined,
    [group, plan, groupMembers, detectedStock, inJobs]
  );
  const assetQuantityFor = baseDetection.scopedQuantityFor;
  const scopedQuantityFor = useCallback(
    (typeID: number) => assetQuantityFor(typeID) + (inJobs.get(typeID) ?? 0),
    [assetQuantityFor, inJobs]
  );
  const mineralsOwned = useCallback(
    (typeID: number) => offerableStock(typeID, assetClaimsFor, scopedQuantityFor),
    [assetClaimsFor, scopedQuantityFor]
  );

  const fromOreFor = useOwnOreMinerals(plan, visibleMaterials, mineralsOwned, corpOwnedStock);
  const jobs = useMemo(
    () => materialJobs(ownedStockSnapshot.pendingOutput, materialTypeIds, plan.ownedStockScope),
    [ownedStockSnapshot.pendingOutput, materialTypeIds, plan.ownedStockScope]
  );
  const materialClaimsFor = useMemo(
    () =>
      assetClaimsFor
        ? withUnitsInJobs(groupStockClaims(plan, groupMembers, detectedStock, jobs.units), inJobs)
        : undefined,
    [assetClaimsFor, plan, groupMembers, detectedStock, jobs, inJobs]
  );
  const detection = useMemo(
    () => ({ ...baseDetection, scopedQuantityFor, fromOreFor, jobs }),
    [baseDetection, scopedQuantityFor, fromOreFor, jobs]
  );

  const offerWithJobsFor = (typeID: number) =>
    offerableWithJobs(typeID, materialClaimsFor, detection);
  const useAllIncludesJobs =
    pendingUnits(
      takeEveryOffer(
        visibleMaterials,
        (typeID) => plan.materialSourcing?.[typeID]?.ownedQuantity,
        offerWithJobsFor
      ),
      offerWithJobsFor,
      jobs.units
    ) > 0;

  const skillGateCharacterIds = [...characterNames.keys()];
  const accountSkills = useAccountSkillLevels(skillGateCharacterIds);
  const skillGates = useMemo(() => {
    const gates = new Map<number, SkillGateVerdict>();
    for (const material of visibleMaterials) {
      const requirements = catalog.byProductTypeID.get(material.typeID)?.blueprint.skills ?? [];
      gates.set(material.typeID, evaluateSkillGate(requirements, accountSkills));
    }
    return gates;
  }, [visibleMaterials, catalog, accountSkills]);

  const topLevelSkillGate = useMemo(
    () =>
      mergeSkillGates(
        visibleMaterials
          .filter((material) => material.subBuilds.length > 0)
          .map((material) => skillGates.get(material.typeID))
      ),
    [visibleMaterials, skillGates]
  );

  return {
    detectedStock,
    materialClaimsFor,
    accountSkills,
    skillGates,
    topLevelSkillGate,
    detection,
    assetClaimsFor,
    useAllIncludesJobs,
    characterNames,
  };
}

export function usePlanStockDetection(
  plan: Pick<BuildPlanRecord, 'includeCorpAssets' | 'ownedStockScope'>,
  typeIds: readonly number[],
  ownedStockSnapshot: OwnedStockSnapshot,
  corpOwnedStock: CorpOwnedStockState
) {
  const { t } = useTranslation();
  const includeCorpAssets = (plan.includeCorpAssets ?? false) && corpOwnedStock.available;
  const {
    stock: detectedStock,
    stockBeforeJobs,
    reductions,
    characterNames,
    locationNames,
    incompleteCharacters,
  } = useDetectedOwnedStock(
    ownedStockSnapshot,
    typeIds,
    includeCorpAssets ? corpOwnedStock.source : null
  );
  const { detection } = useMemo(
    () =>
      ownedStockView(
        {
          stock: detectedStock,
          stockBeforeJobs,
          reductions,
          scope: plan.ownedStockScope,
          characterNames,
          locationNames,
          incompleteCharacters,
          incompleteCorporation:
            includeCorpAssets && corpOwnedStock.incomplete ? corpOwnedStock.corporationName : null,
          corporationName: corpOwnedStock.corporationName,
        },
        t
      ),
    [
      detectedStock,
      stockBeforeJobs,
      reductions,
      plan.ownedStockScope,
      characterNames,
      locationNames,
      incompleteCharacters,
      includeCorpAssets,
      corpOwnedStock.incomplete,
      corpOwnedStock.corporationName,
      t,
    ]
  );
  return { detectedStock, detection, characterNames };
}
