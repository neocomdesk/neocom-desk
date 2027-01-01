import { materialJobs } from '@/engine/industry/materialJobs';
import { pendingUnits, takeEveryOffer } from '@/engine/industry/ownedStockOffer';
import { JobBreakdown, JobsElsewhere } from './MaterialJobOffer';
import { StockWhere } from './StockWhere';
import { useJobConfirmation } from './useJobConfirmation';
import { formatCount } from '@/lib/formatCount';
import { useCallback, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useIsPhone } from '@/lib/useIsPhone';
import { useNavigate } from 'react-router-dom';
import { bpcSourcingHref } from '@/features/bpcContracts/bpcSourcingUrl';
import {
  Button,
  DataTable,
  EmptyState,
  FilterChip,
  MenuItem,
  Panel,
  Tooltip,
  IskAmount,
  IskFigureGroup,
} from '@/components/ui';
import { disabledClassName } from '@/components/ui/controlStyles';
import { MATERIAL_SECTIONS, type MaterialSection } from '@/engine/industry/groupSummary';
import { reprocessedDemand, reprocessedShortfall } from '@/engine/industry/oreBuyPlan';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';
import { formatIsk, formatIskCompact } from '@/lib/isk';
import type { CorpOwnedStockState } from './corpOwnedStock';
import {
  matchesMaterialFilter,
  shoppingRows,
  type MaterialFilter,
  type ShoppingRow,
} from './groupMaterialSections';
import { materialKindOf } from './materialKind';
import { useOwnOreMinerals } from './useOwnOreMinerals';
import { MineralSourcingDialog } from './mineralSourcing/MineralSourcingDialog';
import { SwapButton } from './SwapButton';
import { ColonyMadeMark } from './ColonyMadeMark';
import { useColonyMadeText } from './useColonyMadeText';
import type { DataTableColumn } from '@/components/ui';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { useTableExport } from '@/components/ui/useTableExport';
import type { BuildPlanRecord } from '@/db';
import type { DepthPrice } from '@/engine/industry/depthPrice';
import type { BuildGroupMember } from '@/engine/industry/groupRollup';
import { rowVolume } from '@/engine/industry/materialVolume';
import type { OwnedStockScope } from '@/engine/industry/ownedStock';
import { ownedStockOffer } from '@/engine/industry/ownedStockOffer';
import type { PiData } from '@/sde/types';
import { nameForType, volumeForType, type BlueprintCatalog } from './blueprintCatalog';
import { buildItemMenuProps } from './buildItemMenuProps';
import type { BuildGroup } from './buildGroups';
import { DepthPriceLine } from './DepthPriceLine';
import { formatVolume } from './format';
import { groupMaterialsCsvColumns } from './groupMaterialsCsv';
import { groupMaterialConsumers } from './groupMaterialConsumers';
import type { GroupRollupView } from './groupRollupView';
import { GroupUsedByModal } from './GroupUsedByModal';
import { OwnedStockHint } from './OwnedStockHint';
import { OwnedStockScopeControl } from './OwnedStockScopeControl';
import type { OwnedStockSnapshot } from './ownedStockDetection';
import {
  applyToGroupOwnedStock,
  groupMaterialTypeIdKey,
  ownedStockView,
  typeIdsFromKey,
} from './planMaterialsView';
import { HaveCell } from './EditableCell';
import type { BuyMaterialRow } from './useGroupBuyRows';
import { useDetectedOwnedStock } from './useDetectedOwnedStock';
import { useEditedCell } from './useEditedCell';
import { useOwnedStockBulk } from './useOwnedStockBulk';
import { TableScroll } from '@/components/ui/TableScroll';

const MATERIAL_FILTERS = [
  ['all', 'industry.groupFilterAll'],
  ['short', 'industry.groupFilterShort'],
  ['unpriced', 'industry.groupFilterUnpriced'],
  ['shared', 'industry.groupFilterShared'],
] as const;

const SECTION_LABEL = {
  blueprints: 'industry.groupCostBlueprints',
  minerals: 'industry.groupCostMinerals',
  components: 'industry.groupSectionComponents',
  planetary: 'industry.groupCostPlanetary',
  other: 'industry.groupCostOther',
} as const satisfies Record<MaterialSection, string>;

interface GroupMaterialsPanelProps {
  group: BuildGroup;
  plans: readonly BuildPlanRecord[];
  catalog: BlueprintCatalog;
  pi: PiData | null;
  ownedStockSnapshot: OwnedStockSnapshot;
  rollup: GroupRollupView['rollup'];
  members: readonly BuildGroupMember[];
  onOpenPlan: (planId: string) => void;
  buyRows: readonly BuyMaterialRow[];
  nothingToBuy: boolean;
  depthByType: ReadonlyMap<number, DepthPrice>;
  onOwnedStockChange: (ownedStock: Record<number, number>, countOwnedOre?: boolean) => void;
  onOwnedStockScopeChange: (scope: OwnedStockScope | undefined) => void;
  corpOwnedStock: CorpOwnedStockState;
  canBuild: (typeID: number) => boolean;
  onBuildInstead: (typeID: number) => void;
  refreshing: boolean;
  viewSwitch: ReactNode;
  otherView?: ReactNode;
}

export function GroupMaterialsPanel({
  group,
  plans,
  catalog,
  pi,
  ownedStockSnapshot,
  rollup,
  members,
  onOpenPlan,
  buyRows,
  nothingToBuy,
  depthByType,
  onOwnedStockChange,
  onOwnedStockScopeChange,
  corpOwnedStock,
  canBuild,
  onBuildInstead,
  refreshing,
  viewSwitch,
  otherView,
}: GroupMaterialsPanelProps) {
  const phone = useIsPhone();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [usedByTypeId, setUsedByTypeId] = useState<number | null>(null);
  const have = useEditedCell();
  const [filter, setFilter] = useState<MaterialFilter>('all');
  const [mineralsOpen, setMineralsOpen] = useState(false);
  const sectioned = useMemo(
    () =>
      shoppingRows(
        buyRows,
        materialKindOf(catalog, pi),
        (typeID) => groupMaterialConsumers(members, typeID).length,
        rollup.shoppingMaterials
      ),
    [buyRows, catalog, pi, members, rollup.shoppingMaterials]
  );
  const shown = sectioned.filter((row) => matchesMaterialFilter(row, filter));
  const mineralNeeds = useMemo(
    () =>
      reprocessedShortfall(
        buyRows.map((row) => ({ typeID: row.typeID, remainingQuantity: row.buyToShow }))
      ),
    [buyRows]
  );
  const mineralRequired = useMemo(() => reprocessedDemand(buyRows), [buyRows]);
  const hub = rollup.singleHub ? getTradeHub(rollup.hubIds[0]!) : undefined;
  const menuProps = useMemo(
    () => buildItemMenuProps(catalog, (typeId) => navigate(bpcSourcingHref(typeId))),
    [catalog, navigate]
  );
  const rowContextMenu = useMemo(
    () => (material: ShoppingRow, tr: ReactElement) =>
      menuProps.itemMenuFor(
        material.typeID,
        tr,
        groupMaterialConsumers(members, material.typeID).length >= 2 ? (
          <MenuItem onSelect={() => setUsedByTypeId(material.typeID)}>
            {t('industry.usedBy.menuItem')}
          </MenuItem>
        ) : undefined
      ),
    [menuProps, members, t]
  );

  const blueprintSignature = plans.map((p) => `${p.blueprintTypeID}`).join(',');
  const materialTypeIdsKey = useMemo(
    () => groupMaterialTypeIdKey(plans, { catalog, pi }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- blueprintSignature is the stable proxy for `plans`' structural identity; see comment above.
    [blueprintSignature, catalog, pi]
  );
  const materialTypeIds = useMemo(() => typeIdsFromKey(materialTypeIdsKey), [materialTypeIdsKey]);

  const detected = useDetectedOwnedStock(ownedStockSnapshot, materialTypeIds);
  const { detection } = useMemo(
    () => ownedStockView({ ...detected, scope: group.ownedStockScope }, t),
    [detected, group.ownedStockScope, t]
  );

  const ownedStockMap = useMemo(
    () =>
      new Map(Object.entries(group.ownedStock ?? {}).map(([typeID, qty]) => [Number(typeID), qty])),
    [group.ownedStock]
  );

  const updateOwnedStock = useCallback(
    (mutate: (next: Record<number, number>) => void, countOwnedOre?: boolean) => {
      const next: Record<number, number> = { ...group.ownedStock };
      mutate(next);
      if (countOwnedOre === undefined) onOwnedStockChange(next);
      else onOwnedStockChange(next, countOwnedOre);
    },
    [group.ownedStock, onOwnedStockChange]
  );

  const setOwnedQuantity = useCallback(
    (typeID: number, quantity: number | undefined) => {
      updateOwnedStock((next) => applyToGroupOwnedStock(next, [{ typeID, to: quantity }]));
    },
    [updateOwnedStock]
  );

  const oreRows = useMemo(
    () =>
      buyRows.map((row) => ({
        typeID: row.typeID,
        quantity: row.buyToShow + (ownedStockMap.get(row.typeID) ?? 0),
        subBuilds: [],
      })),
    [buyRows, ownedStockMap]
  );
  const fromOreFor = useOwnOreMinerals(
    {
      countOwnedOre: group.countOwnedOre,
      hubId: hub?.id ?? DEFAULT_TRADE_HUB.id,
      ownedStockScope: group.ownedStockScope,
      includeCorpAssets: false,
    },
    oreRows,
    detection.scopedQuantityFor,
    corpOwnedStock
  );
  const jobs = useMemo(
    () =>
      materialJobs(
        ownedStockSnapshot.pendingOutput,
        buyRows.map((row) => row.typeID),
        group.ownedStockScope,
        new Map(buyRows.map((row) => [row.typeID, row.builtQuantity ?? 0]))
      ),
    [ownedStockSnapshot.pendingOutput, buyRows, group.ownedStockScope]
  );
  const offerQuantityFor = useCallback(
    (typeID: number) =>
      detection.scopedQuantityFor(typeID) + fromOreFor(typeID) + jobs.units(typeID),
    [detection, fromOreFor, jobs]
  );

  const ownedBulk = useOwnedStockBulk({
    write: (changes, kind, restoreOreCounting) => {
      const clears = kind === 'none' && group.countOwnedOre === true;
      const next = restoreOreCounting ?? (kind === 'ore' ? true : clears ? false : undefined);
      updateOwnedStock((owned) => applyToGroupOwnedStock(owned, changes), next);
      return next === undefined ? undefined : (group.countOwnedOre ?? false);
    },
    ownedFor: (typeID) => ownedStockMap.get(typeID),
    scopedQuantityFor: offerQuantityFor,
  });
  const { request, dialog } = useJobConfirmation((write) => {
    if (write.kind === 'row') setOwnedQuantity(write.typeID, write.to);
    else ownedBulk.fillOffers(write.changes);
  });
  const useAllChanges = takeEveryOffer(
    buyRows,
    (typeID) => ownedStockMap.get(typeID),
    offerQuantityFor
  );
  const useAllPending = pendingUnits(useAllChanges, offerQuantityFor, jobs.units);

  const colonyMadeText = useColonyMadeText();

  const buyMaterialColumns = useMemo<DataTableColumn<ShoppingRow>[]>(
    () => [
      {
        id: 'material',
        header: t('industry.material'),
        primary: true,
        stickyStart: true,
        stickyStartOnPanel: true,
        sortValue: (material) => nameForType(catalog, material.typeID),
        render: (material) => (
          <span className="flex flex-wrap items-center gap-x-2">
            <span className="inline-flex min-w-0 items-center gap-x-1.5">
              <span className="truncate">{nameForType(catalog, material.typeID)}</span>
              <ColonyMadeMark text={colonyMadeText(material.typeID)} />
            </span>
            {canBuild(material.typeID) && (
              <SwapButton
                material={material}
                name={nameForType(catalog, material.typeID)}
                kind="build"
                advice={undefined}
                onClick={() => onBuildInstead(material.typeID)}
              />
            )}
          </span>
        ),
      },
      {
        id: 'usedBy',
        header: t('industry.groupUsedByColumn'),
        stackAffix: { before: `${t('industry.groupUsedByColumn')} ` },
        align: 'right',
        className: 'tabular-nums text-text-dim',
        sortValue: (material) => material.usedBy,
        render: (material) => formatCount(material.usedBy),
      },
      {
        id: 'need',
        header: t('industry.errands.need'),
        stackAffix: { before: `${t('industry.errands.need')} ` },
        align: 'right',
        className: 'tabular-nums text-text-dim',
        sortValue: (material) => material.quantity,
        render: (material) => formatCount(material.quantity),
      },
      {
        id: 'volume',
        header: t('industry.volume'),
        phoneHidden: true,
        align: 'right',
        className: 'tabular-nums',
        sortValue: (material) =>
          rowVolume(material, (typeID) => volumeForType(catalog, typeID)) ?? undefined,
        render: (material) => {
          const volume = rowVolume(material, (typeID) => volumeForType(catalog, typeID));
          return (
            <span data-dense-omit>
              {volume === null ? t('common.unknown') : formatVolume(volume)}
            </span>
          );
        },
      },
      {
        id: 'owned',
        header: t('industry.errands.haveColumn'),
        headerCellClassName: 'w-32',
        stackAffix: { before: `${t('industry.errands.haveColumn')} ` },
        align: 'right',
        sortValue: (material) => ownedStockMap.get(material.typeID) ?? 0,
        render: (material) => {
          const owned = ownedStockMap.get(material.typeID);
          const scopedQuantity = detection.scopedQuantityFor(material.typeID);
          const offer = ownedStockOffer(material, offerQuantityFor(material.typeID), owned);
          const inJobs = pendingUnits(
            [{ typeID: material.typeID, to: offer ?? 0 }],
            offerQuantityFor,
            jobs.units
          );
          return (
            <HaveCell
              id={material.typeID}
              name={nameForType(catalog, material.typeID)}
              owned={owned}
              cell={have}
              hint={
                <>
                  <StockWhere
                    detection={detection}
                    typeID={material.typeID}
                    materialName={nameForType(catalog, material.typeID)}
                  />
                  <JobBreakdown assets={scopedQuantity} jobs={jobs.units(material.typeID)} />
                  {offer !== null && (
                    <OwnedStockHint
                      inJobs={inJobs}
                      scopedQuantity={scopedQuantity}
                      detection={detection}
                      materialName={nameForType(catalog, material.typeID)}
                      suggestion={offer}
                      fromOre={fromOreFor(material.typeID)}
                      reduction={detection.reducedFor?.(material.typeID) ?? null}
                      onApply={() =>
                        request(inJobs, { kind: 'row', typeID: material.typeID, to: offer })
                      }
                    />
                  )}
                </>
              }
              onCommit={(quantity) => setOwnedQuantity(material.typeID, quantity)}
            />
          );
        },
      },
      {
        id: 'stillToBuy',
        header: t('industry.errands.buyColumn'),
        cardCorner: true,
        align: 'right',
        headerClassName: 'whitespace-nowrap',
        className: 'tabular-nums',
        sortValue: (material) => material.buyToShow,
        render: (material) => (
          <span className="flex flex-col items-start gap-0.5 sm:items-end">
            <span className={material.buyToShow === 0 ? 'text-success' : 'font-semibold'}>
              {material.buyToShow === 0
                ? t('industry.stillToBuyCovered')
                : formatCount(material.buyToShow)}
            </span>
            {material.unpriced && material.buyToShow > 0 && (
              <span className="text-[0.6875rem] text-warning">{t('industry.unpriced')}</span>
            )}
            {material.buyToShow > 0 && depthByType.get(material.typeID) && (
              <DepthPriceLine depth={depthByType.get(material.typeID)!} />
            )}
          </span>
        ),
      },
      {
        id: 'cost',
        header: t('industry.groupCostColumn'),
        phoneHidden: true,
        align: 'right',
        className: 'tabular-nums',
        sortValue: (material) => material.cost ?? undefined,
        render: (material) => (
          <span data-dense-omit>
            {material.cost === null ? (
              t('common.unknown')
            ) : (
              <IskAmount value={material.cost} decimals={0} />
            )}
          </span>
        ),
      },
    ],
    [
      t,
      catalog,
      ownedStockMap,
      detection,
      setOwnedQuantity,
      depthByType,
      have,
      canBuild,
      onBuildInstead,
      offerQuantityFor,
      jobs,
      request,
      fromOreFor,
      colonyMadeText,
    ]
  );

  const buyMaterialsCsv = useMemo(
    () =>
      groupMaterialsCsvColumns(
        t,
        (typeID) => nameForType(catalog, typeID),
        (typeID) => volumeForType(catalog, typeID),
        (typeID) => ownedStockMap.get(typeID)
      ),
    [t, catalog, ownedStockMap]
  );
  const buyMaterialsExport = useTableExport({
    surface: 'build-group-materials',
    rows: shown,
    columns: buyMaterialsCsv,
  });

  const exportMenu = !otherView && buyRows.length > 0 && !refreshing && (
    <TableActionsMenu name={t('industry.groupMaterials')} tableExport={buyMaterialsExport} />
  );

  return (
    <>
      <div className="space-y-2">
        <Panel
          title={t('industry.groupMaterials')}
          metaOwnRow
          padded={false}
          actions={
            <>
              {viewSwitch}
              {!phone && exportMenu}
            </>
          }
        >
          <div className="flex flex-wrap items-center gap-2 py-2.5 pr-3 pl-2.5">
            {otherView ? (
              <p className="text-xs text-text-dim">{t('industry.groupBeforeOwned')}</p>
            ) : (
              MATERIAL_FILTERS.map(([value, label]) => (
                <FilterChip
                  key={value}
                  label={t(label)}
                  count={sectioned.filter((row) => matchesMaterialFilter(row, value)).length}
                  selected={filter === value}
                  onToggle={() => setFilter(filter === value ? 'all' : value)}
                />
              ))
            )}
            {Object.keys(mineralRequired).length > 0 && (
              <span className="ml-auto">
                <Tooltip content={hub ? null : t('industry.groupMineralsMixedHubs')}>
                  <Button
                    size="sm"
                    aria-disabled={!hub || refreshing}
                    className={hub && !refreshing ? undefined : disabledClassName}
                    onClick={() => hub && !refreshing && setMineralsOpen(true)}
                  >
                    {t('industry.minerals.action')}
                  </Button>
                </Tooltip>
              </span>
            )}
          </div>
          {otherView ?? (
            <>
              <div className="px-2.5 pb-2.5">
                <OwnedStockScopeControl
                  scope={group.ownedStockScope}
                  detectedStock={detected.stock}
                  detection={detection}
                  onChange={onOwnedStockScopeChange}
                  action={
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          request(useAllPending, { kind: 'all', changes: useAllChanges })
                        }
                      >
                        {useAllPending > 0
                          ? t('industry.useAllWithJobs')
                          : t('industry.useAllOwned')}
                      </Button>
                      <Button size="sm" onClick={() => ownedBulk.clearAll(rollup.tableMaterials)}>
                        {t('industry.useNoneOwned')}
                      </Button>
                      {phone && exportMenu}
                    </div>
                  }
                />
              </div>

              {nothingToBuy ? (
                <EmptyState title={t('industry.groupNothingToBuy')} className="py-6" />
              ) : buyRows.length > 0 && shown.length === 0 ? (
                <EmptyState
                  title={t('industry.groupFilterEmpty')}
                  className="py-6"
                  action={
                    <Button size="sm" onClick={() => setFilter('all')}>
                      {t('common.resetFilters')}
                    </Button>
                  }
                />
              ) : buyRows.length > 0 ? (
                <IskFigureGroup>
                  <TableScroll>
                    <DataTable
                      {...buyMaterialsExport.tableProps}
                      rowContextMenu={rowContextMenu}
                      rowMoreActions
                      columns={buyMaterialColumns}
                      rows={shown}
                      groupBy={{
                        allWidths: true,
                        minSize: 1,
                        key: (row) => row.section,
                        defaultExpanded: () => true,
                        groupCompare: (a, b) =>
                          MATERIAL_SECTIONS.indexOf(a[0]!.section) -
                          MATERIAL_SECTIONS.indexOf(b[0]!.section),
                        renderHeader: (rows) => {
                          const section = rows[0]!.section;
                          const total = rows.reduce((sum, row) => sum + (row.cost ?? 0), 0);
                          return (
                            <span className="flex flex-1 flex-wrap items-center gap-x-3">
                              <span className="font-semibold tracking-widest uppercase">
                                {t(SECTION_LABEL[section])}
                              </span>
                              <span className="ml-auto tabular-nums">
                                {formatIskCompact(total)}
                                <span className="sr-only">
                                  {' '}
                                  {t('common.iskExact', { amount: formatIsk(total, 2) })}
                                </span>
                                {rows.some((row) => row.cost === null) && (
                                  <span className="ml-1 text-warning">
                                    {t('industry.unpriced')}
                                  </span>
                                )}
                              </span>
                            </span>
                          );
                        },
                      }}
                      rowKey={(material) => material.typeID}
                      label={t('industry.groupMaterials')}
                      density="compact"
                      responsive="stack"
                      stackLayout="dense"
                      mobileSort
                    />
                  </TableScroll>
                  <JobsElsewhere count={jobs.elsewhere} className="px-4 py-2" />
                </IskFigureGroup>
              ) : null}
            </>
          )}
        </Panel>
        <p className="text-xs text-text-dim">{t('industry.groupEstimateNote')}</p>
      </div>
      {mineralsOpen && hub && (
        <MineralSourcingDialog
          open
          onClose={() => setMineralsOpen(false)}
          hub={hub}
          needs={mineralNeeds}
          required={mineralRequired}
          plan={{
            countOwnedOre: group.countOwnedOre,
            ownedStockScope: group.ownedStockScope,
            includeCorpAssets: false,
          }}
          corpOwnedStock={corpOwnedStock}
          haveFor={(typeID) => ownedStockMap.get(typeID)}
          onApplyHave={ownedBulk.fill}
          onSetHave={setOwnedQuantity}
          onUseHave={ownedBulk.fillOffers}
          onClearHave={ownedBulk.clearAll}
          onScopeChange={onOwnedStockScopeChange}
          scopeTypeIds={materialTypeIds}
        />
      )}
      <GroupUsedByModal
        typeID={usedByTypeId}
        onClose={() => setUsedByTypeId(null)}
        tableTotal={
          rollup.tableMaterials.find((line) => line.typeID === usedByTypeId)?.quantity ?? null
        }
        consumers={usedByTypeId === null ? [] : groupMaterialConsumers(members, usedByTypeId)}
        nameFor={(typeId) => nameForType(catalog, typeId)}
        onOpenPlan={onOpenPlan}
        itemMenuFor={menuProps.itemMenuFor}
        itemActionsFor={menuProps.itemActionsFor}
      />
      {dialog}
      {ownedBulk.toast}
    </>
  );
}
