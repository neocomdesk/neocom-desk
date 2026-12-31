import { JobBreakdown, JobsElsewhere } from './MaterialJobOffer';
import { StockWhere } from './StockWhere';
import { useJobConfirmation } from './useJobConfirmation';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useImperativeHandle,
  useReducer,
  useRef,
  useState,
  type FocusEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Caret, DataTable, IskAmount, MenuItem, Toast, textActionClassName } from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { focusRingClassName, interactiveClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import type { UseTableExport } from '@/components/ui/useTableExport';
import type { MakeOrBuy } from '@/engine/industry/makeOrBuy';
import type { MaterialSourcing, MaterialSourcingMap } from '@/engine/industry/types';
import type { SkillGateVerdict } from '@/engine/industry/skillGate';
import { cx } from '@/lib/cx';
import { formatIskCompact } from '@/lib/isk';
import { ItemInfoLink } from '@/features/entities';
import type { ItemActionsFor, ItemMenuFor } from '@/features/market/ItemContextMenu';
import { buildMaterialsColumns } from './MaterialsColumns';
import { NotApplicable } from './NotApplicable';
import { HaveCell, HaveInput, PriceCell, PriceResetButton } from './EditableCell';
import { useEditedCell, type EditId } from './useEditedCell';
import {
  acquisitionTierLabel,
  buildSavings,
  editablePrice,
  isBuilt,
  materialPriceTag,
  materialRowState,
  shownDepth,
} from './materialRow';
import { DepthPriceMark } from './DepthPriceLine';
import type { DepthPrice } from '@/engine/industry/depthPrice';
import {
  clearEveryOwned,
  offerableWithJobs,
  ownedStockOffer,
  takeEveryOffer,
  pendingUnits,
  undoOwnedStockChanges,
  type OwnedStockChange,
} from '@/engine/industry/ownedStockOffer';
import type { GroupStockClaims } from '@/engine/industry/groupStockClaims';
import { OwnedStockHint } from './OwnedStockHint';
import type { OwnedStockDetection } from './ownedStockDetection';
import { buildRecipe, jobsOfRuns, type MaterialTableRow } from './subBuildPlan';
import { SkillGateMarker } from './SkillGateMarker';
import { MATERIAL_ERRANDS, errandSubtotal, type MaterialErrand } from './materialErrands';
import {
  INITIAL_EDIT_SESSION,
  editSessionGroups,
  shownSections,
  reduceEditSession,
  type SessionToastMessage,
} from './materialsEditSession';
import { useIsBelowDesktop } from '@/lib/useIsBelowDesktop';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { ownedStockBulkText } from './ownedStockBulkText';
import { MaterialsPhoneRow } from './MaterialsPhoneRow';
import type { PhoneSort } from './MaterialsPhoneSort';
import { MakeOrBuyMarker } from './MakeOrBuyMarker';
import { SwapButton } from './SwapButton';
import { ChangeTierButton } from './ChangeTierButton';
import {
  ERRAND_GLYPH,
  ERRAND_LABEL_KEY,
  ERRAND_TONE,
  suggestionClassName,
} from './materialsTableStyle';
import { formatCount } from '@/lib/formatCount';
import { TableScroll } from '@/components/ui/TableScroll';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { MaterialsRunOrder } from './MaterialsRunOrder';
import { MaterialsTree } from './MaterialsTree';
import { useMaterialsLayout } from './materialsLayout';
import type { KitSkillGate, MaterialsLayoutData, MaterialsLayoutKit } from './materialsLayoutKit';

interface MaterialsTableProps {
  materials: readonly MaterialTableRow[];
  nameFor: (typeID: number) => string;
  volumeFor: (typeID: number) => number | null;
  sourcing: MaterialSourcingMap | undefined;
  pricesReady: boolean;
  depthFor?: (typeID: number) => DepthPrice | undefined;
  onSourcingChange: (typeID: number, patch: MaterialSourcing) => void;
  onOwnedStockChange?: (changes: readonly OwnedStockChange[]) => void;
  ref?: Ref<MaterialsTableHandle>;
  detection?: OwnedStockDetection;
  groupClaimsFor?: (typeID: number) => GroupStockClaims | null;
  makeOrBuy?: ReadonlyMap<number, MakeOrBuy>;
  canBuildHere?: (typeID: number) => boolean;
  onToggleBuildHere?: (typeID: number, undoing?: boolean) => void;
  onBuildAll?: (typeIDs: readonly number[]) => void;
  ownedSellNet?: number | null;
  sellValueFor?: (typeID: number) => number | undefined;
  onShowRecipe?: (typeID: number) => void;
  onOpenAcquisitionPicker?: (typeID: number) => void;
  skillGates?: ReadonlyMap<number, SkillGateVerdict>;
  characterNameFor?: (characterId: number) => string;
  exportProps?: UseTableExport<MaterialTableRow>['tableProps'];
  itemMenuFor?: ItemMenuFor;
  itemActionsFor?: ItemActionsFor;
  onShowUsedBy?: (typeID: number) => void;
  layoutData?: MaterialsLayoutData;
  phoneSort?: PhoneSort;
}

export interface MaterialsTableHandle {
  fillAll: () => void;
  clearAll: () => void;
}

const VOLUME_HIDDEN_QUERY = '(max-width: 95.999rem)';

export function MaterialsTable({
  materials,
  nameFor,
  volumeFor,
  sourcing,
  pricesReady,
  onSourcingChange,
  onOwnedStockChange,
  ref,
  detection,
  groupClaimsFor,
  makeOrBuy,
  canBuildHere,
  onToggleBuildHere,
  onBuildAll,
  ownedSellNet,
  sellValueFor,
  onShowRecipe,
  onOpenAcquisitionPicker,
  onShowUsedBy,
  skillGates,
  characterNameFor,
  exportProps,
  itemMenuFor,
  itemActionsFor,
  depthFor,
  layoutData,
  phoneSort = 'plan',
}: MaterialsTableProps) {
  const { t } = useTranslation();
  const asRows = useIsBelowDesktop();
  const storedLayout = useMaterialsLayout((state) => state.value);
  useHydratedStore(useMaterialsLayout);
  const layout = layoutData ? storedLayout : 'sections';
  const volumeHidden = useMediaQuery(VOLUME_HIDDEN_QUERY);
  const idPrefix = useId();

  const [session, dispatch] = useReducer(reduceEditSession, INITIAL_EDIT_SESSION);
  const [haveOpen, setHaveOpen] = useState(false);
  const have = useEditedCell();
  const price = useEditedCell();
  function rowItems(material: MaterialTableRow): ReactNode {
    const usedBy = onShowUsedBy && !isBuilt(material) && material.acquisitionTier === undefined;
    const quietBuild =
      !isBuilt(material) &&
      material.acquisitionTier === undefined &&
      canToggle(material.typeID) &&
      !suggestsBuild(material);
    return (
      <>
        {quietBuild && (
          <MenuItem onSelect={() => toggleBuild(material)}>
            {t('industry.errands.buildInstead')}
            {gateFor(material.typeID) && (
              <Icon.Locked
                size={Icon.ICON_SIZE.sm}
                aria-label={t('industry.skillGateTooltipTitle')}
                className="text-warning"
              />
            )}
          </MenuItem>
        )}
        {usedBy && (
          <MenuItem onSelect={() => onShowUsedBy(material.typeID)}>
            {t('industry.usedBy.menuItem')}
          </MenuItem>
        )}
      </>
    );
  }
  const rowContextMenu = itemMenuFor
    ? (material: MaterialTableRow, tr: ReactElement) =>
        itemMenuFor(material.typeID, tr, rowItems(material))
    : undefined;
  const containerRef = useRef<HTMLDivElement>(null);

  const { held } = session;
  const groups = useMemo(() => editSessionGroups(held, materials), [held, materials]);
  const shown = useMemo(() => shownSections(groups), [groups]);
  const ownedFor = useCallback((typeID: number) => sourcing?.[typeID]?.ownedQuantity, [sourcing]);
  const jobsFor = (id: number) => detection?.jobs?.units(id) ?? 0;
  const offerQuantityFor = (typeID: number) => offerableWithJobs(typeID, groupClaimsFor, detection);

  function writeOwned(changes: readonly OwnedStockChange[]) {
    if (onOwnedStockChange) onOwnedStockChange(changes);
    else for (const { typeID, to } of changes) onSourcingChange(typeID, { ownedQuantity: to });
  }

  useEffect(() => {
    dispatch({ type: 'rendered', shown, ownedFor });
  }, [shown, ownedFor]);

  const toast = session.toast;

  useEffect(() => {
    const target = session.focusAfterToggle;
    if (!target) return;
    const el = containerRef.current?.querySelector<HTMLElement>(
      `[data-swap-for="${target.typeID}"][data-swap-kind="${target.kind}"]`
    );
    if (el) {
      dispatch({ type: 'focusSettled' });
      el.focus();
    } else if (shown.get(target.typeID) !== target.from) {
      dispatch({ type: 'focusSettled' });
      containerRef.current
        ?.querySelector<HTMLElement>(`[data-material-for="${target.typeID}"] :is(a, button)`)
        ?.focus();
    }
  });

  function applyBulk(kind: 'all' | 'none', changes: readonly OwnedStockChange[]) {
    if (changes.length > 0) writeOwned(changes);
    dispatch({ type: 'bulkApplied', kind, changes });
  }

  function undo() {
    const patch = session.toast?.undo;
    if (patch) {
      if (patch.kind === 'owned') writeOwned(undoOwnedStockChanges(patch.changes));
      else onToggleBuildHere?.(patch.typeID, true);
    }
    dispatch({ type: 'undone' });
  }

  const sectionLabel = useCallback((errand: MaterialErrand) => t(ERRAND_LABEL_KEY[errand]), [t]);

  function toastText(message: SessionToastMessage): string {
    switch (message.kind) {
      case 'moved':
        return t('industry.errands.moved', {
          material: nameFor(message.typeID),
          section: sectionLabel(message.to),
        });
      case 'movedMany':
        return t('industry.errands.movedMany', { count: message.count });
      default:
        return ownedStockBulkText(t, message);
    }
  }

  const commitOwned = useCallback(
    (typeID: number, ownedQuantity: number | undefined) => {
      dispatch({
        type: 'haveCommitted',
        typeID,
        before: sourcing?.[typeID]?.ownedQuantity,
        after: ownedQuantity,
      });
      onSourcingChange(typeID, { ownedQuantity });
    },
    [sourcing, onSourcingChange]
  );

  const { request, dialog } = useJobConfirmation((write) => {
    if (write.kind === 'row') commitOwned(write.typeID, write.to);
    else applyBulk('all', write.changes);
  });

  function fillAll() {
    const changes = takeEveryOffer(materials, ownedFor, offerQuantityFor);
    request(pendingUnits(changes, offerQuantityFor, jobsFor), { kind: 'all', changes });
  }

  useImperativeHandle(ref, () => ({
    fillAll,
    clearAll: () => applyBulk('none', clearEveryOwned(materials, ownedFor)),
  }));

  const toggleBuild = useCallback(
    (material: MaterialTableRow) => {
      if (!onToggleBuildHere) return;
      dispatch({
        type: 'buildToggled',
        typeID: material.typeID,
        building: material.subBuilds.length > 0,
      });
      onToggleBuildHere(material.typeID);
    },
    [onToggleBuildHere]
  );

  const canToggle = (typeID: number) =>
    canBuildHere?.(typeID) === true && onToggleBuildHere !== undefined;

  function gateFor(typeID: number): KitSkillGate | undefined {
    const verdict = skillGates?.get(typeID);
    return verdict?.gated && characterNameFor
      ? { verdict, nameForSkill: nameFor, nameForCharacter: characterNameFor }
      : undefined;
  }

  function buildChoice(material: MaterialTableRow) {
    return { advice: makeOrBuy?.get(material.typeID), toggleable: canToggle(material.typeID) };
  }

  function renderSwap(
    material: MaterialTableRow,
    built: boolean,
    { onSwap, compact = false }: { onSwap?: () => void; compact?: boolean } = {}
  ) {
    if (material.acquisitionTier) return null;
    const name = nameFor(material.typeID);
    const { advice, toggleable } = buildChoice(material);
    const swap = () => {
      onSwap?.();
      toggleBuild(material);
    };
    if (built) {
      return toggleable ? (
        <SwapButton
          material={material}
          name={name}
          kind="buy"
          advice={advice}
          compact={compact}
          onClick={swap}
        />
      ) : null;
    }
    if (!toggleable) {
      return isLocked(material.typeID) ? (
        <HintText
          content={t('industry.layout.reactionsOff')}
          className="text-[0.6875rem] text-text-dim"
        >
          {t('industry.layout.reactionsOffShort')}
        </HintText>
      ) : null;
    }
    if (material.subBuilds.length > 0) return null;
    const gate = gateFor(material.typeID);
    return (
      <SwapButton
        material={material}
        name={name}
        kind="build"
        advice={advice}
        skillGate={gate?.verdict}
        nameForCharacter={gate?.nameForCharacter}
        nameForSkill={gate?.nameForSkill}
        compact={compact}
        onClick={swap}
      />
    );
  }

  function offerFor(material: MaterialTableRow): number | null {
    if (!detection || material.acquisitionTier) return null;
    return ownedStockOffer(
      material,
      offerQuantityFor(material.typeID),
      sourcing?.[material.typeID]?.ownedQuantity
    );
  }

  function suggestsBuild(material: MaterialTableRow): boolean {
    return offerFor(material) === null && buildSavingsOf(material) !== null;
  }

  function buildSavingsOf(material: MaterialTableRow): number | null {
    return buildSavings(material, buildChoice(material).advice);
  }

  function renderName(material: MaterialTableRow, withNotes: boolean, badge = false) {
    const name = nameFor(material.typeID);
    const { advice, toggleable } = buildChoice(material);
    const built = isBuilt(material);
    const gate = built ? gateFor(material.typeID) : undefined;
    const savings = built ? buildSavingsOf(material) : null;
    return (
      <span
        data-material-for={material.typeID}
        className="flex min-w-0 flex-wrap items-center gap-x-1.5"
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <ItemInfoLink typeId={material.typeID}>{name}</ItemInfoLink>
          {!toggleable && !material.acquisitionTier && advice && (
            <MakeOrBuyMarker
              typeID={material.typeID}
              advice={advice}
              remaining={material.remainingQuantity}
              badge={badge}
            />
          )}
        </span>
        {gate && <SkillGateMarker {...gate} />}
        {withNotes && material.acquisitionTier && (
          <span className="text-[0.6875rem] whitespace-nowrap text-text-dim">
            {acquisitionTierLabel(t, material.acquisitionTier)}
          </span>
        )}
        {withNotes && savings !== null && (
          <span className="text-[0.6875rem] text-success tabular-nums">
            {t('industry.errands.savesVsBuying', { amount: formatIskCompact(savings) })}
          </span>
        )}
      </span>
    );
  }

  function renderSuggestion(
    material: MaterialTableRow,
    {
      built = isBuilt(material),
      quietBuild,
      onSwap,
      withRecipe = false,
    }: { built?: boolean; quietBuild: boolean; onSwap?: () => void; withRecipe?: boolean }
  ) {
    const name = nameFor(material.typeID);
    if (material.acquisitionTier) {
      return onOpenAcquisitionPicker ? (
        <ChangeTierButton
          name={name}
          compact
          onClick={() => onOpenAcquisitionPicker(material.typeID)}
        />
      ) : null;
    }
    const offer = renderOffer(material);
    const recipe = built && withRecipe && onShowRecipe && (
      <button
        type="button"
        aria-label={t('industry.errands.recipeFor', { material: name })}
        className={suggestionClassName('accent')}
        onClick={() => onShowRecipe(material.typeID)}
      >
        {t('industry.errands.recipe')}
      </button>
    );
    const hidden = !built && !quietBuild && canToggle(material.typeID) && !suggestsBuild(material);
    const swap = hidden ? null : renderSwap(material, built, { onSwap, compact: true });
    if (!offer && !recipe && !swap) return null;
    return (
      <span className="flex flex-wrap items-center gap-x-2">
        {offer}
        {recipe}
        {swap}
      </span>
    );
  }

  function isLocked(typeID: number): boolean {
    return layoutData?.methodFor(typeID) === 'reaction' && canBuildHere?.(typeID) !== true;
  }

  function renderWhere(material: MaterialTableRow) {
    if (!detection || material.acquisitionTier) return null;
    return (
      <StockWhere
        trigger="pin"
        detection={detection}
        typeID={material.typeID}
        materialName={nameFor(material.typeID)}
      />
    );
  }

  function renderStockNotes(material: MaterialTableRow) {
    if (!detection || material.acquisitionTier) return null;
    const claims = groupClaimsFor?.(material.typeID) ?? null;
    const overClaim = claims && !detection.lowerBound ? claims.overClaim : 0;
    return (
      <>
        <JobBreakdown
          assets={detection.scopedQuantityFor(material.typeID)}
          jobs={jobsFor(material.typeID)}
        />
        {overClaim > 0 && (
          <span className="text-[0.6875rem] text-warning">
            {t('industry.groupOverClaim', { quantity: formatCount(overClaim) })}
          </span>
        )}
      </>
    );
  }

  function renderOffer(material: MaterialTableRow) {
    const offer = offerFor(material);
    if (!detection || offer === null) return null;
    const inJobs = pendingUnits(
      [{ typeID: material.typeID, to: offer }],
      offerQuantityFor,
      jobsFor
    );
    return (
      <OwnedStockHint
        compact
        inJobs={inJobs}
        scopedQuantity={detection.scopedQuantityFor(material.typeID)}
        fromOre={detection.fromOreFor?.(material.typeID) ?? 0}
        detection={detection}
        materialName={nameFor(material.typeID)}
        suggestion={offer}
        claimedAhead={groupClaimsFor?.(material.typeID)?.ahead}
        reduction={detection.reducedFor?.(material.typeID) ?? null}
        onApply={() => request(inJobs, { kind: 'row', typeID: material.typeID, to: offer })}
      />
    );
  }

  function renderUseAll() {
    const changes = takeEveryOffer(materials, ownedFor, offerQuantityFor);
    if (!detection || changes.length < 2) return null;
    return (
      <button
        type="button"
        className={textActionClassName('gap-1.5 max-lg:order-last')}
        onClick={fillAll}
      >
        <Icon.Container size={Icon.ICON_SIZE.sm} aria-hidden="true" />
        {t('industry.errands.useAssetsAll', { count: changes.length })}
      </button>
    );
  }

  function renderHave(
    material: MaterialTableRow,
    fill = false,
    autoFocus = false,
    seed?: string,
    onSettle?: () => void
  ) {
    if (material.acquisitionTier) {
      return material.remainingQuantity === 0 ? (
        <span className="text-[0.6875rem] text-text-dim">
          {t('industry.blueprintAcquisitionOwned')}
        </span>
      ) : (
        <NotApplicable />
      );
    }
    return (
      <span className={cx('flex flex-col items-start gap-0.5 sm:items-end', fill && 'w-full')}>
        <HaveInput
          name={nameFor(material.typeID)}
          owned={sourcing?.[material.typeID]?.ownedQuantity}
          widthClassName={fill ? 'w-full' : 'w-20'}
          autoFocus={autoFocus}
          seed={seed}
          onSettle={onSettle}
          onCommit={(ownedQuantity) => commitOwned(material.typeID, ownedQuantity)}
        />
      </span>
    );
  }

  function renderHaveCell(material: MaterialTableRow, instance?: EditId) {
    if (material.acquisitionTier) return renderHave(material);
    const id = instance ?? material.typeID;
    return (
      <span className="flex items-start justify-end gap-0.5">
        {have.editing !== id && renderWhere(material)}
        <HaveCell
          id={id}
          name={nameFor(material.typeID)}
          owned={sourcing?.[material.typeID]?.ownedQuantity}
          cell={have}
          quietPencil
          hint={renderStockNotes(material)}
          onCommit={(ownedQuantity) => commitOwned(material.typeID, ownedQuantity)}
        />
      </span>
    );
  }

  function renderPrice(
    material: MaterialTableRow,
    inline = false,
    autoFocus = false,
    instance?: EditId
  ) {
    const name = nameFor(material.typeID);
    const priceTag = materialPriceTag(material, sourcing, pricesReady);
    if (isBuilt(material)) {
      return priceTag === 'unpriced' ? (
        <span className="text-[0.6875rem] text-warning">{t('industry.unpriced')}</span>
      ) : (
        <NotApplicable />
      );
    }
    const state = materialRowState(material, sourcing, pricesReady);
    const overridden = state.priceSource === 'override';
    const id = instance ?? material.typeID;
    const depth =
      inline || price.editing === id ? undefined : shownDepth(material, sourcing, depthFor);
    const unpriced = priceTag === 'unpriced';
    const tag =
      priceTag === 'override'
        ? { text: t('industry.priceSourceOverride'), tone: 'text-accent' }
        : priceTag === 'owned'
          ? { text: t('industry.priceSourceOwned'), tone: 'text-text-dim' }
          : priceTag === 'unpriced'
            ? { text: t('industry.unpriced'), tone: 'text-warning' }
            : null;
    const onFindBlueprint =
      unpriced && pricesReady && material.acquisitionTier && onOpenAcquisitionPicker
        ? () => onOpenAcquisitionPicker(material.typeID)
        : undefined;
    return (
      <span
        className={
          inline
            ? 'inline-flex flex-wrap items-center justify-end gap-x-1.5 gap-y-0.5'
            : 'flex flex-col items-start gap-0.5 sm:items-end'
        }
      >
        {inline && (
          <span className="text-text-dim" aria-hidden="true">
            {t('industry.errands.at')}
          </span>
        )}
        <span className="inline-flex items-center">
          {depth && <DepthPriceMark depth={depth} />}
          <PriceCell
            id={id}
            name={name}
            cell={price}
            shown={inline ? null : state.unitPrice}
            editValue={editablePrice(material, state.unitPrice)}
            overridden={overridden}
            className={
              overridden ? 'text-accent' : state.fullyOwned ? 'text-text-dim' : 'text-text'
            }
            autoFocus={autoFocus}
            quietPencil
            onCommit={(overridePrice) => onSourcingChange(material.typeID, { overridePrice })}
          />
        </span>
        {inline && <span className="text-text-dim">{t('industry.errands.isk')}</span>}
        {(tag || overridden) && (
          <span className="inline-flex items-center gap-1">
            {onFindBlueprint ? (
              <button
                type="button"
                aria-label={t('industry.blueprintAcquisitionFindFor', { material: name })}
                className={textActionClassName('whitespace-nowrap')}
                onClick={onFindBlueprint}
              >
                {t('industry.blueprintAcquisitionFind')}
              </button>
            ) : (
              tag && <span className={cx('text-[0.6875rem]', tag.tone)}>{tag.text}</span>
            )}
            {overridden && (
              <PriceResetButton
                name={name}
                onReset={() => onSourcingChange(material.typeID, { overridePrice: undefined })}
              />
            )}
          </span>
        )}
      </span>
    );
  }

  function renderTotal(material: MaterialTableRow) {
    if (material.subBuilds.length > 0) {
      const recipe = buildRecipe(material);
      if (recipe?.split) return <span>{jobsOfRuns(t, recipe.jobRuns)}</span>;
      const runs = recipe?.runs ?? 0;
      return (
        <span>{t('industry.layout.runs', { count: runs, formatted: formatCount(runs) })}</span>
      );
    }
    const sellValue =
      material.remainingQuantity === 0 ? sellValueFor?.(material.typeID) : undefined;
    if (sellValue !== undefined) {
      return (
        <span className="whitespace-nowrap text-text-dim">
          {t('industry.errands.rowSellsFor', { amount: formatIskCompact(sellValue) })}
        </span>
      );
    }
    const state = materialRowState(material, sourcing, pricesReady);
    return (
      <span>
        {state.lineCost === null ? (
          t('common.unknown')
        ) : (
          <IskAmount value={state.lineCost} decimals={0} />
        )}
      </span>
    );
  }

  function tableColumns(errand: MaterialErrand) {
    return buildMaterialsColumns({
      t,
      nameFor,
      volumeFor,
      sourcing,
      pricesReady,
      actionsHeader: errand === 'building' || errand === 'blueprint',
      renderName: (material) => renderName(material, true),
      renderHave: renderHaveCell,
      renderPrice,
      renderTotal,
      renderSuggestion: (material) =>
        renderSuggestion(material, { quietBuild: !itemMenuFor, withRecipe: true }),
    }).filter((column) => !volumeHidden || column.id !== 'volume');
  }

  function holdSection(errand: MaterialErrand) {
    dispatch({ type: 'focusEntered', errand, typeIDs: groups[errand].map((row) => row.typeID) });
  }

  function releaseSection(event: FocusEvent<HTMLElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    dispatch({ type: 'focusLeft' });
  }

  function renderHeading(errand: MaterialErrand, rows: readonly MaterialTableRow[]) {
    const Glyph = ERRAND_GLYPH[errand];
    const headingId = `${idPrefix}-${errand}`;
    const subtotal =
      errand === 'toBuy' || errand === 'blueprint'
        ? errandSubtotal(rows, sourcing, pricesReady)
        : null;
    const saved =
      errand === 'building' ? rows.reduce((sum, row) => sum + (buildSavingsOf(row) ?? 0), 0) : 0;
    const cheaperBuilt =
      errand === 'toBuy' && onBuildAll
        ? rows.filter(
            (row) => !isBuilt(row) && buildSavingsOf(row) !== null && buildChoice(row).toggleable
          )
        : [];
    const cheaperSaves = cheaperBuilt.reduce((sum, row) => sum + (buildSavingsOf(row) ?? 0), 0);
    const title = (
      <span className="inline-flex items-center gap-1.5">
        {Glyph && <Glyph size={Icon.ICON_SIZE.sm} aria-hidden="true" />}
        {t('industry.errands.heading', { section: sectionLabel(errand), count: rows.length })}
      </span>
    );
    return (
      <div
        className={cx(
          'flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-2 py-1.5',
          !asRows && 'bg-panel-2'
        )}
      >
        <h3
          id={headingId}
          className={cx(
            'text-[0.6875rem] font-semibold tracking-widest uppercase',
            ERRAND_TONE[errand]
          )}
        >
          {errand === 'have' ? (
            <button
              type="button"
              aria-expanded={haveOpen}
              onClick={() => setHaveOpen((open) => !open)}
              className={cx(
                'inline-flex min-h-9 items-center gap-1 rounded-xs uppercase hover:text-text md:min-h-0',
                interactiveClassName,
                focusRingClassName
              )}
            >
              <Caret expanded={haveOpen} />
              {title}
            </button>
          ) : (
            title
          )}
        </h3>
        {asRows && <span aria-hidden="true" className="order-last basis-full" />}
        {errand === 'toBuy' && renderUseAll()}
        {cheaperBuilt.length >= 2 && onBuildAll && (
          <button
            type="button"
            className={textActionClassName('max-lg:order-last')}
            onClick={() => {
              dispatch({ type: 'toastExpired' });
              onBuildAll(cheaperBuilt.map((row) => row.typeID));
            }}
          >
            {t('industry.errands.buildCheaper', {
              count: cheaperBuilt.length,
              amount: formatIskCompact(cheaperSaves),
            })}
          </button>
        )}
        {errand === 'have' && ownedSellNet != null && ownedSellNet > 0 && (
          <span className="ml-auto text-[0.6875rem] text-text-dim tabular-nums">
            {t('industry.errands.haveSellsFor', { amount: formatIskCompact(ownedSellNet) })}
          </span>
        )}
        {saved > 0 && (
          <span className="ml-auto text-[0.6875rem] font-semibold text-success tabular-nums">
            {t('industry.errands.saves', { amount: formatIskCompact(saved) })}
          </span>
        )}
        {errand === 'have' && !haveOpen ? (
          <span className="min-w-0 truncate text-[0.6875rem] text-text-dim">
            {rows.map((row) => nameFor(row.typeID)).join(', ')}
          </span>
        ) : (
          subtotal && (
            <span className="ml-auto flex items-baseline gap-2 text-xs font-semibold tabular-nums">
              {subtotal.unpricedCount > 0 && (
                <span className="text-[0.6875rem] font-normal text-warning">
                  {t('industry.errands.unpricedCount', { count: subtotal.unpricedCount })}
                </span>
              )}
              <IskAmount value={subtotal.total} decimals={0} />
            </span>
          )
        )}
      </div>
    );
  }

  function sortForPhone(rows: readonly MaterialTableRow[]): readonly MaterialTableRow[] {
    if (phoneSort === 'plan') return rows;
    const keyed = rows.map((row) => ({
      row,
      key:
        phoneSort === 'name'
          ? nameFor(row.typeID)
          : phoneSort === 'toBuy'
            ? isBuilt(row)
              ? null
              : row.remainingQuantity
            : isBuilt(row)
              ? null
              : materialRowState(row, sourcing, pricesReady).lineCost,
    }));
    keyed.sort((a, b) => {
      if (a.key === null || b.key === null) return a.key === b.key ? 0 : a.key === null ? 1 : -1;
      if (typeof a.key === 'string' && typeof b.key === 'string') return a.key.localeCompare(b.key);
      return (b.key as number) - (a.key as number);
    });
    return keyed.map((entry) => entry.row);
  }

  const visible = MATERIAL_ERRANDS.filter((errand) => groups[errand].length > 0);

  const layoutKit: MaterialsLayoutKit | null =
    layoutData && layout !== 'sections'
      ? {
          ...layoutData,
          nameFor,
          rowFor: (typeID) => layoutData.graph.rows.get(typeID),
          advice: (typeID) => makeOrBuy?.get(typeID),
          skillGate: gateFor,
          canToggle,
          swap: (typeID, built, onSwap) => {
            const row = layoutData.graph.rows.get(typeID);
            return row ? renderSwap(row, built, { onSwap, compact: true }) : null;
          },
          haveCell: renderHaveCell,
          priceCell: (row, instance) => renderPrice(row, false, false, instance),
          suggestion: (row, built, onSwap) =>
            renderSuggestion(row, { built, quietBuild: true, onSwap }),
          useAll: renderUseAll(),
        }
      : null;

  if (layoutKit) {
    return (
      <div ref={containerRef} className="@container flex flex-col gap-3">
        {layout === 'tree' ? (
          <MaterialsTree kit={layoutKit} />
        ) : (
          <MaterialsRunOrder kit={layoutKit} />
        )}
        {dialog}
        <JobsElsewhere count={detection?.jobs?.elsewhere ?? 0} />
        {toast && (
          <Toast
            message={toastText(toast.message)}
            instance={toast}
            undo={toast.undo ? { label: t('industry.errands.undo'), onUndo: undo } : undefined}
            onClose={() => dispatch({ type: 'toastExpired' })}
          />
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="@container flex flex-col gap-3">
      {visible.map((errand) => {
        const rows = groups[errand];
        const open = errand !== 'have' || haveOpen;
        return (
          <section
            key={errand}
            aria-labelledby={`${idPrefix}-${errand}`}
            onFocus={() => holdSection(errand)}
            onBlur={releaseSection}
          >
            {renderHeading(errand, rows)}
            {open &&
              (asRows ? (
                <>
                  <ul>
                    {sortForPhone(rows).map((material) => (
                      <MaterialsPhoneRow
                        key={material.typeID}
                        material={material}
                        sourcing={sourcing}
                        pricesReady={pricesReady}
                        nameFor={nameFor}
                        depth={shownDepth(material, sourcing, depthFor)}
                        savings={isBuilt(material) ? buildSavingsOf(material) : null}
                        editingHave={have.editing === material.typeID}
                        editingPrice={price.editing === material.typeID}
                        onEditHave={(seed) => have.edit(material.typeID, seed)}
                        onStopEditingHave={() => have.edit(null)}
                        onEditPrice={(seed) => price.edit(material.typeID, seed)}
                        refocusHave={have.refocusing(material.typeID)}
                        refocusPrice={price.refocusing(material.typeID)}
                        onRefocused={() => {
                          have.clearRefocus();
                          price.clearRefocus();
                        }}
                        onStopEditingPrice={() => price.edit(null)}
                        name={renderName(material, false, true)}
                        total={renderTotal(material)}
                        where={renderWhere(material)}
                        stockNotes={renderStockNotes(material)}
                        suggestion={renderSuggestion(material, {
                          quietBuild: !itemActionsFor,
                          withRecipe: true,
                        })}
                        menu={
                          itemActionsFor &&
                          ((editHave, onCloseAutoFocus) =>
                            itemActionsFor(
                              material.typeID,
                              false,
                              <>
                                {editHave}
                                {rowItems(material)}
                              </>,
                              onCloseAutoFocus
                            ))
                        }
                        haveField={
                          have.editing === material.typeID
                            ? renderHave(
                                material,
                                true,
                                true,
                                have.seed,
                                have.settle(material.typeID)
                              )
                            : null
                        }
                        priceField={(autoFocus) => renderPrice(material, true, autoFocus)}
                        unpricedField={isBuilt(material) ? renderPrice(material) : null}
                      />
                    ))}
                  </ul>
                </>
              ) : (
                <TableScroll>
                  <DataTable
                    {...exportProps}
                    rowContextMenu={rowContextMenu}
                    rowMoreActions={itemMenuFor !== undefined}
                    columns={tableColumns(errand)}
                    rows={rows}
                    className="table-fixed"
                    rowKey={(material) => material.typeID}
                    label={t('industry.errands.tableLabel', { section: sectionLabel(errand) })}
                    density="compact"
                  />
                </TableScroll>
              ))}
          </section>
        );
      })}
      {dialog}
      <JobsElsewhere count={detection?.jobs?.elsewhere ?? 0} />
      {toast && (
        <Toast
          message={toastText(toast.message)}
          instance={toast}
          undo={toast.undo ? { label: t('industry.errands.undo'), onUndo: undo } : undefined}
          onClose={() => dispatch({ type: 'toastExpired' })}
        />
      )}
    </div>
  );
}
