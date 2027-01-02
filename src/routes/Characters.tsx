import { useEffect, useMemo, useState } from 'react';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import {
  Button,
  ColumnPickerMenu,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  FilterBar,
  IconButton,
  PageHeader,
  SearchInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  TextInput,
  Toast,
  ToastStack,
  NeedsConnection,
  SplitButtonChevron,
  HeaderMoreMenu,
  useOpenAfterMenu,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { beginAddCharacterLogin } from '@/app/loginFlow';
import { NeedsLoginNotice } from '@/app/AuthFailureNotice';
import { CustomizePermissionsDialog } from '@/features/permissions/CustomizePermissionsDialog';
import { useShallow } from 'zustand/react/shallow';
import { usePublicInfo } from '@/stores/publicInfo';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useFontScale, FONT_SCALE_STEPS, type FontScale } from '@/lib/fontScale';
import { useRosterData } from '@/features/character/useRosterData';
import { useLatestNetWorth } from '@/features/character/useLatestNetWorth';
import {
  useCharacterAccelerators,
  useDetectedAccelerators,
} from '@/features/accelerator/useAccelerators';
import {
  RemoveCharacterDialog,
  type RemoveTarget,
} from '@/features/character/RemoveCharacterDialog';
import { CharactersTableView } from '@/features/character/CharactersTableView';
import { useAlertCountsByCharacter } from '@/features/notifications/alertCountsByCharacter';
import {
  useNotificationPreferences,
  isNotTrainingAlertEnabledFor,
} from '@/features/notifications/preferences';
import {
  useSpExtractionMonitoringEnabled,
  useSpExtractionThresholdSp,
  useSpFarmCharacters,
  withToggledSpFarm,
} from '@/features/character/spExtractionSettings';
import {
  extractorCount,
  isSpExtractionReady,
  readyExtractionTotals,
} from '@/engine/skills/spExtraction';
import { formatIskCompact } from '@/lib/isk';
import { useExtractionPrices } from '@/features/character/useExtractionPrices';
import { SkillFarmModal } from '@/features/character/SkillFarmModal';
import {
  useCharacterColumnsMigrated,
  useCharacterViewMode,
  useVisibleCharacterColumns,
  visibleAvailableColumns,
  type CharacterColumnId,
} from '@/features/character/characterColumns';
import { useTimeZone } from '@/lib/timeFormat';
import { useOverviewGroups } from '@/features/character/overviewGroups';
import { useStarredCharacters, withToggledStar } from '@/features/character/starredCharacters';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { useTableExport } from '@/components/ui/useTableExport';
import { charactersCsvColumns } from '@/features/character/charactersCsv';
import { CharactersFilterFields } from '@/features/character/CharactersFilterFields';
import { CharactersCardView } from '@/features/character/CharactersCardView';
import { useCharacterGroupActions } from '@/features/character/useCharacterGroupActions';
import { useCharactersHousekeeping } from '@/features/character/useCharactersHousekeeping';
import { characterLastSynced } from '@/features/character/rosterQueueChip';
import { useCharactersView, activeRosterFilters } from '@/features/character/useCharactersView';
import { useIsPhone } from '@/lib/useIsPhone';
import { buildColumns, type CharacterRow } from '@/features/character/charactersTableColumns';
import { useCharacterWhereabouts } from '@/features/character/useCharacterWhereabouts';
import {
  useCharacterAchievements,
  type AchievementLookup,
} from '@/features/character/useCharacterAchievements';
import { returnPathAfterSwitch } from '@/features/character/characterSwitchReturn';
import { useCharacterCorpStanding } from '@/features/corp/useCharacterCorpStanding';
import { useAlertsGrants } from '@/features/notifications/alertsGrant';
import { isSyncConfigured } from '@/app/syncStatus';
import { FONT_SCALE_LABEL_KEYS } from '@/features/settings/fontScaleLabelKeys';
import { MINUTE_MS } from '@/lib/age';
import { isEnterCommit } from '@/lib/isEnterCommit';
import { useStableCallback } from '@/lib/useStableCallback';
import { useStableItems } from '@/lib/useStableItems';
import { useTicker } from '@/lib/ticker';

const NO_CHARACTER_IDS: readonly number[] = [];
const NO_ACHIEVEMENTS: AchievementLookup = {
  partsOf: () => undefined,
  scoreOf: () => undefined,
};
const rowCharacterId = (row: CharacterRow) => row.character.characterId;

export function Characters() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const characters = useLiveQuery(() => db.characters.orderBy('characterId').toArray());
  const corporationNameById = usePublicInfo(
    useShallow((state) => {
      const names: Record<number, string> = {};
      for (const [id, entry] of Object.entries(state.byCharacterId)) {
        if (entry.corporationName) names[Number(id)] = entry.corporationName;
      }
      return names;
    })
  );
  const setActiveCharacter = useActiveCharacter((state) => state.setActiveCharacter);
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);

  const groupsValue = useOverviewGroups((state) => state.value);
  const groupsHydrated = useHydratedStore(useOverviewGroups);
  const setGroupsValue = useOverviewGroups((state) => state.setValue);

  const starred = useStarredCharacters((state) => state.value);
  const starredHydrated = useHydratedStore(useStarredCharacters);
  const setStarred = useStarredCharacters((state) => state.setValue);

  const density = useFontScale((state) => state.value);
  const setDensity = useFontScale((state) => state.setValue);

  const viewMode = useCharacterViewMode((state) => state.value);
  const setViewMode = useCharacterViewMode((state) => state.setValue);
  useHydratedStore(useCharacterViewMode);

  const visibleColumns = useVisibleCharacterColumns((state) => state.value);
  const setVisibleColumns = useVisibleCharacterColumns((state) => state.setValue);
  const visibleColumnsHydrated = useHydratedStore(useVisibleCharacterColumns);

  const columnsMigrated = useCharacterColumnsMigrated((state) => state.value);
  const columnsMigratedHydrated = useHydratedStore(useCharacterColumnsMigrated);
  const setColumnsMigrated = useCharacterColumnsMigrated((state) => state.setValue);

  const spExtractionEnabled = useSpExtractionMonitoringEnabled((state) => state.value);
  useHydratedStore(useSpExtractionMonitoringEnabled);
  const spExtractionThreshold = useSpExtractionThresholdSp((state) => state.value);
  useHydratedStore(useSpExtractionThresholdSp);
  const spFarm = useSpFarmCharacters((state) => state.value);
  const setSpFarm = useSpFarmCharacters((state) => state.setValue);
  const spFarmHydrated = useHydratedStore(useSpFarmCharacters);

  const extractionPrices = useExtractionPrices(spFarm);
  const alertCounts = useAlertCountsByCharacter();
  const notificationPrefs = useNotificationPreferences((state) => state.value);
  const notTrainingAlertEnabledFor = (characterId: number) =>
    isNotTrainingAlertEnabledFor(notificationPrefs, characterId);
  const timeZone = useTimeZone();

  const { rosterCore, attentionById, refreshingAll, refreshAll } = useRosterData();

  const {
    addingGroup,
    setAddingGroup,
    newGroupButton,
    newGroupName,
    setNewGroupName,
    shownGroups,
    pendingGroupDeletes,
    handleMoveToGroup,
    handleCreateGroup,
    cancelCreateGroup,
    handleRenameGroup,
    handleRemoveGroup,
    handleMoveGroup,
  } = useCharacterGroupActions(groupsValue, setGroupsValue);
  const [removingCharacter, setRemovingCharacter] = useState<RemoveTarget | null>(null);
  const [removeFailedName, setRemoveFailedName] = useState<string | null>(null);
  useEffect(() => {
    if (removeFailedName === null) return;
    const timer = setTimeout(() => setRemoveFailedName(null), 5000);
    return () => clearTimeout(timer);
  }, [removeFailedName]);
  const [customizingPermissions, setCustomizingPermissions] = useState(false);
  const [skillFarmOpen, setSkillFarmOpen] = useState(false);
  const afterMenu = useOpenAfterMenu();

  const whereabouts = useCharacterWhereabouts(
    useMemo(() => (characters ?? []).map((character) => character.characterId), [characters])
  );

  const netWorthById = useLatestNetWorth();
  const acceleratorById = useCharacterAccelerators();
  const detectedAcceleratorById = useDetectedAccelerators(
    visibleColumns.includes('accelerator')
      ? (characters ?? []).map((character) => character.characterId)
      : NO_CHARACTER_IDS
  );
  const corpColumnsShown =
    visibleColumns.includes('corpRoles') || visibleColumns.includes('corpAccess');
  const corpStandingById = useCharacterCorpStanding(
    corpColumnsShown
      ? (characters ?? []).map((character) => character.characterId)
      : NO_CHARACTER_IDS
  );
  const alertsGrants = useAlertsGrants();

  const isPhone = useIsPhone();
  const {
    search,
    sortKey,
    sortDirection,
    rosterFilter,
    setFilterParams,
    tableSort,
    setTableSort,
    noMatches,
    matchesFilters,
    sortStatsById,
    groupIdByCharacterId,
    charactersById,
    tableRows,
    ungroupedIds,
    corpOptions,
    groupFilterOptions,
    availableColumnIds,
    activeColumnIds,
  } = useCharactersView({
    phone: isPhone,
    characters,
    corporationNameById,
    rosterCore,
    attentionById,
    groups: shownGroups,
    starred,
    spFarm,
    alertCounts,
    notTrainingAlertEnabledFor,
    visibleColumns,
    spExtractionEnabled,
    whereabouts,
    netWorthById,
    acceleratorById,
    detectedAcceleratorById,
    corpStandingById,
    alertsGrants,
  });

  const achievements = useCharacterAchievements(
    useMemo(() => (characters ?? []).map((character) => character.characterId), [characters])
  );

  useCharactersHousekeeping({
    characters,
    groupsValue,
    groupsHydrated,
    setGroupsValue,
    starred,
    starredHydrated,
    setStarred,
    visibleColumns,
    visibleColumnsHydrated,
    setVisibleColumns,
    columnsMigrated,
    columnsMigratedHydrated,
    setColumnsMigrated,
  });

  async function select(characterId: number) {
    await setActiveCharacter(characterId);
    const from = (location.state as { from?: string } | null)?.from;
    const returnTo = returnPathAfterSwitch(from);
    if (returnTo !== null) navigate(returnTo);
  }

  function handleToggleColumn(id: CharacterColumnId) {
    const next = visibleColumns.includes(id)
      ? visibleColumns.filter((existing) => existing !== id)
      : [...visibleColumns, id];
    if (
      visibleAvailableColumns(next, spExtractionEnabled, shownGroups.length > 0, isSyncConfigured())
        .length === 0
    )
      return;
    void setVisibleColumns(next);
  }

  async function handleToggleSpFarm(characterId: number) {
    await setSpFarm(withToggledSpFarm(spFarm, characterId));
  }

  async function handleToggleStar(characterId: number) {
    await setStarred(withToggledStar(starred, characterId));
  }

  function requestRemoveCharacter(characterId: number, name: string) {
    setRemovingCharacter({ id: characterId, name });
  }

  const onSelect = useStableCallback((id: number) => void select(id));
  const onToggleStar = useStableCallback((id: number) => void handleToggleStar(id));
  const onToggleSpFarm = useStableCallback((id: number) => void handleToggleSpFarm(id));
  const onMoveToGroup = useStableCallback(
    (id: number, groupId: string | null) => void handleMoveToGroup(id, groupId)
  );
  const onRemove = useStableCallback(requestRemoveCharacter);
  const stableRows = useStableItems(tableRows, rowCharacterId);

  const now = useTicker(MINUTE_MS);
  const columnAchievements = visibleColumns.includes('achievement')
    ? achievements
    : NO_ACHIEVEMENTS;
  const columnsById = useMemo(
    () =>
      buildColumns(
        t,
        spExtractionThreshold,
        extractionPrices.netById,
        onToggleStar,
        onToggleSpFarm,
        timeZone,
        shownGroups,
        onMoveToGroup,
        columnAchievements,
        now,
        isPhone
      ),
    [
      t,
      spExtractionThreshold,
      extractionPrices.netById,
      onToggleStar,
      onToggleSpFarm,
      timeZone,
      shownGroups,
      onMoveToGroup,
      columnAchievements,
      now,
      isPhone,
    ]
  );
  const columnKey = activeColumnIds.join();
  const tableColumns = useMemo(
    () => (columnKey ? columnKey.split(',').map((id) => columnsById[id as CharacterColumnId]) : []),
    [columnKey, columnsById]
  );

  const groupList = shownGroups;
  const csvColumns = useMemo(
    () =>
      charactersCsvColumns(t, {
        groupNameById: new Map(groupList.map((group) => [group.id, group.name])),
        spExtractionEnabled,
        spExtractionThresholdSp: spExtractionThreshold,
        extractionNetById: extractionPrices.netById,
        achievements,
        lastSynced: (row) => characterLastSynced(row.stats, row.queue),
        corpColumns: corpColumnsShown,
        alertsWhenClosedColumn: isSyncConfigured(),
      }),
    [
      t,
      groupList,
      spExtractionEnabled,
      spExtractionThreshold,
      extractionPrices.netById,
      achievements,
      corpColumnsShown,
    ]
  );
  const charactersExport = useTableExport({
    surface: 'characters',
    rows: tableRows,
    columns: csvColumns,
  });

  const readyLots = tableRows.flatMap((row) =>
    row.spFarm &&
    row.totalSp !== undefined &&
    isSpExtractionReady(row.totalSp, spExtractionThreshold)
      ? [
          {
            net: extractionPrices.netById.get(row.character.characterId) ?? null,
            count: extractorCount(row.totalSp),
          },
        ]
      : []
  );
  const readyTotals = readyExtractionTotals(readyLots);
  const eachNet = (low: number, high: number) => {
    const [from, to] = [formatIskCompact(low), formatIskCompact(high)];
    return from === to ? from : t('characters.extractionRange', { low: from, high: to });
  };
  const extractionSummary =
    spExtractionEnabled &&
    spFarmHydrated &&
    spFarm.length === 0 &&
    activeColumnIds.includes('spReady')
      ? t('characters.spFarmHint')
      : !spExtractionEnabled || !extractionPrices.loaded || readyLots.length === 0
        ? null
        : readyTotals === null
          ? t('characters.extractionUnpriced', { hub: extractionPrices.hubName })
          : t('characters.extractionTotal', {
              isk: formatIskCompact(readyTotals.total),
              each: eachNet(readyTotals.low, readyTotals.high),
              hub: extractionPrices.hubName,
            });

  if (!characters) {
    return <Spinner block="page" label={t('common.loading')} />;
  }

  return (
    <div className="mx-auto max-w-page space-y-4">
      <PageHeader
        title={t('characters.title')}
        actions={
          <>
            {characters.length > 0 && (
              <IconButton
                label={refreshingAll ? t('characters.refreshingAll') : t('characters.refreshAll')}
                tooltip={`${t('characters.refreshAll')}. ${t('characters.refreshAllHint')}`}
                icon={refreshingAll ? <Spinner size="sm" /> : <Icon.Refresh />}
                onClick={() => void refreshAll()}
                aria-disabled={refreshingAll || undefined}
                className="aria-disabled:cursor-default aria-disabled:opacity-40"
              />
            )}
            <div className="flex">
              <NeedsConnection tooltip={t('characters.add')}>
                <Button
                  variant="primary"
                  size="md"
                  className="rounded-r-none"
                  aria-label={t('characters.add')}
                  onClick={() => void beginAddCharacterLogin('characters')}
                >
                  <Icon.AddCharacter />
                  <span className="hidden sm:inline">{t('characters.addLabel')}</span>
                </Button>
              </NeedsConnection>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SplitButtonChevron label={t('characters.addMenuLabel')} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setCustomizingPermissions(true)}>
                    {t('characters.addWithPermissions')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </>
        }
      />

      <NeedsLoginNotice />

      {characters.length === 0 ? (
        <EmptyState title={t('characters.emptyTitle')} hint={t('characters.emptyHint')} />
      ) : (
        <>
          <FilterBar
            value={rosterFilter}
            onChange={(next) =>
              setFilterParams({
                sort: next.sortKey,
                dir: next.sortDirection,
                queue: next.queue,
                corp: next.corp,
                group: next.group,
                starred: next.starredOnly,
                alerts: next.alertsOnly,
              })
            }
            active={activeRosterFilters(rosterFilter, t, groupFilterOptions)}
            search={
              <SearchInput
                value={search}
                onChange={(e) => setFilterParams({ q: e.target.value })}
                placeholder={t('characters.searchPlaceholder')}
                className="min-w-36 flex-1"
              />
            }
            actions={
              <>
                {viewMode === 'table' && (
                  <ColumnPickerMenu
                    available={availableColumnIds}
                    visible={activeColumnIds}
                    columnsById={columnsById}
                    onToggle={handleToggleColumn}
                    buttonLabel={t('characters.columnsButton')}
                    menuTitle={t('characters.columnsMenuTitle')}
                  />
                )}
                <TableActionsMenu
                  name={t('characters.title')}
                  tableExport={charactersExport}
                  size="md"
                />
                <HeaderMoreMenu onCloseAutoFocus={afterMenu.onCloseAutoFocus}>
                  <DropdownMenuItem
                    onSelect={() =>
                      afterMenu.run(() => setSkillFarmOpen(true), { keepFocus: true })
                    }
                  >
                    {t('skillFarm.title')}
                  </DropdownMenuItem>
                </HeaderMoreMenu>
              </>
            }
          >
            {(draft, setDraft) => (
              <CharactersFilterFields
                draft={draft}
                setDraft={setDraft}
                corpOptions={corpOptions}
                hasGroups={shownGroups.length > 0}
                groupFilterOptions={groupFilterOptions}
              />
            )}
          </FilterBar>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {addingGroup ? (
                <TextInput
                  autoFocus
                  size="sm"
                  value={newGroupName}
                  aria-label={t('characters.newGroupName')}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  onKeyDown={(e) => {
                    if (isEnterCommit(e)) {
                      e.preventDefault();
                      void handleCreateGroup(true);
                    }
                    if (e.key === 'Escape') {
                      cancelCreateGroup();
                    }
                  }}
                  onBlur={() => void handleCreateGroup(false)}
                  className="w-40"
                />
              ) : (
                <Button ref={newGroupButton} size="sm" onClick={() => setAddingGroup(true)}>
                  {t('characters.newGroup')}
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={String(density)}
                onValueChange={(value) => void setDensity(Number(value) as FontScale)}
              >
                <SelectTrigger
                  size="sm"
                  aria-label={t('settings.fontScaleLabel')}
                  className="w-auto sm:w-36"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FONT_SCALE_STEPS.map((step) => (
                    <SelectItem key={step} value={String(step)}>
                      {t(FONT_SCALE_LABEL_KEYS[step])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div role="group" aria-label={t('characters.viewModeLabel')} className="flex gap-2">
                <IconButton
                  size="sm"
                  icon={<Icon.CardsView />}
                  label={t('characters.viewCards')}
                  pressed={viewMode === 'card'}
                  onClick={() => void setViewMode('card')}
                />
                <IconButton
                  size="sm"
                  icon={<Icon.TableView />}
                  label={t('characters.viewTable')}
                  pressed={viewMode === 'table'}
                  onClick={() => void setViewMode('table')}
                />
              </div>
            </div>
          </div>

          <SkillFarmModal open={skillFarmOpen} onClose={() => setSkillFarmOpen(false)} />

          {noMatches ? (
            <EmptyState title={t('characters.noSearchMatches')} />
          ) : viewMode === 'table' ? (
            <CharactersTableView
              rows={stableRows}
              columns={tableColumns}
              extractionSummary={extractionSummary}
              spExtractionEnabled={spExtractionEnabled}
              onToggleSpFarm={onToggleSpFarm}
              onToggleStarred={onToggleStar}
              groups={shownGroups}
              onMoveToGroup={onMoveToGroup}
              tableProps={charactersExport.tableProps}
              sort={tableSort}
              onSortChange={setTableSort}
              onSelect={onSelect}
              onRemove={onRemove}
            />
          ) : (
            <CharactersCardView
              achievements={achievements}
              groups={shownGroups}
              ungroupedIds={ungroupedIds}
              charactersById={charactersById}
              rosterCore={rosterCore}
              alertCounts={alertCounts}
              groupIdByCharacterId={groupIdByCharacterId}
              starred={starred}
              activeCharacterId={activeCharacterId}
              sortKey={sortKey}
              sortDirection={sortDirection}
              sortStatsById={sortStatsById}
              matchesFilters={matchesFilters}
              notTrainingAlertEnabledFor={notTrainingAlertEnabledFor}
              onSelect={onSelect}
              onToggleStar={onToggleStar}
              onMoveToGroup={onMoveToGroup}
              onRemove={onRemove}
              onRenameGroup={(id, name) => void handleRenameGroup(id, name)}
              onRemoveGroup={handleRemoveGroup}
              onMoveGroup={(index, direction) => void handleMoveGroup(index, direction)}
            />
          )}
        </>
      )}

      {removeFailedName !== null && (
        <Toast message={t('characters.removeFailed', { name: removeFailedName })} tone="danger" />
      )}

      <RemoveCharacterDialog
        target={removingCharacter}
        onClose={() => setRemovingCharacter(null)}
        onFailed={setRemoveFailedName}
      />

      <ToastStack {...pendingGroupDeletes.toast} />

      <CustomizePermissionsDialog
        open={customizingPermissions}
        onClose={() => setCustomizingPermissions(false)}
        title={t('characters.customizePermissionsTitle')}
      />
    </div>
  );
}
