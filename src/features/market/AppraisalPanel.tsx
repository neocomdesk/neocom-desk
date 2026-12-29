import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useFocusAfterCommit } from '@/lib/useFocusAfterCommit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DataTable,
  EmptyState,
  Panel,
  Spinner,
  StatChip,
  TextInput,
  Toast,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { Caret } from '@/components/ui/Disclosure';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { MUTAMARKET_SITE_URL } from '@/market/mutamarket';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { appraisalNet } from '@/engine/market/appraisal';
import { countPasteLines } from '@/engine/market/appraisalPaste';
import { entriesInDraft } from '@/lib/entriesInDraft';
import type { ResolvedStandings } from '@/engine/market/standings';

import { type TradeHub } from '@/market/hubs';
import { ASSETS_ENDPOINTS, useAppraisalOwnedPref } from './appraisalOwnedPref';
import { useRecentAppraisals } from './appraisalRecent';

import { useHaulingCargo } from './haulingCargo';
import { formatIsk } from '@/lib/isk';
import { ownedScopeLabel } from './ownedScope';
import { useOwnedStock } from './useOwnedStock';
import { isValidPricePercent } from './pricePercent';
import { PastedLinesNote } from './PastedLinesNote';
import { AppraisalPasteCard } from './AppraisalPasteCard';
import type { AppraisalBasisControlsProps } from './AppraisalBasisControls';
import { AppraisalFittingsCard } from './AppraisalFittingsCard';
import { GrantNote } from '@/app/GrantNote';
import { AppraisalBuyNotice } from './AppraisalBuyNotice';
import { useFittingsBuyList } from './useFittingsBuyList';
import { AppraisalLoadMenu, type AppraisalSource } from './AppraisalLoadMenu';
import { QuantityColumnModal } from './QuantityColumnModal';
import { quantityColumnChoices } from '@/engine/market/appraisalPaste';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { AppraisalResultActions } from './AppraisalResultActions';
import { AppraisalSummary } from './AppraisalSummary';
import { LivePriceBar, LivePriceStatus } from './LivePriceStatus';
import { useAppraisalColumns } from './useAppraisalColumns';
import { useAppraisalCopyLists, type SellPlanSettings } from './useAppraisalCopyLists';
import { AppraisalSellPlan } from './AppraisalSellPlan';
import { useAppraisalOrderSlots } from './useAppraisalOrderSlots';
import { itemSales } from './haulingDemand';
import { useMinListGain } from './sellPlanSettings';
import { useAppraisalJanice } from './useAppraisalJanice';
import { useAppraisalShare } from './useAppraisalShare';
import { RefineBreakdownModal } from './RefineBreakdownModal';
import { TurnInBreakdown } from '@/features/campaigns/TurnInBreakdown';
import { useAppraisalTurnIns } from './useAppraisalTurnIns';
import { useAppraisalBlueprints } from './useAppraisalBlueprints';
import { efficiencyText } from './refineFormat';
import { useRefineMineralNames } from './useRefineMineralNames';
import { useAltChord } from '@/lib/useChord';
import { useRefiningSetup } from '@/features/refining/useRefiningSetup';
import { useRefineBasis } from './refineBasis';
import { DEFAULT_REFINING_SETUP } from '@/engine/industry/refiningSetup';
import { basisAvailable, refineEfficiencyRange } from '@/engine/market/refineBreakdown';
import type { AppraisalItem, RefineBasis } from '@/engine/market/appraisal';
import type { AppraisalController } from './useAppraisal';
import { isApplePlatform, pasteDisplayKey } from '@/lib/shortcuts';
import { SoldPerDayFailedNote } from './SoldPerDayFailedNote';
import { TableScroll } from '@/components/ui/TableScroll';

interface AppraisalPanelProps {
  controller: AppraisalController;
  pricePercent: number;
  onPricePercentChange: (value: number) => void;
  hub: TradeHub;
  onHubChange: (id: TradeHub['id']) => void;
  onHubPicked: () => void;
  standing: ResolvedStandings;
  characterId: number | null;
  ownedControlsRequested?: boolean;
  defaultCompareExpanded?: boolean;
  source?: AppraisalSource;
  onSourceChange?: (next: AppraisalSource) => void;
  onAppraisePaste: (text: string) => void;
}

const NO_ITEMS: readonly AppraisalItem[] = [];

function FoldedSummary({
  main,
  detail,
  action,
}: {
  main: string;
  detail: string;
  action?: string;
}) {
  return (
    <>
      <span className="font-medium">{main}</span>
      <span className="text-text-dim">{detail}</span>
      {action !== undefined && <span className="ml-auto text-accent">{action}</span>}
    </>
  );
}

export function AppraisalPanel({
  controller,
  pricePercent,
  onPricePercentChange,
  hub,
  onHubChange,
  onHubPicked,
  standing,
  characterId,
  ownedControlsRequested = false,
  defaultCompareExpanded = false,
  source = 'paste',
  onSourceChange,
  onAppraisePaste,
}: AppraisalPanelProps) {
  const { t } = useTranslation();
  const { text, result, compare, loading, failed } = controller;
  const [compareExpanded, setCompareExpanded] = useState(defaultCompareExpanded);
  const { setCompareOpen } = controller;
  useEffect(() => setCompareOpen(compareExpanded), [compareExpanded, setCompareOpen]);
  const isDesktop = useIsDesktop();
  const [editingList, setEditingList] = useState(false);
  const [foldOnResult, setFoldOnResult] = useState(false);
  const [foldedFor, setFoldedFor] = useState({ source, result });
  const [focusResultTick, setFocusResultTick] = useState(0);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const focusAfterCommit = useFocusAfterCommit();
  if (result !== foldedFor.result || source !== foldedFor.source) {
    setFoldedFor({ source, result });
    if (foldOnResult && source === foldedFor.source) {
      setFoldOnResult(false);
      setEditingList(false);
      if (!isDesktop) setFocusResultTick((n) => n + 1);
    }
  }
  useEffect(() => {
    if (focusResultTick > 0) focusAfterCommit(resultHeadingRef);
  }, [focusResultTick, focusAfterCommit]);
  function appraiseFromForm(run: () => void) {
    setFoldOnResult(true);
    run();
  }
  const fromFittings = source === 'fittings';
  const focusListOnOpen = useRef(false);
  useEffect(() => {
    if (!editingList || !focusListOnOpen.current) return;
    focusListOnOpen.current = false;
    document
      .querySelector<HTMLElement>(fromFittings ? '[data-fit-count]' : '#market-appraisal-text')
      ?.focus();
  }, [editingList, fromFittings]);
  function changeSource(next: AppraisalSource) {
    setFoldOnResult(false);
    setEditingList(true);
    onSourceChange?.(next);
  }
  const hubName = hub.systemName;

  const [openedAt] = useState(Date.now);
  const recent = useRecentAppraisals((state) => state.value);
  const setRecent = useRecentAppraisals((state) => state.setValue);
  const ownedPref = useAppraisalOwnedPref((state) => state.value);
  const setOwnedPref = useAppraisalOwnedPref((state) => state.setValue);
  const cargo = useHaulingCargo((state) => state.value);
  const setCargo = useHaulingCargo((state) => state.setValue);
  useHydratedStore(useRecentAppraisals, useAppraisalOwnedPref, useHaulingCargo);

  const [refineModal, setRefineModal] = useState<{ typeId: number | null } | null>(null);
  const refiningSetup = useRefiningSetup();
  const storedBasis = useRefineBasis((state) => state.value);
  const setStoredBasis = useRefineBasis((state) => state.setValue);
  const basisReady = useHydratedStore(useRefineBasis);
  const refineBasis: RefineBasis =
    result !== null && basisAvailable(result.appraisal, storedBasis) ? storedBasis : 'buy';
  const mineralNames = useRefineMineralNames(result?.appraisal.items ?? NO_ITEMS);
  const turnIns = useAppraisalTurnIns({
    rows: result?.appraisal.rows,
    hub,
    characterId,
    refineBasis,
  });
  const [turnInOpen, setTurnInOpen] = useState(false);

  const lacksAssets = useCharacterLacksEndpoints(characterId, ASSETS_ENDPOINTS);
  const minusOwned = ownedPref.enabled === true && !lacksAssets && characterId !== null;
  const {
    owned,
    failed: ownedFailed,
    selection: ownedPick,
    systems: ownedSystems,
    unavailable: ownedUnavailable,
    retry: retryOwned,
  } = useOwnedStock(minusOwned, ownedPref, hub.stationId);

  const {
    columns,
    rows,
    tableRows,
    tableExport,
    visibleColumns,
    demandFailed,
    retryDemand,
    availableColumns,
    optionalColumnsById,
    toggleColumn,
    rowContextMenu,
    hasRefine,
    hasLpOption,
    demand,
  } = useAppraisalColumns({
    controller,
    hub,
    owned,
    standing,
    onOpenRefine: (typeId) => setRefineModal({ typeId }),
    refineBasis,
    refineReady: basisReady,
    turnIns,
  });
  const { share, handleShare, handleCopyShareUrl, shareItemCount } = useAppraisalShare({
    result,
    hub,
    pricePercent,
    characterId,
  });
  const minGain = useMinListGain((state) => state.value);
  const setMinGain = useMinListGain((state) => state.setValue);
  useHydratedStore(useMinListGain);
  const orderSlots = useAppraisalOrderSlots(characterId, result?.pasteText ?? '');
  const [typedSlots, setTypedSlots] = useState<{ characterId: number | null; value: number }>();
  const slotsOverride = typedSlots?.characterId === characterId ? typedSlots.value : null;
  const [clearOut, setClearOut] = useState(false);
  const [sellPlanOpen, setSellPlanOpen] = useState(false);
  const freeSlots = slotsOverride ?? orderSlots?.free ?? null;
  const salesOf = useCallback((typeId: number) => itemSales(demand, typeId), [demand]);
  const { lookup: blueprints, site: buildSite } = useAppraisalBlueprints(
    result?.appraisal.items ?? NO_ITEMS,
    hub,
    demand,
    characterId
  );
  const sellPlanSettings: SellPlanSettings = useMemo(
    () => ({ freeSlots, minGain, clearOut, sales: salesOf, blueprints }),
    [freeSlots, minGain, clearOut, salesOf, blueprints]
  );
  const { copied, pending, copyLists, handleCopy } = useAppraisalCopyLists({
    result,
    owned,
    settleLive: controller.settleLive,
    mineralNames,
    standing,
    pricePercent,
    turnIn: turnIns.lookup,
    settings: sellPlanSettings,
  });
  const {
    list: fitList,
    state: buyState,
    stale: fitsStale,
    estimate,
    multibuyHeld,
  } = useFittingsBuyList({
    active: fromFittings,
    characterId,
    submitted: controller.submitted,
    loading,
    appraised: result !== null,
    rows: tableRows,
    minusOwned,
    assetsMissing: ownedPref.enabled === true && lacksAssets && characterId !== null,
    ownedRead: owned !== null,
    ownedFailed,
  });
  const { janice, handleOpenInJanice, dismissJanice } = useAppraisalJanice({
    text,
    hub,
    pricePercent,
  });
  const canOpenInJanice = text.trim() !== '' && janice.status !== 'fetching' && !fitsStale;
  useAltChord('KeyJ', () => void handleOpenInJanice(), canOpenInJanice);

  const [percentText, setPercentText] = useState(String(pricePercent));
  const [lastPercent, setLastPercent] = useState(pricePercent);
  if (pricePercent !== lastPercent) {
    setLastPercent(pricePercent);
    if (Number(percentText) !== pricePercent) setPercentText(String(pricePercent));
  }

  function handlePercentChange(next: string) {
    setPercentText(next);
    const parsed = Number(next);
    if (next.trim() !== '' && isValidPricePercent(parsed)) onPricePercentChange(parsed);
  }

  const refineRange = useMemo(
    () => (result ? refineEfficiencyRange(result.appraisal.items) : null),
    [result]
  );
  const refineEfficiency = refineRange ? efficiencyText(refineRange.min, refineRange.max) : null;
  const refineSetup = result?.refining ?? DEFAULT_REFINING_SETUP;

  const totals = result?.appraisal.totals;
  const unmatched = entriesInDraft(text, result?.pasteText, result?.unmatched ?? []);
  const abyssalLines = result?.abyssal ?? [];
  const unpriced = entriesInDraft(text, result?.pasteText, result?.unpriced ?? []);
  const accountingLevel = result?.accountingLevel ?? null;
  const brokerRelationsLevel = result?.brokerRelationsLevel ?? null;
  const net = useMemo(() => {
    if (result === null || accountingLevel === null || brokerRelationsLevel === null) return null;
    return appraisalNet(
      result.appraisal.items,
      { accountingLevel, brokerRelationsLevel, standing },
      pricePercent
    );
  }, [result, accountingLevel, brokerRelationsLevel, standing, pricePercent]);
  const pasteFolded = !isDesktop && rows.length > 0 && !editingList;
  const basis: AppraisalBasisControlsProps = {
    shownHubId: hub.id,
    onHubPicked,
    characterId,
    percentText,
    onPercentChange: handlePercentChange,
    minusOwned,
    ownedControlsRequested: fromFittings || ownedControlsRequested,
    ownedFailed: minusOwned && ownedFailed,
    lacksAssets,
    ownedPref,
    setOwnedPref,
    ownedSelection: ownedPick,
    ownedSystems,
    ownedReady: owned !== null,
  };
  const loadMenu = (
    <AppraisalLoadMenu
      source={source}
      recent={recent}
      fittings={fitList.library}
      openedAt={openedAt}
      onPickRecent={(text) => {
        changeSource('paste');
        appraiseFromForm(() => onAppraisePaste(text));
      }}
      onClearRecent={() => void setRecent([])}
      onPickFitting={(row) => {
        if (fromFittings || !fitList.rows.some((pick) => pick.id === row.id)) fitList.add(row);
        changeSource('fittings');
      }}
    />
  );
  const abyssalNote = abyssalLines.length > 0 && (
    <PastedLinesNote
      heading={t('market.appraisal.abyssal', { count: abyssalLines.length })}
      entries={abyssalLines}
    >
      <p className="pt-1 text-[0.6875rem] text-text-dim">
        {t('market.appraisal.abyssalHint')}{' '}
        <ExternalLink href={MUTAMARKET_SITE_URL}>{t('market.appraisal.abyssalLink')}</ExternalLink>
      </p>
    </PastedLinesNote>
  );
  const unpricedNote = unpriced.length > 0 && (
    <PastedLinesNote
      heading={t('market.appraisal.noPrice', {
        count: unpriced.flatMap((entry) => entry.lines).length,
      })}
      entries={unpriced}
    >
      <p className="pt-1 text-[0.6875rem] text-text-dim">{t('market.appraisal.noPriceHint')}</p>
    </PastedLinesNote>
  );
  const onlyUnpriced = unpriced.length > 0 && unmatched.length === 0;
  const textLines =
    result?.pasteText === controller.submitted ? (result.textQuantityLines ?? []) : [];
  const quantityChoices = quantityColumnChoices(textLines);
  const [quantityOfferedFor, setQuantityOfferedFor] = useState<string | null>(null);
  const [quantityOpen, setQuantityOpen] = useState(false);
  if (
    quantityChoices.length > 0 &&
    controller.quantityColumn === null &&
    quantityOfferedFor !== controller.submitted
  ) {
    setQuantityOfferedFor(controller.submitted);
    setQuantityOpen(true);
  }
  const unmatchedLines = new Set(unmatched.flatMap((entry) => entry.lines));
  const unmatchedLinesNote = unmatched.length > 0 && (
    <PastedLinesNote
      heading={
        <>
          <Icon.Warn aria-hidden="true" size={Icon.ICON_SIZE.sm} />
          {t('market.appraisal.unmatched', { count: unmatchedLines.size })}
        </>
      }
      headingClassName="flex items-center gap-1.5 text-warning"
      entries={unmatched}
    >
      {textLines.length > 0 && (
        <p className="pt-1 text-[0.6875rem] text-text-dim">
          {t('market.appraisal.quantityTextHint')}
          {quantityChoices.length > 0 && (
            <>
              {' '}
              <button
                type="button"
                className={inlineLinkClassName}
                onClick={() => setQuantityOpen(true)}
              >
                {t('market.appraisal.quantityColumn.link')}
              </button>
            </>
          )}
        </p>
      )}
    </PastedLinesNote>
  );
  const unmatchedNote = (unmatchedLinesNote || unpricedNote || abyssalNote) && (
    <div className="flex flex-col gap-2">
      {unmatchedLinesNote}
      {unpricedNote}
      {abyssalNote}
    </div>
  );

  const minusOwnedLabel =
    !minusOwned || ownedFailed
      ? null
      : fromFittings
        ? t('market.appraisal.fittings.grossTotals')
        : ownedPick === 'all'
          ? t('market.appraisal.minusOwnedChipEverywhere')
          : t('market.appraisal.minusOwnedChip', {
              station: ownedScopeLabel(ownedPick, ownedSystems, t),
            });

  const resultReady = !failed && result !== null && rows.length > 0;
  const summaryReady =
    !(loading && result === null) &&
    !failed &&
    result !== null &&
    totals !== undefined &&
    rows.length > 0;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start xl:grid-cols-[18rem_minmax(0,1fr)]">
      {pasteFolded ? (
        <div className="flex flex-col gap-2 rounded-xs border border-line bg-panel/85">
          <div className="flex items-center gap-2 pr-3">
            <button
              type="button"
              aria-expanded={false}
              onClick={() => {
                focusListOnOpen.current = true;
                setEditingList(true);
              }}
              className={`flex min-h-9 min-w-0 flex-1 flex-wrap items-center gap-x-1.5 px-3 py-1.5 text-left text-xs ${rowInteractiveClassName} ${focusRingInsetClassName}`}
            >
              <Caret expanded={false} />
              {fromFittings ? (
                <FoldedSummary
                  main={t('market.appraisal.fittings.fits', { count: fitList.fits })}
                  detail={t('market.appraisal.fittings.hulls', { count: fitList.hulls })}
                  action={t('market.appraisal.fittings.edit')}
                />
              ) : (
                <FoldedSummary
                  main={t('market.appraisal.pasteFolded', { count: countPasteLines(text) })}
                  detail={t('market.appraisal.pasteFoldedMeta', {
                    hub: hubName,
                    percent: pricePercent,
                  })}
                />
              )}
            </button>
            {loadMenu}
          </div>
          {unmatchedNote && <div className="px-3 pb-3">{unmatchedNote}</div>}
        </div>
      ) : fromFittings ? (
        <AppraisalFittingsCard
          actions={loadMenu}
          basis={basis}
          list={fitList}
          loading={loading}
          current={result !== null && buyState === 'ready'}
          onAppraise={() => appraiseFromForm(() => controller.appraiseText(fitList.text))}
          onClear={() => {
            fitList.clear();
            controller.clear();
            changeSource('paste');
          }}
          unmatchedNote={unmatchedNote}
        />
      ) : (
        <AppraisalPasteCard
          actions={loadMenu}
          basis={basis}
          controller={controller}
          appraiseFromForm={appraiseFromForm}
          unmatchedNote={unmatchedNote}
          errorLines={result?.pasteText === undefined ? undefined : unmatchedLines}
        />
      )}

      <div className="flex flex-col gap-4">
        {fromFittings && summaryReady && result !== null && (
          <AppraisalBuyNotice
            state={buyState}
            estimate={estimate}
            unresolved={unmatched.length + unpriced.length + abyssalLines.length}
            unavailable={minusOwned ? ownedUnavailable : []}
            onRetry={retryOwned}
            onFullList={() => void setOwnedPref({ ...ownedPref, enabled: false })}
            grantNote={
              characterId !== null && (
                <GrantNote
                  characterId={characterId}
                  endpoints={ASSETS_ENDPOINTS}
                  title={t('market.appraisal.minusOwnedGrantTitle')}
                />
              )
            }
          />
        )}
        {summaryReady && result !== null && totals !== undefined && (
          <AppraisalSummary
            result={result}
            compare={compare}
            compareExpanded={compareExpanded}
            loading={loading}
            net={net}
            itemCount={rows.length}
            showRefine={hasRefine && visibleColumns.includes('refineTotal')}
            hasLpOption={hasLpOption}
            minusOwnedLabel={minusOwnedLabel}
            toBuy={
              fromFittings && buyState === 'ready'
                ? estimate.types === 0
                  ? t('market.appraisal.fittings.nothing')
                  : estimate.unpriced === estimate.types
                    ? t('market.appraisal.fittings.noPrice')
                    : `${formatIsk(estimate.total)} ISK`
                : undefined
            }
            cargo={cargo}
            onCargoChange={(next) => void setCargo(next)}
            characterId={characterId}
            hubId={hub.id}
            onHubChange={onHubChange}
            compareLive={controller.compareLive}
            refineEfficiency={refineEfficiency}
            refineBasis={refineBasis}
            onOpenRefine={() => setRefineModal({ typeId: null })}
            turnIn={
              turnIns.pile.length > 0
                ? {
                    total: turnIns.total,
                    count: turnIns.pile.length,
                    onOpen: () => setTurnInOpen(true),
                  }
                : null
            }
          />
        )}

        <div className="relative">
          {resultReady && controller.live.checking && (
            <LivePriceBar live={controller.live} className="absolute inset-x-0 top-0 z-10" />
          )}
          <Panel
            title={t('market.appraisal.resultTitle')}
            headingRef={resultHeadingRef}
            padded={result === null}
            wrapMeta
            meta={
              result !== null ? (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="max-md:hidden">
                    <StatChip
                      label={hubName}
                      value={t('market.appraisal.atPercent', { pricePercent })}
                    />
                  </span>
                  <LivePriceStatus live={controller.live} />
                </span>
              ) : undefined
            }
            actions={
              result === null || failed || rows.length === 0 ? undefined : (
                <AppraisalResultActions
                  compare={compare}
                  compareExpanded={compareExpanded}
                  onToggleCompare={() => setCompareExpanded((open) => !open)}
                  onOpenSellPlan={() => setSellPlanOpen(true)}
                  columns={{
                    availableColumns,
                    visibleColumns,
                    optionalColumnsById,
                    toggleColumn,
                    tableExport,
                  }}
                  share={{ share, handleShare, shareItemCount }}
                  copy={{
                    copied,
                    pending,
                    copyLists,
                    handleCopy,
                  }}
                  janice={{
                    handleOpenInJanice,
                    canOpen: canOpenInJanice,
                    heldReason: fitsStale ? t('market.appraisal.fittings.copyHeld') : undefined,
                  }}
                  characterId={characterId}
                  multibuyHeld={multibuyHeld}
                  rowCount={rows.length}
                  tableRows={tableRows}
                />
              )
            }
          >
            {loading && result === null ? (
              <Spinner block="panel" label={t('common.loading')} />
            ) : failed ? (
              <EmptyState
                title={t('market.loadFailedTitle')}
                hint={t('market.loadFailedHint')}
                className="py-8"
              />
            ) : result === null || totals === undefined ? (
              <EmptyState
                title={t('market.appraisal.emptyTitle')}
                hint={
                  fromFittings ? (
                    t('market.appraisal.fittings.emptyHint')
                  ) : (
                    <>
                      {t('market.appraisal.emptyHint')}
                      <span className="block touch:hidden">
                        {t('market.appraisal.emptyHintAnywhere', {
                          key: pasteDisplayKey(isApplePlatform()),
                        })}
                      </span>
                    </>
                  )
                }
                className="py-8"
              />
            ) : rows.length === 0 ? (
              <EmptyState
                title={t(
                  onlyUnpriced
                    ? 'market.appraisal.noPricesTitle'
                    : 'market.appraisal.noMatchesTitle'
                )}
                hint={t(
                  onlyUnpriced ? 'market.appraisal.noPriceHint' : 'market.appraisal.noMatchesHint'
                )}
                className="py-8"
              />
            ) : (
              <>
                {share.status === 'manual' && (
                  <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
                    <label htmlFor="market-appraisal-share-url" className={eyebrowClassName}>
                      {t('market.appraisal.shareReady')}
                    </label>
                    <TextInput
                      id="market-appraisal-share-url"
                      size="sm"
                      readOnly
                      value={share.url}
                      onFocus={(event) => event.currentTarget.select()}
                      className="min-w-0 flex-1 font-mono"
                    />
                    <Button size="sm" onClick={() => void handleCopyShareUrl(share.url)}>
                      {t('market.appraisal.shareCopy')}
                    </Button>
                  </div>
                )}
                {demandFailed && visibleColumns.includes('soldPerDay') && (
                  <SoldPerDayFailedNote onRetry={retryDemand} />
                )}
                <TableScroll className="relative min-w-0">
                  <DataTable
                    {...tableExport.tableProps}
                    columns={columns}
                    hideEmptyColumns
                    rows={tableRows}
                    rowKey={(row) => row.typeId}
                    label={t('market.appraisal.resultTitle')}
                    className="pb-1"
                    rowContextMenu={rowContextMenu}
                    rowMoreActions
                    responsive="table"
                  />
                </TableScroll>
              </>
            )}
          </Panel>
        </div>
      </div>
      <QuantityColumnModal
        open={quantityOpen && quantityChoices.length > 0}
        onClose={() => setQuantityOpen(false)}
        onChoose={(column) => {
          setQuantityOpen(false);
          controller.chooseQuantityColumn(column);
        }}
        lines={textLines}
        choices={quantityChoices}
      />
      {refineModal !== null && result !== null && (
        <RefineBreakdownModal
          open
          onClose={() => setRefineModal(null)}
          appraisal={result.appraisal}
          pricePercent={pricePercent}
          hubName={hubName}
          setup={{ yieldRate: refineSetup.stationRate, taxRate: refineSetup.taxRate }}
          mineralNames={mineralNames}
          initialTypeId={refineModal.typeId}
          basis={refineBasis}
          onBasisChange={(next) => void setStoredBasis(next)}
          editSetup={{
            onYield: (fraction) => void refiningSetup.setYieldRate(fraction),
            onTax: (fraction) => void refiningSetup.setTaxRate(fraction),
          }}
        />
      )}
      {result !== null && (
        <AppraisalSellPlan
          key={result.pasteText ?? ''}
          open={sellPlanOpen}
          onClose={() => setSellPlanOpen(false)}
          copyLists={copyLists}
          onCopy={handleCopy}
          settings={{
            hub,
            onHubPicked,
            minGain,
            onMinGainChange: (next) => void setMinGain(next),
            freeSlots,
            slotsOverride,
            orderSlots,
            onFreeSlotsChange: (value) =>
              setTypedSlots(value === null ? undefined : { characterId, value }),
          }}
          clearOut={clearOut}
          onClearOutChange={setClearOut}
          sales={salesOf}
          mineralNames={mineralNames}
          repricing={controller.loading}
          buildSite={buildSite}
        />
      )}
      {turnInOpen && turnIns.pile.length > 0 && (
        <TurnInBreakdown
          open
          onClose={() => setTurnInOpen(false)}
          items={turnIns.pile}
          surfaceLine={t('market.appraisal.turnIn.breakdownLine')}
        />
      )}
      {janice.status === 'fetching' && <Toast message={t('market.appraisal.janiceFetching')} />}
      {janice.status === 'failed' && (
        <Toast
          message={t(`market.appraisal.janiceFailed.${janice.reason}`)}
          tone="danger"
          instance={janice}
          onClose={dismissJanice}
        />
      )}
    </div>
  );
}
