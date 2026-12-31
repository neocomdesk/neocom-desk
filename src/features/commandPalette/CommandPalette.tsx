import { formatCount } from '@/lib/formatCount';
import { marketItemUrl } from '@/engine/market/urlState';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import {
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCharacters } from '@/features/character/useCharacters';
import { EmptyState, LiveStatus, Modal, SearchInput, Spinner } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import {
  activeOptionClassName,
  focusRingClassName,
  interactiveClassName,
  rowInteractiveClassName,
  tappableRowClassName,
} from '@/components/ui/controlStyles';
import { COARSE_POINTER_QUERY, MD_UP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { cx } from '@/lib/cx';
import { moveHighlight, type ComboboxNavKey } from '@/lib/comboboxNav';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { beginAddCharacterLogin } from '@/app/loginFlow';
import { linkDestination } from '@/engine/import/linkDestination';
import { routePaste } from '@/app/pasteRouting';
import { SETTINGS_SEARCH_KEYS } from '@/app/settingsSearchKeys';
import { listNavDestinations, NAV_LOCK_PATHS, type NavDestination } from '@/app/navDestinations';
import { recentNavFor, viewPathFor } from '@/app/navRail';
import { useRecentNav } from '@/app/navPreferences';
import { useLockedRoutes } from '@/app/useGrantedScopes';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useCorpViewCapabilities } from '@/features/corp/useCorpViewCapabilities';
import { useHiddenTabPaths } from '@/app/useHiddenTabPaths';
import { useCorpNavVisible } from '@/features/corp/useCorpNavVisible';
import { useSrpNavVisible } from '@/features/corp/srp/useSrpNavVisible';
import { openPublicInfoModal } from '@/stores/publicInfoModal';
import { CONTACT_TYPE_KEY } from '@/features/character/contactsFilter';
import {
  createContactsProvider,
  loadPaletteContacts,
  type PaletteContact,
} from './contactsProvider';
import { loadPaletteAssets, type PaletteAsset } from './assetsProvider';
import { db } from '@/db';
import { useCorpAccess } from '@/features/corp/useCorpAccess';
import { isManufacturingPlan } from '@/features/industry/inventionPlan';
import { loadBlueprintCatalog } from '@/features/industry/blueprintCatalog';
import { assetsSearchHref } from '@/features/assets/assetsSearchHref';
import { openItemInfo } from '@/stores/itemInfoModal';
import { useItemActionSetting, useShipActionSetting } from './actionSettings';
import { pageActionFor, type EntityActionId } from './entityActions';
import { createItemsProvider, type NamedStock } from './itemsProvider';
import { loadCorpStock } from './corpStock';
import { searchEntities } from './searchEntities';
import { CharacterScopeReadout } from '@/features/character/CharacterScopeReadout';
import { marketItemCatalogue } from './marketItems';
import { loadLpCorporations, loadSolarSystems } from '@/sde/loadMarketSde';
import { loadShipTree } from '@/sde/loadSde';
import { createPlacesProvider } from './placesProvider';
import { createEntitiesProvider } from './entitiesProvider';
import { PaletteLoginPrompt } from './PaletteLoginPrompt';
import { pilotLookupHref } from '@/features/travel/pilotLookup';
import { usePilotSuggestCharacterId } from '@/features/travel/usePilotSuggestCharacterId';
import { GrantMissingLink } from '@/app/GrantMissingLink';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import { useVisitorMode } from '@/app/visitorMode';
import { useOnline } from '@/stores/network';
import { setWaypointsInGame } from '@/features/travel/sendWaypoints';
import {
  WAYPOINT_ENDPOINTS,
  WAYPOINT_GROUPS,
  waypointOutcome,
} from '@/features/travel/waypointOutcome';
import { routeToHref } from '@/features/route/routeSafetyLink';
import { searchKnownPlaces } from '@/features/places/placeSearch';
import { resolvePlace } from '@/features/places';
import { usePlaceNicknames } from '@/features/assets/placeNicknames';
import { fixed1 } from '@/lib/fixedFormat';
import { shownSecurity } from '@/engine/securityStatus';
import { readCachedLoyaltyBalances } from '@/features/character/loyalty';
import { createCharactersProvider, createCommandsProvider, createPagesProvider } from './providers';
import { createLpStoresProvider, NO_BALANCES } from './lpStoresProvider';
import { createFleetOpsProvider } from './fleetOpsProvider';
import { useFleetOps } from '@/features/fleets/fleetStore';
import { useFleetCommand } from '@/features/fleets/fleetCommandStore';
import { audienceLabel } from '@/features/fleets/fleetLabels';
import { formatOpStart } from '@/features/fleets/opText';
import { useTimeZone } from '@/lib/timeFormat';
import {
  type PaletteAction,
  type PaletteAltOutcome,
  type PaletteProvider,
  type PaletteResult,
} from './types';
import { groupCountLabel, rankGroups, visibleRowCounts } from './rowBudget';
import { usePaletteSearch } from './usePaletteSearch';
import { isEnterCommit } from '@/lib/isEnterCommit';

const NO_CONTACTS: readonly PaletteContact[] = [];
const NO_ASSETS: readonly PaletteAsset[] = [];
const NO_STOCK: readonly NamedStock[] = [];
const NO_PLANNED: ReadonlySet<number> = new Set();

const ACTION_LABEL_KEYS: Record<EntityActionId, string> = {
  fit: 'commandPalette.actions.fit',
  info: 'commandPalette.actions.info',
  market: 'commandPalette.actions.market',
  assets: 'commandPalette.actions.assets',
  corpAssets: 'commandPalette.actions.corpAssets',
  build: 'commandPalette.actions.newPlan',
};

async function loadBuildable() {
  return (await loadBlueprintCatalog()).byProductTypeID;
}

async function loadPlannedBlueprintIds(): Promise<ReadonlySet<number>> {
  const plans = await db.buildPlans.toArray();
  return new Set(plans.filter(isManufacturingPlan).map((plan) => plan.blueprintTypeID));
}

function chipsOf(result: PaletteResult): readonly PaletteAction[] {
  const actions = result.actions ?? [];
  return actions.length > 1 || actions[0]?.keepOpen ? actions : [];
}

function signedStanding(standing: number): string {
  return standing > 0 ? `+${standing}` : String(standing);
}

function useShippedProviders(): {
  providers: PaletteProvider[];
  destinations: NavDestination[];
} {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const shipWindowOpen =
    location.pathname === '/ships/tree' && new URLSearchParams(location.search).has('ship');
  const locked = useLockedRoutes(NAV_LOCK_PATHS);
  const corpVisible = useCorpNavVisible();
  const srpVisible = useSrpNavVisible();
  const hiddenTabPaths = useHiddenTabPaths();
  const capabilities = useCorpViewCapabilities();
  const characters = useCharacters();
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  const setActiveCharacter = useActiveCharacter((state) => state.setActiveCharacter);
  const contacts = useLiveQuery(loadPaletteContacts, [], NO_CONTACTS);
  const assetData = useLiveQuery(loadPaletteAssets, []);
  const assets = assetData?.assets ?? NO_ASSETS;
  const assetsScope = assetData?.scope;
  const { capabilities: corpAccess } = useCorpAccess();
  const corporationId = corpAccess.canReadAssets
    ? characters.find((c) => c.characterId === activeCharacterId)?.corporationId
    : undefined;
  const corpStock = useLiveQuery(
    () =>
      activeCharacterId === null || corporationId === undefined
        ? Promise.resolve(NO_STOCK)
        : loadCorpStock(activeCharacterId, corporationId),
    [activeCharacterId, corporationId],
    NO_STOCK
  );
  const plannedBlueprintIds = useLiveQuery(loadPlannedBlueprintIds, [], NO_PLANNED);
  const shipSetting = useShipActionSetting((state) => state.value);
  const itemSetting = useItemActionSetting((state) => state.value);
  useHydratedStore(useShipActionSetting, useItemActionSetting);
  const fleetOps = useFleetOps();
  const zone = useTimeZone();

  const destinations = useMemo(
    () =>
      listNavDestinations({
        locked,
        corpVisible,
        corpCapabilities: capabilities,
        srpVisible,
        t,
        hiddenTabPaths,
        settingsSearchKeys: SETTINGS_SEARCH_KEYS,
      }),
    [locked, corpVisible, capabilities, srpVisible, t, hiddenTabPaths]
  );

  const lpStores = useMemo(
    () =>
      createLpStoresProvider({
        loadCorporations: loadLpCorporations,
        loadBalances: () =>
          activeCharacterId === null
            ? Promise.resolve(NO_BALANCES)
            : readCachedLoyaltyBalances(activeCharacterId),
        navigate: (path) => void navigate(path),
        balanceHint: (lp) => t('commandPalette.lpBalance', { lp: formatCount(lp) }),
      }),
    [activeCharacterId, navigate, t]
  );

  const online = useOnline();
  const lacksWaypointScope = useCharacterLacksEndpoints(activeCharacterId, WAYPOINT_ENDPOINTS);
  const setWaypoint = useMemo(
    () =>
      async (locationId: number, placeName: string): Promise<PaletteAltOutcome> => {
        if (activeCharacterId === null)
          return { tone: 'alert', text: t('travel.waypoints.needCharacter') };
        if (lacksWaypointScope)
          return { tone: 'alert', text: <GrantMissingLink groups={WAYPOINT_GROUPS} /> };
        if (!online) return { tone: 'alert', text: t('common.needsConnection') };
        return waypointOutcome(
          await setWaypointsInGame(activeCharacterId, [locationId]),
          placeName,
          t
        );
      },
    [activeCharacterId, lacksWaypointScope, online, t]
  );
  const places = useMemo(
    () =>
      createPlacesProvider({
        loadSystems: loadSolarSystems,
        searchPlaces: (query, limit) => searchKnownPlaces(activeCharacterId, query, limit),
        nicknames: () => usePlaceNicknames.getState().value,
        resolvePlace: async (locationId) => {
          const place = await resolvePlace(
            { locationId, characterId: activeCharacterId },
            undefined,
            { settle: true }
          );
          return place.name !== null && place.systemId !== null
            ? { name: place.name, systemId: place.systemId }
            : null;
        },
        openRoute: (systemId, stationId) =>
          void navigate(routeToHref(systemId, null, null, stationId)),
        setWaypoint,
        waypointLabel: t('commandPalette.setWaypoint'),
        describeSystem: (system) =>
          t('commandPalette.systemSublabel', { security: fixed1(shownSecurity(system.security)) }),
        describeStation: ({ name, systemName }, nickname) =>
          [nickname === undefined ? null : name, systemName]
            .filter((part): part is string => part !== null)
            .join(' · '),
      }),
    [activeCharacterId, navigate, setWaypoint, t]
  );

  const fleets = useMemo(
    () =>
      createFleetOpsProvider({
        ops: fleetOps ?? [],
        navigate: (path) => void navigate(path),
        keywords: t('fleets.integrations.opKeywords'),
        describe: (op) =>
          [formatOpStart(op.startsAt, zone, t), audienceLabel(op.audience, t)].join(' · '),
        stateHint: (state) => t(`fleets.integrations.state.${state}`),
      }),
    [fleetOps, navigate, t, zone]
  );
  const activeName = characters.find((c) => c.characterId === activeCharacterId)?.name;

  const items = useMemo(
    () =>
      createItemsProvider({
        catalogue: marketItemCatalogue,
        loadShipTree,
        loadBuildable,
        assets,
        assetsScope,
        corpStock,
        plannedBlueprintIds,
        settings: { ship: shipSetting, item: itemSetting },
        pageAction: pageActionFor(location.pathname),
        actionLabel: (id, planned) =>
          t(id === 'build' && planned ? 'commandPalette.actions.openPlan' : ACTION_LABEL_KEYS[id]),
        ownedText: (quantity) => t('commandPalette.youOwn', { quantity: formatCount(quantity) }),
        corpText: (quantity) => t('commandPalette.corpHas', { quantity: formatCount(quantity) }),
        run: (id, { typeId, name }) => {
          switch (id) {
            case 'fit':
              void navigate(`/ships/tree?ship=${typeId}&tab=fitting`, { replace: shipWindowOpen });
              break;
            case 'info':
              openItemInfo(typeId, name);
              break;
            case 'market':
              void navigate(marketItemUrl(typeId, location.search));
              break;
            case 'assets':
              void navigate(assetsSearchHref(name, true));
              break;
            case 'corpAssets':
              void navigate(`/corp/assets?${new URLSearchParams({ q: name }).toString()}`);
              break;
            case 'build':
              void navigate(`/industry?product=${typeId}`);
              break;
          }
        },
      }),
    [
      assets,
      assetsScope,
      corpStock,
      plannedBlueprintIds,
      shipSetting,
      itemSetting,
      location.pathname,
      location.search,
      shipWindowOpen,
      navigate,
      t,
    ]
  );

  const searchAs = usePilotSuggestCharacterId();
  const entities = useMemo(
    () =>
      createEntitiesProvider({
        search: (query, signal) => searchEntities(query, signal, searchAs),
        shownElsewhere: ({ kind, id, name }, query) =>
          name.toLowerCase().includes(query.toLowerCase()) &&
          (contacts.some((contact) => contact.kind === kind && contact.id === id) ||
            (kind === 'character' && characters.some((c) => c.characterId === id))),
        openPilot: (characterId) => void navigate(pilotLookupHref(characterId)),
        openInfo: openPublicInfoModal,
        describe: (kind) => t(CONTACT_TYPE_KEY[kind]),
        pilotLabel: t('commandPalette.pilotLookupHint'),
        infoLabel: t('commandPalette.actions.info'),
      }),
    [characters, contacts, navigate, searchAs, t]
  );

  const providers = useMemo(
    () => [
      createPagesProvider({ destinations, navigate: (path) => void navigate(path) }),
      createCommandsProvider({
        t,
        navigate: (path) => void navigate(path),
        addCharacter: () => void beginAddCharacterLogin('command_palette'),
        newFleetOp: () => useFleetCommand.getState().run({ kind: 'new' }),
        trackFleet: () => useFleetCommand.getState().run({ kind: 'track' }),
        activeName,
      }),
      fleets,
      createCharactersProvider({
        characters,
        activeCharacterId,
        activeHint: t('commandPalette.activeCharacter'),
        onSelect: (characterId) => void setActiveCharacter(characterId),
      }),
      createContactsProvider({
        contacts,
        onOpen: openPublicInfoModal,
        describe: (contact) =>
          [
            t(CONTACT_TYPE_KEY[contact.kind]),
            ...contact.holders.map((holder) =>
              t('commandPalette.contactStanding', {
                standing: signedStanding(holder.standing),
                character: holder.characterName,
              })
            ),
          ].join(' · '),
      }),
      items,
      places,
      lpStores,
      entities,
    ],
    [
      destinations,
      navigate,
      t,
      characters,
      activeCharacterId,
      setActiveCharacter,
      contacts,
      items,
      places,
      lpStores,
      entities,
      fleets,
      activeName,
    ]
  );
  return { providers, destinations };
}

export interface InlineSearchConfig {
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly placeholder: string;
  readonly bare: boolean;
}

interface CommandPaletteBodyProps {
  onClose: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  inline?: InlineSearchConfig;
}

interface PaletteChrome {
  readonly tabCycles: boolean;
  readonly showRecent: boolean;
  readonly showEmptyHint: boolean;
  readonly showKeyHint: boolean;
  readonly listMaxHeight: string;
}

const MODAL_CHROME: PaletteChrome = {
  tabCycles: true,
  showRecent: true,
  showEmptyHint: true,
  showKeyHint: true,
  listMaxHeight: 'max-h-[min(30rem,calc(70dvh-9rem))]',
};

const INLINE_CHROME: PaletteChrome = {
  tabCycles: false,
  showRecent: false,
  showEmptyHint: false,
  showKeyHint: false,
  listMaxHeight: 'max-h-[min(24rem,60dvh)]',
};

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <Modal
      open
      onClose={onClose}
      title={t('commandPalette.title')}
      placement="top"
      initialFocusRef={inputRef}
    >
      <CommandPaletteBody onClose={onClose} inputRef={inputRef} />
    </Modal>
  );
}

export function CommandPaletteBody({ onClose, inputRef, inline }: CommandPaletteBodyProps) {
  const { t } = useTranslation();
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const chrome = inline ? INLINE_CHROME : MODAL_CHROME;
  const { providers, destinations } = useShippedProviders();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const latestPaste = useRef(0);
  const isDesktop = useMediaQuery(MD_UP_QUERY);
  const touch = useMediaQuery(COARSE_POINTER_QUERY);
  const recent = useRecentNav((state) => state.value);
  const [ownQuery, setOwnQuery] = useState('');
  const query = inline ? inline.query : ownQuery;
  const setQuery = inline ? inline.onQueryChange : setOwnQuery;
  const visitor = useVisitorMode();
  const found = usePaletteSearch(providers, query);
  const groups = useMemo(() => rankGroups(found, query), [found, query]);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);

  const allOptions = groups.flatMap((group) =>
    group.results.map((result, row) => ({
      groupId: group.provider.id,
      row,
      key: `${group.provider.id}:${result.id}`,
      result,
    }))
  );
  const highlightedGroupId = allOptions.find((option) => option.key === highlightedKey)?.groupId;
  const rowCounts = visibleRowCounts(
    groups,
    highlightedGroupId === undefined ? expanded : new Set(expanded).add(highlightedGroupId)
  );
  const options = allOptions.filter((option) => option.row < (rowCounts.get(option.groupId) ?? 0));
  const waiting = groups.some((group) => group.status === 'loading' && !group.provider.late);
  const [actionIndex, setActionIndex] = useState<number | null>(null);
  const queuedEnter = useRef<string | null>(null);
  const [altOutcome, setAltOutcome] = useState<PaletteAltOutcome>(null);
  const altInFlight = useRef(false);
  const [prevQuery, setPrevQuery] = useState(query);
  if (prevQuery !== query) {
    setPrevQuery(query);
    setHighlightedKey(null);
    setActionIndex(null);
    setExpanded(new Set());
    setAltOutcome(null);
  }
  const foundIndex = options.findIndex((option) => option.key === highlightedKey);
  const highlightedIndex = foundIndex >= 0 ? foundIndex : options.length > 0 && !waiting ? 0 : null;
  const highlightedResult = highlightedIndex === null ? null : options[highlightedIndex]!.result;
  const chips = highlightedResult === null ? [] : chipsOf(highlightedResult);
  const chip = actionIndex === null ? null : (chips[actionIndex] ?? null);
  const optionDomId = (index: number) => `${baseId}-option-${index}`;
  const chipDomId = (index: number) => `${baseId}-action-${index}`;
  const activeDescendant =
    highlightedIndex === null
      ? undefined
      : chip === null
        ? optionDomId(highlightedIndex)
        : chipDomId(actionIndex!);

  const isInline = inline !== undefined;
  useEffect(() => {
    const input = inputRef.current;
    if (!isInline || !input) return;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }, [isInline, inputRef]);

  useEffect(
    () => () => {
      latestPaste.current = -1;
    },
    []
  );

  useEffect(() => {
    marketItemCatalogue.load({ retry: true }).catch(() => {});
  }, []);

  useEffect(() => {
    if (activeDescendant === undefined) return;
    document.getElementById(activeDescendant)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeDescendant]);

  function runKeptOpen(action: PaletteAction) {
    if (altInFlight.current) return;
    altInFlight.current = true;
    setAltOutcome(null);
    void Promise.resolve(action.run())
      .then(
        (outcome) => setAltOutcome(outcome ?? null),
        () => setAltOutcome({ tone: 'alert', text: t('travel.waypoints.unknownError') })
      )
      .finally(() => {
        altInFlight.current = false;
      });
  }

  function activate(result: PaletteResult) {
    onClose();
    result.run();
  }

  function activateAction(action: PaletteAction) {
    if (action.keepOpen) {
      runKeptOpen(action);
      return;
    }
    onClose();
    void action.run();
  }

  const runQueuedEnter = useEffectEvent(() => {
    if (highlightedResult !== null) activate(highlightedResult);
  });
  useEffect(() => {
    if (waiting || queuedEnter.current !== query) return;
    queuedEnter.current = null;
    runQueuedEnter();
  }, [waiting, query]);

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData('text/plain');
    const id = ++latestPaste.current;
    if (!text.trim().includes('\n') && linkDestination(text) === null) return;
    void routePaste(text, { pathname, search }).then(({ route }) => {
      if (id !== latestPaste.current || route === null) return;
      onClose();
      void navigate(...route);
    });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!chrome.tabCycles && event.key === 'Tab') return;
    switch (event.key) {
      case 'Tab':
      case 'ArrowDown':
      case 'ArrowUp':
      case 'Home':
      case 'End': {
        if (allOptions.length === 0) return;
        event.preventDefault();
        const key: ComboboxNavKey =
          event.key === 'Tab'
            ? event.shiftKey
              ? 'ArrowUp'
              : 'ArrowDown'
            : (event.key as ComboboxNavKey);
        const current =
          highlightedIndex === null
            ? null
            : allOptions.findIndex((option) => option.key === options[highlightedIndex].key);
        const next = moveHighlight(key, current, allOptions.length);
        if (next === null) {
          setHighlightedKey(null);
          break;
        }
        const target = allOptions[next];
        setHighlightedKey(target.key);
        setActionIndex(null);
        if (!expanded.has(target.groupId)) {
          setExpanded((previous) => new Set(previous).add(target.groupId));
        }
        break;
      }
      case 'ArrowRight': {
        if (chips.length === 0) return;
        const input = event.currentTarget;
        const atEnd =
          input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
        if (actionIndex === null && !atEnd) return;
        event.preventDefault();
        const first = chips[0]!.keepOpen ? 0 : 1;
        setHighlightedKey(options[highlightedIndex!]!.key);
        setActionIndex(actionIndex === null ? first : Math.min(actionIndex + 1, chips.length - 1));
        break;
      }
      case 'ArrowLeft':
        if (actionIndex === null) return;
        event.preventDefault();
        setActionIndex(actionIndex === 0 ? null : actionIndex - 1);
        break;
      case 'Enter': {
        if (!isEnterCommit(event)) return;
        if (highlightedResult === null) {
          if (waiting) {
            event.preventDefault();
            queuedEnter.current = query;
          }
          return;
        }
        event.preventDefault();
        const kept = event.shiftKey
          ? highlightedResult.actions?.find((action) => action.keepOpen)
          : undefined;
        if (kept) runKeptOpen(kept);
        else if (chip !== null) activateAction(chip);
        else activate(highlightedResult);
        break;
      }
      case 'Escape':
        event.preventDefault();
        if (actionIndex !== null) setActionIndex(null);
        else onClose();
        break;
    }
  }

  let optionIndex = 0;
  const trimmed = query.trim();
  const recentViews =
    trimmed === '' && isDesktop && chrome.showRecent
      ? recentNavFor(recent, viewPathFor(pathname)).flatMap((path) => {
          const destination = destinations.find((candidate) => candidate.path === path);
          return destination ? [destination] : [];
        })
      : [];
  const failedGroups = groups.filter((group) => group.status === 'error');
  const statusParts = [
    t('commandPalette.resultsCount', { count: allOptions.length }),
    ...new Set(
      failedGroups.map((group) => t(group.provider.errorKey ?? 'commandPalette.groupError'))
    ),
  ].filter((part): part is string => typeof part === 'string');
  const statusText =
    trimmed === ''
      ? ''
      : `${statusParts.map((part) => part.replace(/\.$/, '')).join('. ')}${statusParts.length > 1 ? '.' : ''}`;

  return (
    <>
      <div className="flex flex-col gap-2">
        <SearchInput
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={inline?.placeholder ?? t('commandPalette.placeholder')}
          bare={inline?.bare}
          aria-label={t('commandPalette.inputLabel')}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={groups.length > 0}
          aria-controls={groups.length > 0 ? listboxId : undefined}
          aria-activedescendant={activeDescendant}
          autoComplete="off"
          spellCheck={false}
        />
        {groups.length > 0 ? (
          <div
            id={listboxId}
            role="listbox"
            aria-label={t('commandPalette.resultsLabel')}
            className={cx(
              'flex scroll-py-2 flex-col gap-2 overflow-y-auto overscroll-contain',
              chrome.listMaxHeight
            )}
          >
            {groups.map((group) => {
              const headingId = `${baseId}-group-${group.provider.id}`;
              return (
                <div key={group.provider.id} role="group" aria-labelledby={headingId}>
                  <div
                    role="presentation"
                    className={cx(eyebrowClassName, 'flex items-center gap-2 px-2 pb-1')}
                  >
                    <span id={headingId} className="flex items-center gap-2">
                      {t(group.provider.labelKey)}
                      {group.provider.scope && <CharacterScopeReadout {...group.provider.scope} />}
                    </span>
                    {group.status === 'ready' && group.results.length > 0 && (
                      <span aria-hidden="true" className="ml-auto tabular-nums">
                        {groupCountLabel(group.results.length)}
                      </span>
                    )}
                  </div>
                  {group.status === 'error' ? (
                    <div aria-hidden="true" className="px-2 py-1.5 text-sm text-danger">
                      {t(group.provider.errorKey ?? 'commandPalette.groupError')}
                    </div>
                  ) : group.status === 'loading' ? (
                    <div
                      aria-hidden="true"
                      className="flex items-center gap-2 px-2 py-1.5 text-text-dim"
                    >
                      <Spinner size="sm" />
                      {t('commandPalette.loadingGroup')}
                    </div>
                  ) : (
                    <>
                      {group.results
                        .slice(0, rowCounts.get(group.provider.id) ?? 0)
                        .map((result) => {
                          const index = optionIndex++;
                          const highlighted = index === highlightedIndex;
                          const rowChips = chipsOf(result);
                          return (
                            <div key={result.id} role="presentation">
                              <div role="presentation" className="flex items-center gap-1">
                                <div
                                  id={optionDomId(index)}
                                  role="option"
                                  aria-selected={highlighted && chip === null}
                                  aria-keyshortcuts={
                                    result.actions?.some((action) => action.keepOpen)
                                      ? 'Shift+Enter'
                                      : undefined
                                  }
                                  onMouseDown={(event) => event.preventDefault()}
                                  onClick={() => activate(result)}
                                  className={cx(
                                    'flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xs px-2 py-1.5 text-sm',
                                    highlighted && chip === null
                                      ? `bg-panel-2 text-text ${activeOptionClassName}`
                                      : cx('text-text-dim', rowInteractiveClassName)
                                  )}
                                >
                                  <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="truncate">{result.label}</span>
                                    {result.sublabel && (
                                      <span className="truncate text-xs text-text-dim">
                                        {result.sublabel}
                                      </span>
                                    )}
                                  </span>
                                  {result.hint && (
                                    <span className="shrink-0 text-xs text-text-dim">
                                      {result.hint}
                                    </span>
                                  )}
                                  {result.locked && (
                                    <>
                                      <span
                                        aria-hidden="true"
                                        className="size-1.5 shrink-0 rounded-full bg-warning"
                                      />
                                      <span className="sr-only">{`, ${t('reauth.navLocked')}`}</span>
                                    </>
                                  )}
                                </div>
                                {!highlighted && rowChips.length > 0 && (
                                  <div
                                    role="option"
                                    aria-selected={false}
                                    aria-label={t('commandPalette.moreActions', {
                                      name: result.label,
                                    })}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => {
                                      setHighlightedKey(`${group.provider.id}:${result.id}`);
                                      setActionIndex(null);
                                    }}
                                    className={cx(
                                      'flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xs text-text-dim',
                                      rowInteractiveClassName
                                    )}
                                  >
                                    <Icon.More aria-hidden="true" size={Icon.ICON_SIZE.sm} />
                                  </div>
                                )}
                              </div>
                              {highlighted && rowChips.length > 0 && (
                                <div
                                  role="presentation"
                                  className="flex flex-wrap gap-1.5 px-2 py-1"
                                >
                                  {rowChips.map((action, position) => (
                                    <div
                                      key={action.id}
                                      id={chipDomId(position)}
                                      role="option"
                                      aria-selected={actionIndex === position}
                                      onMouseDown={(event) => event.preventDefault()}
                                      onClick={() => activateAction(action)}
                                      className={cx(
                                        'flex cursor-pointer items-center gap-1.5 rounded-xs border px-2 text-xs',
                                        tappableRowClassName,
                                        actionIndex === position
                                          ? `border-accent bg-panel-2 text-text ${activeOptionClassName}`
                                          : 'border-line text-text hover:border-line-bright',
                                        interactiveClassName
                                      )}
                                    >
                                      {action.label}
                                      {(action.keepOpen || position === 0) && (
                                        <kbd
                                          aria-hidden="true"
                                          className="hidden text-text-dim md:inline"
                                        >
                                          {action.keepOpen ? '⇧↵' : '↵'}
                                        </kbd>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          trimmed !== '' &&
          (visitor ? (
            <PaletteLoginPrompt />
          ) : (
            <p className="px-2 py-1.5 text-sm text-text-dim">{t('commandPalette.noResults')}</p>
          ))
        )}
        {trimmed === '' && chrome.showEmptyHint && (
          <EmptyState title={t('commandPalette.emptyTitle')} hint={t('commandPalette.emptyHint')} />
        )}
        {recentViews.length > 0 && (
          <section
            aria-label={t('nav.recent')}
            className="flex flex-wrap gap-1.5 border-t border-line px-2 pt-2"
          >
            {recentViews.map((view) => (
              <Link
                key={view.path}
                to={view.path}
                onClick={onClose}
                className={cx(
                  'flex min-h-9 items-center gap-1.5 rounded-xs border border-line bg-panel-2 px-2 text-xs text-text hover:border-line-bright',
                  interactiveClassName,
                  focusRingClassName
                )}
              >
                <Icon.Recent aria-hidden="true" size={Icon.ICON_SIZE.sm} />
                {view.breadcrumb}
              </Link>
            ))}
          </section>
        )}
        {altOutcome && (
          <p
            role={altOutcome.tone === 'alert' ? 'alert' : 'status'}
            className={cx(
              'px-2 text-sm',
              altOutcome.tone === 'alert' ? 'text-danger' : 'text-text-dim'
            )}
          >
            {altOutcome.text}
          </p>
        )}
        {groups.length > 0 && !touch && chrome.showKeyHint && (
          <p className="hidden px-2 text-xs text-text-dim md:block">
            {t('commandPalette.keyHint')}
          </p>
        )}
        <LiveStatus>{statusText}</LiveStatus>
      </div>
    </>
  );
}
