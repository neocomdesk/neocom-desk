import { useCallback, useMemo, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/ui';
import type { DataTableColumn, DataTableSort } from '@/components/ui/DataTable';
import type { useTableExport } from '@/components/ui/useTableExport';
import type { CharacterColumnId } from '@/features/character/characterColumns';
import { CharacterRowContextMenu } from '@/features/character/CharacterRowContextMenu';
import type { CharacterGroup } from '@/features/character/groups';
import { useIsPhone } from '@/lib/useIsPhone';
import type { CharacterRow } from '@/features/character/charactersTableColumns';

const JOBS_COLUMNS: readonly CharacterColumnId[] = [
  'openJobsManufacturing',
  'openJobsScience',
  'openJobsReaction',
  'pi',
];

const STATUS_COLUMNS: readonly CharacterColumnId[] = [
  'training',
  'alerts',
  'alertsWhenClosed',
  'wallet',
  'netWorth',
  'lastSynced',
  'accelerator',
  'spTotal',
  'spReady',
];

export function CharactersTableView({
  rows,
  columns,
  extractionSummary,
  tableProps,
  sort,
  onSortChange,
  onSelect,
  onRemove,
  spExtractionEnabled,
  onToggleSpFarm,
  onToggleStarred,
  groups,
  onMoveToGroup,
}: {
  rows: readonly CharacterRow[];
  columns: DataTableColumn<CharacterRow>[];
  extractionSummary: string | null;
  tableProps: ReturnType<typeof useTableExport<CharacterRow>>['tableProps'];
  sort: DataTableSort | null;
  onSortChange: (next: DataTableSort) => void;
  onSelect: (characterId: number) => void;
  onRemove: (characterId: number, name: string) => void;
  spExtractionEnabled: boolean;
  onToggleSpFarm: (characterId: number) => void;
  onToggleStarred: (characterId: number) => void;
  groups: readonly CharacterGroup[];
  onMoveToGroup: (characterId: number, groupId: string | null) => void;
}) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const phoneColumnGroups = useMemo(
    () => [
      { id: 'jobs', label: t('characters.columnGroup.jobs'), columnIds: JOBS_COLUMNS },
      { id: 'status', label: t('characters.columnGroup.status'), columnIds: STATUS_COLUMNS },
      { id: 'all', label: t('characters.columnGroup.all') },
    ],
    [t]
  );
  const rowContextMenu = useCallback(
    (row: CharacterRow, tr: ReactElement) => (
      <CharacterRowContextMenu
        characterId={row.character.characterId}
        name={row.character.name}
        spFarm={spExtractionEnabled ? row.spFarm : undefined}
        onToggleSpFarm={() => onToggleSpFarm(row.character.characterId)}
        onRemove={() => onRemove(row.character.characterId, row.character.name)}
        starChoice={
          isPhone
            ? { starred: row.starred, onToggle: () => onToggleStarred(row.character.characterId) }
            : undefined
        }
        groupChoice={
          isPhone && groups.length > 0
            ? {
                groups,
                groupId: row.groupId,
                onMoveToGroup: (groupId) => onMoveToGroup(row.character.characterId, groupId),
              }
            : undefined
        }
      >
        {tr}
      </CharacterRowContextMenu>
    ),
    [spExtractionEnabled, onToggleSpFarm, onToggleStarred, onRemove, isPhone, groups, onMoveToGroup]
  );
  return (
    <div className="overflow-x-auto">
      {extractionSummary && (
        <p className="mb-2 text-[0.6875rem] text-text-dim">{extractionSummary}</p>
      )}
      <DataTable
        {...tableProps}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.character.characterId}
        label={t('characters.title')}
        responsive="table"
        phoneColumnGroups={phoneColumnGroups}
        sort={sort}
        onSortChange={onSortChange}
        onRowClick={(row) => onSelect(row.character.characterId)}
        rowMoreActions={!isPhone}
        rowContextMenu={rowContextMenu}
      />
    </div>
  );
}
