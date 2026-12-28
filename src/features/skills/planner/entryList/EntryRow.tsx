import { memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  DisabledMenuItem,
  MenuItem,
  MenuSeparator,
  RowActionsMenu,
  RowMoreActions,
  useOpenAfterMenu,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { MilestoneStatus } from '@/engine/skills/skillPlanMilestones';
import type { PlanEntry, PlanPriority } from '@/engine/types';
import { formatCountdown } from '@/lib/duration';
import { useTimeZone } from '@/lib/timeFormat';
import { SkillLink } from '@/features/entities';
import { doneByText } from '../doneBy';
import type { AttributePair } from '../attributePairBands';
import type { ColumnVisibility } from '../columnPreference';
import type { MergedRow, PinnedInProgressEntry } from '../queueRows';
import type { SkillLevels } from '../planEditor/useSkillLevels';
import { romanLevel } from '@/engine/projection';
import { AttributePairBadge, MetaTimes, PriorityPill, TimeCell } from './cells';
import { AlphaCapMark, BoosterMark, MilestoneMark } from './marks';
import { TrainUpToItems } from './TrainUpToItems';
import { useFitGoalLocation } from './useFitGoalLocation';
import { GRIP_BUTTON, META_LINE, NAME_CELL, useRowSortable } from './rowChrome';

interface EntryRowProps {
  row: Extract<MergedRow, { kind: 'entry' }>;
  milestones: readonly MilestoneStatus[];
  blockedReason: string | undefined;
  name: string;
  attributes: AttributePair | undefined;
  trained: boolean;
  boostedSteps: ReadonlySet<number> | undefined;
  alphaCappedSteps: ReadonlySet<number> | undefined;
  startDate: Date | undefined;
  columns: ColumnVisibility;
  isDesktop: boolean;
  reducedMotion: boolean;
  levels?: SkillLevels;
  onRemove: (entries: readonly PlanEntry[]) => void;
  onStageSkillDetail: (skillTypeID: number) => void;
  onSetPriority: (skillTypeID: number, priority: PlanPriority) => void;
  pinnedInProgress: PinnedInProgressEntry | null | undefined;
  onAddMilestone: (skillTypeID: number, targetLevel: number) => void;
  onRenameMilestone: (milestoneId: string) => void;
  onRemoveMilestone: (milestoneId: string) => void;
}

export const EntryRow = memo(function EntryRow({
  row,
  milestones,
  blockedReason,
  name,
  attributes,
  trained,
  boostedSteps,
  alphaCappedSteps,
  startDate,
  columns,
  isDesktop,
  reducedMotion,
  levels,
  onRemove,
  onStageSkillDetail,
  onSetPriority,
  pinnedInProgress,
  onAddMilestone,
  onRenameMilestone,
  onRemoveMilestone,
}: EntryRowProps) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const { id, entry, cumulativeSeconds, stepIndices } = row;
  const { setNodeRef, style, handleProps, isDragging } = useRowSortable(id, reducedMotion);
  const menu = useOpenAfterMenu();
  const navigate = useNavigate();
  const milestoneStatus = milestones[milestones.length - 1];
  const fitLocation = useFitGoalLocation(milestoneStatus?.milestone.fittingId);
  const takesSeconds = pinnedInProgress?.id === id ? pinnedInProgress.seconds : row.seconds;
  const boosted = stepIndices.some((i) => boostedSteps?.has(i) ?? false);
  const alphaCapped = stepIndices.some((i) => alphaCappedSteps?.has(i) ?? false);
  const doneBy = trained
    ? t('plans.csvStatusTrained')
    : doneByText(cumulativeSeconds, startDate, timeZone);
  const levelText = romanLevel(entry.targetLevel);
  const rowLabel = `${name} ${levelText}`;
  const milestoneMarks = milestones.map((status) => (
    <MilestoneMark key={status.milestone.id} status={status} />
  ));

  const dragHandle = (
    <button
      type="button"
      {...handleProps}
      aria-label={t('plans.reorderEntry', { name: rowLabel })}
      className={GRIP_BUTTON}
    >
      <Icon.DragHandle />
    </button>
  );

  const nameSpan = (
    <span className={NAME_CELL}>
      <SkillLink
        typeId={entry.skillTypeID}
        onClick={() => onStageSkillDetail(entry.skillTypeID)}
        className="truncate lg:scroll-mt-40"
      >
        {name}
      </SkillLink>{' '}
      <span className="shrink-0">
        <span>{levelText}</span>
        {boosted && <BoosterMark />}
        {alphaCapped && <AlphaCapMark />}
      </span>
      {isDesktop && milestoneMarks}
    </span>
  );

  const attributeBadge =
    columns.attributePair && attributes ? (
      <AttributePairBadge primary={attributes.primary} secondary={attributes.secondary} />
    ) : null;

  const priorityControl = columns.priority ? (
    <PriorityPill
      skillTypeID={entry.skillTypeID}
      name={rowLabel}
      priority={entry.priority ?? 'normal'}
      onSetPriority={onSetPriority}
      touchTarget={!isDesktop}
    />
  ) : null;

  const rowMenuItems = (
    <>
      {levels && <TrainUpToItems skillTypeID={entry.skillTypeID} levels={levels} />}
      {milestoneStatus && (
        <>
          {milestoneStatus.milestone.fittingId === undefined && (
            <MenuItem
              onSelect={() => menu.run(() => onRenameMilestone(milestoneStatus.milestone.id))}
            >
              {t('plans.milestone.rename')}
            </MenuItem>
          )}
          {fitLocation && (
            <MenuItem onSelect={() => void navigate(fitLocation)}>
              {t('plans.milestone.openFitting')}
            </MenuItem>
          )}
          <MenuItem onSelect={() => onRemoveMilestone(milestoneStatus.milestone.id)}>
            {t('plans.milestone.remove')}
          </MenuItem>
        </>
      )}
      {milestoneStatus?.milestone.level !== entry.targetLevel && (
        <MenuItem
          onSelect={() => menu.run(() => onAddMilestone(entry.skillTypeID, entry.targetLevel))}
        >
          {t('plans.milestone.add')}
        </MenuItem>
      )}
      <MenuSeparator />
      {blockedReason ? (
        <DisabledMenuItem reason={blockedReason}>
          {t('plans.removeEntry', { name: rowLabel })}
        </DisabledMenuItem>
      ) : (
        <MenuItem className="text-danger" onSelect={() => menu.run(() => onRemove([entry]))}>
          {t('plans.removeEntry', { name: rowLabel })}
        </MenuItem>
      )}
    </>
  );

  const metaLine =
    attributeBadge ||
    priorityControl ||
    columns.perLevelTime ||
    columns.cumulativeTime ||
    milestones.length > 0 ? (
      <div className={META_LINE}>
        {attributeBadge}
        {priorityControl}
        <MetaTimes
          takes={columns.perLevelTime ? formatCountdown(takesSeconds) : undefined}
          doneBy={columns.cumulativeTime ? doneBy : undefined}
        />
        {milestoneMarks}
      </div>
    ) : null;

  return (
    <li
      data-plan-members={id}
      id={`plan-entry-${id}`}
      ref={setNodeRef}
      style={style}
      className={`border-b border-line px-2 py-1 text-xs last:border-b-0 ${
        isDragging ? 'bg-panel-2' : ''
      }`}
    >
      <RowActionsMenu name={rowLabel} items={rowMenuItems} onCloseAutoFocus={menu.onCloseAutoFocus}>
        <div className="flex items-center justify-between gap-2">
          {dragHandle}
          {isDesktop ? (
            <>
              {nameSpan}
              {attributeBadge}
              {priorityControl}
              {columns.perLevelTime && (
                <TimeCell
                  value={formatCountdown(takesSeconds)}
                  dim
                  label={t('plans.columnTakes')}
                />
              )}
              {columns.cumulativeTime && (
                <TimeCell value={doneBy} dim={trained} label={t('plans.columnDoneBy')} />
              )}
            </>
          ) : (
            <div className="min-w-0 flex-1">
              {nameSpan}
              {metaLine}
            </div>
          )}
          <RowMoreActions className="lg:scroll-mt-40" />
        </div>
      </RowActionsMenu>
    </li>
  );
});
