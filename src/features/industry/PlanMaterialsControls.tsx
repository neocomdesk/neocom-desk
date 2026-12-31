import type { RefObject } from 'react';
import type { BuildPlanRecord, PlanBuildStrategy } from '@/db';
import type { BuildStrategy } from '@/engine/industry/autoMakeOrBuy';
import type { craftScope } from '@/engine/industry/craftScope';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';
import type { CorpOwnedStockState } from './corpOwnedStock';
import { GroupOwnedDiffersHint } from './GroupOwnedDiffersHint';
import { MaterialsLayoutSwitch } from './MaterialsLayoutSwitch';
import type { MaterialsTableHandle } from './MaterialsTable';
import type { PhoneSort } from './MaterialsPhoneSort';
import { PlanMaterialsOptions } from './PlanMaterialsOptions';
import { groupOwnedDifference } from './planMaterialsView';
import type { PlanPatch } from './planPatch';
import type { MaterialTableRow } from './subBuildPlan';
import type { PlanGroup, usePlanOwnedStock } from './usePlanOwnedStock';

interface PlanMaterialsControlsProps {
  plan: BuildPlanRecord;
  catalog: BlueprintCatalog;
  visibleMaterials: readonly MaterialTableRow[];
  autoBuildMaxDepth: number;
  craftScopeList: ReturnType<typeof craftScope>;
  autoBuildDisabled: boolean;
  strategy: PlanBuildStrategy;
  onApplyAutoBuild: (options: { strategy: BuildStrategy }) => void;
  corpOwnedStock: CorpOwnedStockState;
  ownedStock: ReturnType<typeof usePlanOwnedStock>;
  materialsTable: RefObject<MaterialsTableHandle | null>;
  group: PlanGroup | null;
  update: (patch: PlanPatch) => void;
  phoneSort: PhoneSort;
  onPhoneSort: (sort: PhoneSort) => void;
}

export function PlanMaterialsControls({
  plan,
  catalog,
  visibleMaterials,
  autoBuildMaxDepth,
  craftScopeList,
  autoBuildDisabled,
  strategy,
  onApplyAutoBuild,
  corpOwnedStock,
  ownedStock,
  materialsTable,
  group,
  update,
  phoneSort,
  onPhoneSort,
}: PlanMaterialsControlsProps) {
  return (
    <div className="mb-3 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 md:gap-4">
        <MaterialsLayoutSwitch hideLabel />
        <PlanMaterialsOptions
          autoBuild={{
            maxDepth: autoBuildMaxDepth,
            scope: craftScopeList,
            disabled: autoBuildDisabled,
            strategy,
            onApply: onApplyAutoBuild,
          }}
          owned={{
            scope: plan.ownedStockScope,
            includeCorpAssets: plan.includeCorpAssets ?? false,
            countOwnedOre: plan.countOwnedOre ?? false,
            corpAvailable: corpOwnedStock.available,
            detectedStock: ownedStock.detectedStock,
            detection: ownedStock.detection,
            onScopeChange: (ownedStockScope) => update({ ownedStockScope }),
            onIncludeCorpAssetsChange: (include) => update({ includeCorpAssets: include }),
            onCountOwnedOreChange: (count) => update({ countOwnedOre: count }),
            includesJobs: ownedStock.useAllIncludesJobs,
            onFillAll: () => materialsTable.current?.fillAll(),
            onClearAll: () => materialsTable.current?.clearAll(),
          }}
          phoneSort={phoneSort}
          onPhoneSort={onPhoneSort}
        />
      </div>
      <GroupOwnedDiffersHint
        difference={
          group
            ? groupOwnedDifference(
                visibleMaterials.map(({ typeID }) => ({
                  typeID,
                  name: nameForType(catalog, typeID),
                })),
                plan.materialSourcing,
                group.ownedStock
              )
            : null
        }
        group={group}
      />
    </div>
  );
}
