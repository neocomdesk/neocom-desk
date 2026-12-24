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
import { levelRange } from '../rowAnnouncer';
import { AttributePairBadge, MetaValue, PriorityPill, TimeCell } from './cells';
import { AlphaCapMark, BoosterMark, MilestoneMark } from './marks';
import { pressRow } from './pressRow';
import { RunCaret } from './RunCaret';
import { TrainUpToItems } from './TrainUpToItems';
import { useFitGoalLocation } from './useFitGoalLocation';
import { GRIP_BUTTON, NAME_CELL, useRowSortable } from './rowChrome';

interface EntryRowProps {
  id: string;
  members: readonly Extract<MergedRow, { kind: 'entry' }>[];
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
  continuation: boolean;
  expanded: boolean | undefined;
  onToggle: (memberIds: readonly string[]) => void;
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
  id,
  members,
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
  continuation,
  expanded,
  onToggle,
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
  const memberIds = members.map((m) => m.id);
  const membersAttr = memberIds.join(' ');
  const { setNodeRef, style, handleProps, isDragging } = useRowSortable(
    id,
    reducedMotion,
    membersAttr
  );
  const menu = useOpenAfterMenu();
  const navigate = useNavigate();
  const { entry, cumulativeSeconds } = members[members.length - 1];
  const milestoneStatus = milestones[milestones.length - 1];
  const fitLocation = useFitGoalLocation(milestoneStatus?.milestone.fittingId);
  const stepIndices = members.flatMap((m) => m.stepIndices);
  const takesSeconds = members.reduce(
    (total, m) => total + (pinnedInProgress?.id === m.id ? pinnedInProgress.seconds : m.seconds),
    0
  );
  const boosted = stepIndices.some((i) => boostedSteps?.has(i) ?? false);
  const alphaCapped = stepIndices.some((i) => alphaCappedSteps?.has(i) ?? false);
  const doneBy = trained
    ? t('plans.csvStatusTrained')
    : doneByText(cumulativeSeconds, startDate, timeZone);
  const levelText = levelRange(members[0].entry.targetLevel, entry.targetLevel);
  const rowLabel = `${name} ${levelText}`;
  const milestoneMarks = milestones.map((status) => (
    <MilestoneMark key={status.milestone.id} status={status} />
  ));
  const toggle = () => onToggle(memberIds);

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

  const nameSpan = continuation ? (
    <span className={NAME_CELL}>
      <span className="sr-only">{name} </span>
      <span className="shrink-0">
        <span>{levelText}</span>
        {boosted && <BoosterMark />}
        {alphaCapped && <AlphaCapMark />}
      </span>
      {isDesktop && milestoneMarks}
    </span>
  ) : (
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
    columns.attributePair && attributes && !continuation ? (
      <AttributePairBadge primary={attributes.primary} secondary={attributes.secondary} />
    ) : null;

  const priorityControl =
    columns.priority && !continuation ? (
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
        <MenuItem
          className="text-danger"
          onSelect={() => menu.run(() => onRemove(members.map((m) => m.entry)))}
        >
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
      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-12 text-[0.6875rem] text-text-dim">
        {attributeBadge}
        {priorityControl}
        {columns.perLevelTime && (
          <MetaValue label={t('plans.columnTakes')} value={formatCountdown(takesSeconds)} />
        )}
        {columns.cumulativeTime &&
          (trained ? (
            <span className="whitespace-nowrap">{doneBy}</span>
          ) : (
            <MetaValue label={t('plans.columnDoneBy')} value={doneBy} />
          ))}
        {milestoneMarks}
      </div>
    ) : null;

  const caret = <RunCaret name={rowLabel} expanded={expanded} onToggle={toggle} />;

  return (
    <li
      data-plan-members={membersAttr}
      id={`plan-entry-${id}`}
      ref={setNodeRef}
      style={style}
      className={`border-b border-line px-2 py-1.5 text-xs last:border-b-0 ${
        continuation ? 'ml-6 border-l py-1' : ''
      } ${isDragging ? 'bg-panel-2' : ''}`}
    >
      <RowActionsMenu name={rowLabel} items={rowMenuItems} onCloseAutoFocus={menu.onCloseAutoFocus}>
        <div onClick={expanded === undefined ? undefined : pressRow(toggle)}>
          {isDesktop ? (
            <div className="flex items-center justify-between gap-2">
              {dragHandle}
              {caret}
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
              <RowMoreActions className="lg:scroll-mt-40" />
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                {dragHandle}
                {caret}
                {nameSpan}
                <RowMoreActions className="lg:scroll-mt-40" />
              </div>
              {metaLine}
            </>
          )}
        </div>
      </RowActionsMenu>
    </li>
  );
});
