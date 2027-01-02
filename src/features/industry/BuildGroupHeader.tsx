import { selectedRowClassName, touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDroppable } from '@dnd-kit/core';
import {
  Caret,
  IconButton,
  isRowOwnEvent,
  MenuItem,
  RowActionsMenu,
  RowMoreActions,
  Tooltip,
  Checkbox,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { rowStateClassName } from './planRowStyles';
import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { useLiftAfterHoldGuard } from '@/components/ui/liftAfterHold';
import { RowTappableContext } from '@/components/ui/tooltipHold';
import type { BuildGroup } from './buildGroups';
import { groupDropId } from './groupDrop';
import type { PlanRollupStats } from './BuildPlanList';
import { MoneyCell, ProfitCell, VerdictTag } from './BuildPlanCells';
import { planColumnClassName as col } from './planColumns';
import { PlanCell } from './PlanCell';
import { DROP_INTO_CLASS } from './buildPlanDnd';
import { RenameField, CheckboxSpacer } from './BuildPlanRow';

export function GroupHeader({
  group,
  expanded,
  active,
  dropActive,
  compareMode,
  membersSelected,
  onToggle,
  onSelect,
  onRename,
  onDelete,
  onToggleAllMembers,
  stats,
}: {
  group: BuildGroup;
  expanded: boolean;
  active: boolean;
  dropActive: boolean;
  compareMode: boolean;
  membersSelected: 'all' | 'some' | 'none' | null;
  onToggle: () => void;
  onSelect: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  onToggleAllMembers: (selected: boolean) => void;
  stats: PlanRollupStats | undefined;
}) {
  const { t } = useTranslation();
  const [renaming, setRenaming] = useState(false);
  const guard = useLiftAfterHoldGuard();
  const { setNodeRef } = useDroppable({ id: groupDropId(group.id) });

  const startRename = () => setTimeout(() => setRenaming(true), 0);
  const items = (
    <>
      <MenuItem onSelect={startRename}>{t('industry.rename')}</MenuItem>
      <MenuItem className="text-danger" onSelect={onDelete}>
        {t('industry.deleteGroupMenu')}
      </MenuItem>
    </>
  );

  return (
    <RowActionsMenu name={group.name} items={items} openHref={`/industry/groups/${group.id}`}>
      <li
        ref={setNodeRef}
        aria-current={active ? 'true' : undefined}
        {...guard.handlers}
        onClick={(event) => {
          if (guard.swallowClick(event)) return;
          if (isRowOwnEvent(event)) onSelect();
        }}
        className={`flex cursor-pointer items-center gap-2 border-b border-line px-2 py-1.5 text-xs ${rowStateClassName(active, dropActive)} ${
          active ? selectedRowClassName : ''
        } ${dropActive ? DROP_INTO_CLASS : ''}`}
      >
        <RowTappableContext.Provider value>
          {compareMode && membersSelected === null && <CheckboxSpacer />}
          {compareMode && membersSelected !== null && (
            <label className={touchCheckboxLabelClassName}>
              <Checkbox
                checked={membersSelected === 'all'}
                ref={(el) => {
                  if (el) el.indeterminate = membersSelected === 'some';
                }}
                onChange={() => onToggleAllMembers(membersSelected !== 'all')}
                aria-label={t('industry.selectGroupMembers', { name: group.name })}
              />
            </label>
          )}
          <IconButton
            size="sm"
            variant="plain"
            icon={<Caret expanded={expanded} />}
            label={t('industry.toggleGroup', { name: group.name })}
            aria-expanded={expanded}
            onClick={onToggle}
          />
          <span aria-hidden="true" className="flex w-6 shrink-0 justify-center text-text-faint">
            <Icon.BuildGroup />
          </span>
          {renaming ? (
            <RenameField
              value={group.name}
              label={t('industry.renameGroup')}
              onRename={onRename}
              onDone={() => setRenaming(false)}
            />
          ) : (
            <span className="flex min-w-0 flex-1 flex-col items-start">
              <Tooltip content={group.name}>
                <button
                  type="button"
                  onClick={(event) => {
                    if (!guard.swallowClick(event)) onSelect();
                  }}
                  onDoubleClick={() => setRenaming(true)}
                  className={entityLinkClassName(
                    'dt-primary min-w-0 truncate text-left font-semibold'
                  )}
                >
                  {group.name}
                </button>
              </Tooltip>
              {stats && !stats.loading && stats.verdict !== 'unknown' && (
                <span className="mt-0.5 flex sm:hidden">
                  <VerdictTag
                    verdict={stats.verdict}
                    buildCost={stats.buildCost}
                    buyCost={stats.buyCost}
                  />
                </span>
              )}
            </span>
          )}
          <span className={col.job} aria-hidden="true" />
          <span className={col.runs} aria-hidden="true" />
          <PlanCell
            column="cost"
            label={t('industry.costColumn')}
            loading={stats?.loading}
            className="tabular-nums"
          >
            <MoneyCell value={stats?.buildCost ?? null} />
          </PlanCell>
          <PlanCell
            column="sells"
            label={t('industry.sellsColumn')}
            loading={stats?.loading}
            className="tabular-nums"
          >
            <MoneyCell value={stats?.buyCost ?? null} />
          </PlanCell>
          <PlanCell column="profit" label={t('industry.profitColumn')} loading={stats?.loading}>
            <ProfitCell profit={stats?.profit ?? null} />
          </PlanCell>
          <span className={col.iskPerHour} aria-hidden="true" />
          <span className={col.margin} aria-hidden="true" />
          <PlanCell column="call" label={t('industry.callColumn')} loading={stats?.loading}>
            <VerdictTag
              verdict={stats?.verdict ?? 'unknown'}
              buildCost={stats?.buildCost}
              buyCost={stats?.buyCost}
            />
          </PlanCell>
          {renaming ? (
            <span className="w-9 shrink-0 md:w-7" aria-hidden="true" />
          ) : (
            <RowMoreActions />
          )}
        </RowTappableContext.Provider>
      </li>
    </RowActionsMenu>
  );
}
