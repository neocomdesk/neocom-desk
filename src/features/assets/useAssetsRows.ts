import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { nextDataTableSort } from '@/components/ui';
import type { DataTableSort } from '@/components/ui';
import { buildLevelSections, sortLevelNodes, type LevelSortColumn } from './assetLevelSort';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { tabPath } from '@/lib/pageTabs';
import type { MarketAppraiseState } from '@/lib/shortcuts';
import { MARKET_TABS } from '@/app/pageTabs';
import { loadCharacterSolarSystemId } from '@/features/character/location';
import { placeKey, usePlaceDetails, type PlaceRef } from '@/features/places';
import { useJumpBasis } from '@/features/route/jumpBasis';
import type { RoutePreferenceKind } from '@/engine/route/jumpRoute';
import { useFocusHeading } from '@/lib/useFocusHeading';
import type { CharacterAsset } from '@/esi/endpoints';
import {
  assetStackValue,
  collectItemIds,
  collectStationItemIds,
  totalEstimatedValue,
  type AssetTreeNode,
  type AssetTreeStation,
} from '@/engine/assetTree';
import { assetNodeSegment, parseAssetPath, resolveAssetPath } from '@/engine/assetPath';
import { pruneAssetTree } from '@/engine/assetTreeFilter';
import { assetPassesKindFilter } from '@/features/assets/assetCategoryFilter';
import { useStationSort } from '@/features/assets/stationSortPreference';
import {
  BY_NAME,
  nextAssetSort,
  resolveAssetSort,
  useAssetSort,
  type AssetSort,
  type AssetSortColumn,
} from '@/features/assets/assetSortPreference';
import { sortSearchHits } from '@/features/assets/searchHitSort';
import { vsMedianOf, vsMedianTypeIds } from '@/features/assets/assetVsMedian';
import { useHubFor } from '@/features/market/hub';
import { useVsMedianScan } from '@/features/market/useVsMedianByType';
import { PRICE_ZONE_ITEM_LIMIT } from '@/engine/market/priceZones';
import { isPriceSpike } from '@/engine/market/priceVsMedian';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';
import { useIsBelowDesktop } from '@/lib/useIsBelowDesktop';
import { useIsXlUp } from '@/lib/useIsXlUp';
import {
  namesForSelection,
  quantityLinesForSelection,
  selectAll,
  toggleSelection,
} from '@/features/assets/assetSelection';
import { hasItemRows } from '@/features/assets/assetBrowserFormat';
import { useAssetRowVirtualizer } from '@/features/assets/useAssetRowVirtualizer';
import {
  baseRowHeight,
  isUnresolvedParent,
  type BrowseRow,
  type SearchHit,
} from '@/features/assets/assetBrowseModel';
import { addQuickbarItem } from '@/features/market/quickbar';
import { writeToClipboard } from '@/lib/clipboard';
import {
  locationLabel,
  matchAssets,
  assetHolderChain,
  sortStations,
  placeKindForStation,
} from './assetsLogic';
import { ownerNamesByStation } from './mergeCharacterAssets';
import { type AssetsData } from './useAssetsData';

const noPlace = () => undefined;

export function useAssetsRows(assetsData: AssetsData) {
  const {
    activeCharacterId,
    debouncedSearch,
    allItemsView,
    readyView,
    flatModeActive,
    minValueThreshold,
    kindFilter,
    resolvedCrossCharacterFilter,
    crossCharacterCandidates,
    characterBadges,
    itemActions,
    pins,
    mergedAssets,
    activeCrossCharacterData,
    fullTree,
    nodeIndex,
    contentsValueOf,
    abyssal,
    priceByTypeId,
    itemValueByItemId,
    unitVolumeOf,
    placeNicknames,
    mergedTypeNames,
    mergedLocationNames,
    assetsByItemId,
    assetNames,
    pinStateFor,
    customsOfficeLinks,
    labelNames,
  } = assetsData;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const wildcard = useParams()['*'] ?? '';
  const { stationId: pathStationId, segments: pathSegments } = useMemo(
    () => parseAssetPath(wildcard),
    [wildcard]
  );

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number>>(new Set());
  function toggleSelectMode() {
    setSelectMode((prev) => {
      if (prev) setSelectedIds(new Set());
      return !prev;
    });
  }
  function toggleNodeSelection(ids: readonly number[]) {
    setSelectedIds((prev) => toggleSelection(prev, ids));
  }

  const stationSortField = useStationSort((state) => state.value);
  const setStationSortField = useStationSort((state) => state.setValue);
  useHydratedStore(useStationSort);

  const [routeOverride, setRouteOverride] = useState<RoutePreferenceKind | null>(null);
  const assetsRoute = useJumpBasis(
    !flatModeActive && stationSortField === 'jumpsAway' ? routeOverride : null
  );
  const routePreference = assetsRoute.rules.preference;

  const searchTable = !useIsBelowDesktop();
  const sortPick = useAssetSort((state) => state.value);
  const showVolume = useIsXlUp();
  const showCharacter = showVolume && Boolean(activeCrossCharacterData);
  const hiddenSorts: AssetSortColumn[] = [];
  if (searchTable && !showVolume) hiddenSorts.push('volume');
  if (searchTable ? !showCharacter : !activeCrossCharacterData) hiddenSorts.push('character');
  const wantedSort = resolveAssetSort(sortPick, debouncedSearch.trim().length > 0, hiddenSorts);
  const [levelSort, setLevelSort] = useState<DataTableSort | null>(null);
  function toggleLevelSort(columnId: LevelSortColumn) {
    setLevelSort((prev) => nextDataTableSort(prev, columnId, columnId === 'name' ? 'asc' : 'desc'));
  }
  const setSortPick = useAssetSort((state) => state.setValue);
  useHydratedStore(useAssetSort);

  const [characterSystemId, setCharacterSystemId] = useState<number | null>(null);
  const [characterLocationResolved, setCharacterLocationResolved] = useState(false);
  useEffect(() => {
    if (activeCharacterId === null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCharacterLocationResolved(false);
    let cancelled = false;
    void loadCharacterSolarSystemId(activeCharacterId).then((systemId) => {
      if (cancelled) return;
      setCharacterSystemId(systemId);
      setCharacterLocationResolved(true);
    });
    return () => {
      cancelled = true;
    };
  }, [activeCharacterId]);

  const [scopedPlaceRefs, setScopedPlaceRefs] = useState<readonly PlaceRef[]>([]);
  const placeDetails = usePlaceDetails(scopedPlaceRefs, {
    scopeId: activeCharacterId,
    enabled: activeCharacterId !== null,
    origin: { systemId: characterSystemId, resolved: characterLocationResolved },
    basis: assetsRoute,
    names: false,
  });
  const structureReaders = useMemo(() => {
    const readers = new Map<number, number | null>();
    for (const station of fullTree) {
      if (placeKindForStation(station.locationType) !== 'structure') continue;
      const owners = station.children.map((node) =>
        node.kind === 'bay'
          ? activeCharacterId
          : (characterBadges.idByItemId.get(node.asset.item_id) ?? activeCharacterId)
      );
      readers.set(
        station.locationId,
        owners.includes(activeCharacterId) ? activeCharacterId : owners[0]
      );
    }
    return readers;
  }, [fullTree, characterBadges.idByItemId, activeCharacterId]);
  const placeDetailFor = useCallback(
    (locationId: number) =>
      placeDetails.get(
        placeKey({ locationId, characterId: structureReaders.get(locationId) ?? activeCharacterId })
      ),
    [placeDetails, structureReaders, activeCharacterId]
  );
  const jumpsAwayOf = (locationId: number) => placeDetailFor(locationId)?.jumps;

  const tree = useMemo(
    () =>
      kindFilter || minValueThreshold > 0
        ? pruneAssetTree(
            fullTree,
            (asset) =>
              (!kindFilter || assetPassesKindFilter(asset, kindFilter)) &&
              (minValueThreshold <= 0 ||
                assetStackValue(asset, priceByTypeId, itemValueByItemId) >= minValueThreshold),
            priceByTypeId,
            itemValueByItemId
          )
        : fullTree,
    [fullTree, kindFilter, minValueThreshold, priceByTypeId, itemValueByItemId]
  );
  const stationLabelFor = useMemo(
    () => (station: AssetTreeStation) =>
      locationLabel(
        station.locationId,
        station.locationType,
        labelNames,
        assetsByItemId,
        mergedTypeNames,
        t
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- t is stable from i18next
    [labelNames, assetsByItemId, mergedTypeNames]
  );
  const sortedTree = useMemo(
    () =>
      sortStations(
        tree,
        stationLabelFor,
        mergedTypeNames,
        (station) => pinStateFor(station.locationId),
        stationSortField,
        (station) => placeDetailFor(station.locationId)?.jumps
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pinStateFor closes over pins/activeCharacterId, listed explicitly instead
    [
      tree,
      stationLabelFor,
      mergedTypeNames,
      pins,
      activeCharacterId,
      stationSortField,
      placeDetailFor,
    ]
  );

  const ownerNamesByLocation = useMemo(
    () =>
      ownerNamesByStation(
        sortedTree,
        characterBadges.idByItemId,
        activeCharacterId,
        new Map(crossCharacterCandidates.map((c) => [c.characterId, c.characterName]))
      ),
    [sortedTree, characterBadges.idByItemId, activeCharacterId, crossCharacterCandidates]
  );
  const totalValue = useMemo(() => totalEstimatedValue(sortedTree), [sortedTree]);
  const showTotalValueChip = !flatModeActive && pathStationId === null && sortedTree.length > 0;
  const totalValueFiltered =
    crossCharacterCandidates.length > 1 &&
    resolvedCrossCharacterFilter !== 'all' &&
    [...resolvedCrossCharacterFilter].length < crossCharacterCandidates.length;

  const resolved = useMemo(
    () => resolveAssetPath(sortedTree, pathStationId, pathSegments),
    [sortedTree, pathStationId, pathSegments]
  );

  function nodeLabel(node: AssetTreeNode): string {
    if (node.kind === 'bay')
      return node.bay === 'hold'
        ? t(`assets.hold.${node.flag}`, { defaultValue: t('assets.bay.hold') })
        : t(`assets.bay.${node.bay}`);
    return mergedTypeNames.get(node.asset.type_id) ?? `Type #${node.asset.type_id}`;
  }

  function trailFor(asset: CharacterAsset): string[] {
    const { chain, rootLocationId, rootLocationType } = assetHolderChain(asset, assetsByItemId);
    return [
      locationLabel(
        rootLocationId,
        rootLocationType,
        labelNames,
        assetsByItemId,
        mergedTypeNames,
        t
      ),
      ...chain.map((parent) => mergedTypeNames.get(parent.type_id) ?? `Type #${parent.type_id}`),
    ];
  }

  function nodePathFor(asset: CharacterAsset) {
    return nodeIndex.get(asset.item_id) ?? null;
  }

  function rootStationIdFor(asset: CharacterAsset): number | null {
    const { rootLocationId, cyclic } = assetHolderChain(asset, assetsByItemId);
    return cyclic ? null : rootLocationId;
  }

  const searchMatches = useMemo(() => {
    if (!flatModeActive) return [];
    if (!allItemsView && !readyView && debouncedSearch.trim().length === 0) return [];
    return matchAssets(mergedAssets, mergedTypeNames, debouncedSearch, assetNames);
  }, [
    flatModeActive,
    allItemsView,
    readyView,
    mergedAssets,
    mergedTypeNames,
    debouncedSearch,
    assetNames,
  ]);
  const filteredHits = useMemo(() => {
    const hits = searchMatches.map((match) => {
      const contentsValue = contentsValueOf(match.asset);
      const value = assetStackValue(match.asset, priceByTypeId, itemValueByItemId) + contentsValue;
      return { ...match, contentsValue, value };
    });
    return hits
      .filter(
        (hit) =>
          (minValueThreshold <= 0 || hit.value >= minValueThreshold) &&
          (!kindFilter || assetPassesKindFilter(hit.asset, kindFilter))
      )
      .map((hit): SearchHit => {
        const stationId = rootStationIdFor(hit.asset);
        const [station, ...inside] = trailFor(hit.asset);
        const nickname = stationId === null ? undefined : placeNicknames[stationId];
        return {
          ...hit,
          stationId,
          trail: [nickname ?? station, ...inside],
          ownerName: characterBadges.nameById.get(
            characterBadges.idByItemId.get(hit.asset.item_id) ?? activeCharacterId ?? -1
          ),
          unitVolume: unitVolumeOf(hit.asset),
        };
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- trailFor and rootStationIdFor close over assetsByItemId, labelNames and mergedTypeNames, listed explicitly
  }, [
    searchMatches,
    contentsValueOf,
    minValueThreshold,
    kindFilter,
    priceByTypeId,
    itemValueByItemId,
    placeNicknames,
    characterBadges,
    activeCharacterId,
    unitVolumeOf,
    assetsByItemId,
    labelNames,
    mergedTypeNames,
  ]);

  const vsStacks = useMemo(() => {
    if (flatModeActive) return filteredHits;
    if (pathStationId === null) return [];
    return resolved.children
      .flatMap((node) => (node.kind === 'bay' ? node.children : [node]))
      .flatMap((node) =>
        node.kind === 'item'
          ? [
              {
                asset: node.asset,
                value: assetStackValue(node.asset, priceByTypeId, itemValueByItemId),
              },
            ]
          : []
      );
  }, [flatModeActive, filteredHits, pathStationId, resolved, priceByTypeId, itemValueByItemId]);
  const { hubId: marketHubId, hydrated: marketHubHydrated } = useHubFor('market');
  const vsHub = getTradeHub(marketHubId) ?? DEFAULT_TRADE_HUB;
  const [readyLimit, setReadyLimit] = useState(PRICE_ZONE_ITEM_LIMIT);
  const vsScan = useVsMedianScan(
    vsMedianTypeIds(vsStacks),
    marketHubHydrated ? vsHub.regionId : null,
    readyView ? readyLimit : PRICE_ZONE_ITEM_LIMIT
  );
  const vs90dByType = vsScan.byType;
  const shownHits = useMemo(
    () =>
      readyView
        ? filteredHits.filter((hit) => isPriceSpike(vsMedianOf(hit.asset, vs90dByType) ?? null))
        : filteredHits,
    [readyView, filteredHits, vs90dByType]
  );
  const readyScan = readyView
    ? {
        ...vsScan,
        regionName: vsHub.regionName,
        next: Math.min(PRICE_ZONE_ITEM_LIMIT, vsScan.total - readyLimit),
        checkMore: () => setReadyLimit((limit) => limit + PRICE_ZONE_ITEM_LIMIT),
      }
    : null;

  const hitStations = useMemo(() => {
    const ids = new Set(shownHits.map((hit) => nodeIndex.get(hit.asset.item_id)?.stationId));
    return fullTree.filter(
      (station) => ids.has(station.locationId) && !isUnresolvedParent(station, mergedLocationNames)
    );
  }, [shownHits, nodeIndex, fullTree, mergedLocationNames]);
  const nearestReady = hitStations.every((station) => jumpsAwayOf(station.locationId));
  const [readySort, setReadySort] = useState<AssetSort>({ columnId: 'value', direction: 'desc' });
  const pickedSort = readyView ? readySort : wantedSort;
  const searchSort = pickedSort.columnId === 'jumps' && !nearestReady ? BY_NAME : pickedSort;
  const { columnId: searchSortColumn, direction: searchSortDirection } = searchSort;
  const sortSearchBy = (columnId: AssetSortColumn) => {
    const next = nextAssetSort(searchSort, columnId);
    if (readyView) setReadySort(next);
    else void setSortPick(next);
  };
  const sortPlaceOf =
    searchSortColumn === 'jumps' || searchSortColumn === 'security' ? placeDetailFor : noPlace;
  const flatMatches = useMemo(
    () =>
      sortSearchHits(
        shownHits,
        { columnId: searchSortColumn, direction: searchSortDirection },
        sortPlaceOf,
        vs90dByType
      ),
    [shownHits, searchSortColumn, searchSortDirection, sortPlaceOf, vs90dByType]
  );

  const rows = useMemo<BrowseRow[]>(() => {
    if (flatModeActive) {
      return flatMatches.map((match) => ({
        kind: 'match' as const,
        key: `m:${match.asset.item_id}`,
        match,
      }));
    }
    if (pathStationId !== null) {
      const deepestNode = resolved.trail[resolved.trail.length - 1];
      const sections = buildLevelSections(resolved.children, {
        shipLevel: deepestNode?.kind === 'ship',
        sortContainers: (nodes) =>
          sortLevelNodes(nodes, levelSort, {
            name: (node) => assetNames[node.asset.item_id] ?? nodeLabel(node),
            quantity: (node) => node.itemCount,
            volume: (node) => unitVolumeOf(node.asset),
            value: (node) => node.estimatedValue,
            vs90d: () => undefined,
          }),
        sortItems: (nodes) =>
          sortLevelNodes(nodes, levelSort, {
            name: (node) => nodeLabel(node),
            quantity: (node) => node.asset.quantity,
            volume: (node) => unitVolumeOf(node.asset),
            value: (node) => assetStackValue(node.asset, priceByTypeId, itemValueByItemId),
            vs90d: (node) => vsMedianOf(node.asset, vs90dByType),
          }),
        bayLabel: nodeLabel,
        shipsAndContainersLabel: t('assets.section.shipsAndContainers'),
        itemsLabel: t('assets.section.items'),
      });
      return sections.flatMap((section): BrowseRow[] => [
        ...(section.label !== null && section.nodes.length > 0
          ? [
              {
                kind: 'heading' as const,
                key: section.key,
                label: section.label,
                tone: 'default' as const,
              },
            ]
          : []),
        ...section.nodes.map((node) => ({
          kind: 'node' as const,
          key: assetNodeSegment(node),
          node,
        })),
      ]);
    }

    const pinned: BrowseRow[] = [];
    const rest: BrowseRow[] = [];
    const orphans: BrowseRow[] = [];
    for (const station of sortedTree) {
      const row: BrowseRow = {
        kind: 'location',
        key: `l:${station.locationId}`,
        station,
      };
      if (
        isUnresolvedParent(station, mergedLocationNames) &&
        customsOfficeLinks[station.locationId] === undefined
      )
        orphans.push(row);
      else if (pinStateFor(station.locationId) !== 'unpinned') pinned.push(row);
      else rest.push(row);
    }

    const out: BrowseRow[] = [];
    if (pinned.length > 0) {
      out.push({
        kind: 'heading',
        key: 'h:pinned',
        label: t('assets.section.pinned'),
        tone: 'default',
      });
      out.push(...pinned);
    }
    if (rest.length > 0) {
      if (pinned.length > 0) {
        out.push({
          kind: 'heading',
          key: 'h:all',
          label: t('assets.section.allLocations', { count: rest.length }),
          tone: 'default',
        });
      }
      out.push(...rest);
    }
    if (orphans.length > 0) {
      out.push({
        kind: 'heading',
        key: 'h:unresolved',
        label: t('assets.unresolved.heading', { count: orphans.length }),
        tone: 'warning',
      });
      out.push(...orphans);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pinStateFor closes over pins/activeCharacterId, listed explicitly; t is stable
  }, [
    flatModeActive,
    flatMatches,
    pathStationId,
    resolved,
    levelSort,
    vs90dByType,
    assetNames,
    unitVolumeOf,
    priceByTypeId,
    itemValueByItemId,
    mergedTypeNames,
    sortedTree,
    pins,
    activeCharacterId,
    mergedLocationNames,
    customsOfficeLinks,
    t,
  ]);

  const showItemColumns = !flatModeActive && pathStationId !== null && hasItemRows(rows);

  const { scrollParentRef, rowVirtualizer } = useAssetRowVirtualizer({
    rows,
    baseRowHeight: (row) => baseRowHeight(row, searchTable),
    resetKey: `${wildcard}|${flatModeActive}`,
  });

  const levelHeadingRef = useRef<HTMLHeadingElement>(null);
  const levelKey = `${pathStationId ?? ''}/${pathSegments.join('/')}`;
  useFocusHeading(levelHeadingRef, levelKey);
  const searchRef = useRef<HTMLInputElement>(null);

  const rangeStart = rowVirtualizer.range?.startIndex ?? null;
  const rangeEnd = rowVirtualizer.range?.endIndex ?? null;
  const visibleStationLocationIds = useMemo(() => {
    const ids = new Set<number>();
    if (rangeStart === null || rangeEnd === null) return ids;
    for (let i = rangeStart; i <= rangeEnd; i += 1) {
      const row = rows[i];
      if (row?.kind === 'location') ids.add(row.station.locationId);
    }
    return ids;
  }, [rangeStart, rangeEnd, rows]);

  const jumpsAwayScopedStations = useMemo(() => {
    if (flatModeActive) return hitStations;
    return sortedTree.filter((station) => {
      if (isUnresolvedParent(station, mergedLocationNames)) return false;
      if (pinStateFor(station.locationId) !== 'unpinned') return true;
      if (visibleStationLocationIds.has(station.locationId)) return true;
      return station.locationId === pathStationId;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pinStateFor closes over pins/activeCharacterId, listed explicitly instead
  }, [
    flatModeActive,
    hitStations,
    sortedTree,
    visibleStationLocationIds,
    pathStationId,
    pins,
    activeCharacterId,
    mergedLocationNames,
  ]);

  const scopedPlaceRefsNext = jumpsAwayScopedStations.map((station) => ({
    locationId: station.locationId,
    kind: placeKindForStation(station.locationType),
    characterId: structureReaders.get(station.locationId) ?? activeCharacterId,
  }));
  const scopedPlaceRefsKey = scopedPlaceRefsNext
    .map((r) => `${placeKey(r)}:${r.kind ?? ''}`)
    .join(',');
  const [stablePlaceRefsKey, setStablePlaceRefsKey] = useState<string | null>(null);
  if (scopedPlaceRefsKey !== stablePlaceRefsKey) {
    setStablePlaceRefsKey(scopedPlaceRefsKey);
    setScopedPlaceRefs(scopedPlaceRefsNext);
  }

  function securityForStation(locationId: number): number | null | undefined {
    return placeDetailFor(locationId)?.security;
  }

  function handleBulkAddToQuickbar() {
    if (activeCharacterId === null) return;
    let items = itemActions.quickbar.items;
    for (const id of selectedIds) {
      const asset = assetsByItemId.get(id);
      if (!asset || abyssal.isAbyssalType?.(asset.type_id)) continue;
      const name = mergedTypeNames.get(asset.type_id) ?? `Type #${asset.type_id}`;
      items = addQuickbarItem(items, { typeId: asset.type_id, name });
    }
    void itemActions.quickbar.write(items);
  }
  function handleBulkAppraise() {
    const lines = quantityLinesForSelection([...selectedIds], assetsByItemId, mergedTypeNames);
    navigate(tabPath(MARKET_TABS, 'appraisal'), {
      state: { appraiseText: lines.join('\n') } satisfies MarketAppraiseState,
    });
  }
  function handleBulkCopyNames() {
    const names = namesForSelection([...selectedIds], assetsByItemId, mergedTypeNames);
    void writeToClipboard(names.join('\n'));
  }
  function handleBulkCopyWithQuantities() {
    const lines = quantityLinesForSelection([...selectedIds], assetsByItemId, mergedTypeNames);
    void writeToClipboard(lines.join('\n'));
  }

  function collectRowItemIds(): number[] {
    return rows.flatMap((row) => {
      switch (row.kind) {
        case 'match':
          return [row.match.asset.item_id];
        case 'node':
          return collectItemIds(row.node);
        case 'location':
          return collectStationItemIds(row.station);
        case 'heading':
          return [];
      }
    });
  }
  function handleSelectAllInView() {
    setSelectedIds((prev) => selectAll(prev, collectRowItemIds()));
  }
  function handleDeselectAll() {
    setSelectedIds(new Set());
  }

  return {
    vs90dByType,
    readyScan,
    levelSort,
    toggleLevelSort,
    pathStationId,
    pathSegments,
    scrollParentRef,
    rowVirtualizer,
    selectMode,
    setSelectMode,
    selectedIds,
    setSelectedIds,
    routeOverride,
    setRouteOverride,
    characterSystemId,
    setCharacterSystemId,
    characterLocationResolved,
    setCharacterLocationResolved,
    scopedPlaceRefs,
    setScopedPlaceRefs,
    stablePlaceRefsKey,
    setStablePlaceRefsKey,
    wildcard,
    assetsRoute,
    routePreference,
    stationSortField,
    setStationSortField,
    searchSort,
    sortSearchBy,
    searchTable,
    showVolume,
    showCharacter,
    placeDetails,
    placeDetailFor,
    jumpsAwayOf,
    tree,
    stationLabelFor,
    sortedTree,
    totalValue,
    showTotalValueChip,
    totalValueFiltered,
    resolved,
    searchMatches,
    flatMatches,
    rows,
    showItemColumns,
    levelHeadingRef,
    levelKey,
    searchRef,
    rangeStart,
    rangeEnd,
    visibleStationLocationIds,
    jumpsAwayScopedStations,
    scopedPlaceRefsNext,
    scopedPlaceRefsKey,
    toggleSelectMode,
    toggleNodeSelection,
    nodeLabel,
    ownerNamesByLocation,
    nodePathFor,
    securityForStation,
    handleBulkAddToQuickbar,
    handleBulkAppraise,
    handleBulkCopyNames,
    handleBulkCopyWithQuantities,
    collectRowItemIds,
    handleSelectAllInView,
    handleDeselectAll,
  };
}

export type AssetsRows = ReturnType<typeof useAssetsRows>;
