import { useTranslation } from 'react-i18next';
import {
  FilterBar,
  FilterChip,
  FilterField,
  IskInput,
  SearchInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { useIsNarrow } from '@/lib/useIsNarrow';
import { AssetCategoryPicker, BlueprintKindSelect } from './AssetCategoryPicker';
import { pickIsAll } from './assetCategoryFilter';
import type { LevelSortColumn } from './assetLevelSort';
import type { AssetSortColumn } from './assetSortPreference';
import type { AssetsData } from './useAssetsData';
import type { AssetsRows } from './useAssetsRows';

export function AssetsFilterRow({
  assetsData,
  assetsRows,
}: {
  assetsData: AssetsData;
  assetsRows: AssetsRows;
}) {
  const { t } = useTranslation();
  const isNarrow = useIsNarrow();
  const {
    search,
    setSearch,
    setView,
    readyView,
    minValueInput,
    flatModeActive,
    categoryIndex,
    pickerIndex,
    categoryPick,
    blueprintKind,
    showBlueprintSelect,
    filterValue,
    activeFilters,
    crossCharacterPending,
    activeCrossCharacterData,
  } = assetsData;
  const {
    searchRef,
    searchSort,
    sortSearchBy,
    searchTable,
    rows,
    pathStationId,
    levelSort,
    toggleLevelSort,
  } = assetsRows;

  const category = categoryIndex && pickerIndex && (
    <FilterField label={t('assets.category.label')}>
      <AssetCategoryPicker
        index={categoryIndex}
        visibleIndex={pickerIndex}
        pick={categoryPick}
        active={!pickIsAll(categoryPick)}
        onChange={(cat) => setView({ cat })}
      />
    </FilterField>
  );

  const blueprints = showBlueprintSelect && (
    <FilterField label={t('assets.blueprints.label')}>
      <BlueprintKindSelect
        value={blueprintKind}
        active={blueprintKind !== 'any'}
        onChange={(bp) => setView({ bp })}
      />
    </FilterField>
  );

  const minValue = (
    <FilterField label={t('assets.minValue.label')}>
      <IskInput
        value={minValueInput}
        onChange={(min) => setView({ min })}
        placeholder={t('assets.minValue.placeholder')}
        aria-label={t('assets.minValue.label')}
        className="w-full md:w-28"
      />
    </FilterField>
  );

  const sort = flatModeActive && !searchTable && (
    <FilterField label={t('assets.sort.label')}>
      <Select
        value={searchSort.columnId}
        onValueChange={(value) => {
          if (value !== searchSort.columnId) sortSearchBy(value as AssetSortColumn);
        }}
      >
        <SelectTrigger aria-label={t('assets.sort.label')} className="w-full md:w-32">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="jumps">{t('assets.myShips.columns.jumps')}</SelectItem>
          <SelectItem value="name">{t('assets.sort.name')}</SelectItem>
          <SelectItem value="location">{t('assets.myShips.columns.location')}</SelectItem>
          <SelectItem value="security">{t('assets.myShips.columns.security')}</SelectItem>
          <SelectItem value="value">{t('assets.sort.value')}</SelectItem>
          <SelectItem value="vs90d">{t('assets.sort.vs90d')}</SelectItem>
          <SelectItem value="quantity">{t('assets.sort.quantity')}</SelectItem>
          <SelectItem value="volume">{t('assets.sort.volume')}</SelectItem>
          {activeCrossCharacterData && (
            <SelectItem value="character">{t('assets.myShips.columns.character')}</SelectItem>
          )}
        </SelectContent>
      </Select>
    </FilterField>
  );

  const levelSortPicker = pathStationId !== null && !flatModeActive && (
    <FilterField label={t('assets.sort.label')}>
      <Select
        value={levelSort?.columnId ?? ''}
        onValueChange={(value) => {
          if (value !== levelSort?.columnId) toggleLevelSort(value as LevelSortColumn);
        }}
      >
        <SelectTrigger aria-label={t('assets.sort.label')} className="w-full md:w-32">
          <SelectValue placeholder={t('assets.sort.label')} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="name">{t('assets.sort.name')}</SelectItem>
          <SelectItem value="value">{t('assets.sort.value')}</SelectItem>
          <SelectItem value="vs90d">{t('assets.sort.vs90d')}</SelectItem>
          <SelectItem value="quantity">{t('assets.sort.quantity')}</SelectItem>
          <SelectItem value="volume">{t('assets.sort.volume')}</SelectItem>
        </SelectContent>
      </Select>
    </FilterField>
  );

  const searchBox = (
    <SearchInput
      ref={searchRef}
      className="min-w-32 flex-1 md:min-w-48"
      value={search}
      onChange={(e) => setSearch(e.target.value)}
      placeholder={t('assets.searchPlaceholder')}
    />
  );

  return (
    <FilterBar
      value={filterValue}
      onChange={(next) => setView({ cat: next.cat, bp: next.bp, min: next.min })}
      search={searchBox}
      inline={() => (
        <>
          {category}
          {blueprints}
        </>
      )}
      actions={
        <>
          <FilterChip
            size="md"
            label={t('assets.ready.chip')}
            tooltip={t('assets.ready.tooltip')}
            selected={readyView}
            onToggle={() => setView({ ready: !readyView })}
          />
          {!isNarrow && sort}
        </>
      }
      active={activeFilters}
      resultCount={flatModeActive && !crossCharacterPending ? rows.length : undefined}
      title={t('assets.filters.title')}
    >
      {(_value, _onChange, surface) => (
        <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
          {surface === 'sheet' && category}
          {surface === 'sheet' && blueprints}
          {minValue}
          {isNarrow && sort}
          {isNarrow && levelSortPicker}
        </div>
      )}
    </FilterBar>
  );
}
