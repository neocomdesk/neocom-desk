import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { Fragment, useMemo, useState } from 'react';
import { MD_UP_QUERY, useMediaQuery, usePrefersReducedMotion } from '@/lib/useMediaQuery';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/ui';
import type { MilestoneStatus } from '@/engine/skills/skillPlanMilestones';
import type { Attributes, Implants, PlanEntry, PlanPriority, TrainedSkill } from '@/engine/types';
import type { AttributePair } from './attributePairBands';
import type { ColumnVisibility } from './columnPreference';
import type { MergedRow, PinnedInProgressEntry } from './queueRows';
import { buildRowAnnouncer } from './rowAnnouncer';
import { BandHeader, type BandInfo } from './entryList/BandHeader';
import { EntryRow, type EntryRun } from './entryList/EntryRow';
import { MarkerRow } from './entryList/MarkerRow';
import { PrereqRow, type PrereqRun } from './entryList/PrereqRow';
import { groupRows, type DisplayRow, type EntryMergedRow, type PrereqMergedRow } from './groupRows';
import type { SkillLevels } from './planEditor/useSkillLevels';
import { ACTION_SPACER, TIME_CELL } from './entryList/rowChrome';

const EMPTY_IMPLANTS: Implants = {};

interface EntryListProps {
  rows: readonly MergedRow[];
  bandsAt: ReadonlyMap<string, BandInfo>;
  nameFor: (skillTypeID: number) => string;
  attributesFor: (skillTypeID: number) => AttributePair | undefined;
  trainedSkills: ReadonlyMap<number, TrainedSkill>;
  columns: ColumnVisibility;
  boostedSteps?: ReadonlySet<number>;
  alphaCappedSteps?: ReadonlySet<number>;
  startDate?: Date;
  onReorder: (activeId: string, overId: string, span?: number) => void;
  onRemoveEntries: (entries: readonly PlanEntry[]) => void;
  levels?: SkillLevels;
  groupRemovalBlockedReason?: (entries: readonly PlanEntry[]) => string | undefined;
  onRemove: (skillTypeID: number, targetLevel: number) => void;
  onStageSkillDetail: (skillTypeID: number) => void;
  removalBlockedReason: (skillTypeID: number, targetLevel: number) => string | undefined;
  onRemoveMarker: (markerIndex: number) => void;
  markerAttributesFor?: (markerIndex: number) => Attributes | undefined;
  markerImplants?: Implants;
  onEditMarker: (markerIndex: number) => void;
  onSetPriority: (skillTypeID: number, priority: PlanPriority) => void;
  pinnedInProgress?: PinnedInProgressEntry | null;
  onPromotePrereq: (rowId: string) => void;
  milestoneStatusFor: (skillTypeID: number, targetLevel: number) => MilestoneStatus | undefined;
  onAddMilestone: (skillTypeID: number, targetLevel: number) => void;
  onRenameMilestone: (milestoneId: string) => void;
  onRemoveMilestone: (milestoneId: string) => void;
}

export function EntryList({
  rows,
  bandsAt,
  nameFor,
  attributesFor,
  trainedSkills,
  columns,
  boostedSteps,
  alphaCappedSteps,
  startDate,
  onReorder,
  onRemoveEntries,
  levels,
  groupRemovalBlockedReason,
  onRemove,
  onStageSkillDetail,
  removalBlockedReason,
  onRemoveMarker,
  markerAttributesFor,
  markerImplants = EMPTY_IMPLANTS,
  onEditMarker,
  onSetPriority,
  pinnedInProgress,
  onPromotePrereq,
  milestoneStatusFor,
  onAddMilestone,
  onRenameMilestone,
  onRemoveMilestone,
}: EntryListProps) {
  const { t } = useTranslation();
  const isDesktop = useMediaQuery(MD_UP_QUERY);
  const reducedMotion = usePrefersReducedMotion();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const [openRuns, setOpenRuns] = useState<ReadonlySet<string>>(new Set());
  const displayRows = useMemo(() => groupRows(rows, (id) => bandsAt.has(id)), [rows, bandsAt]);
  const visibleRows = useMemo(
    () =>
      displayRows.flatMap((row): DisplayRow[] =>
        (row.kind === 'entryRun' || row.kind === 'prereqRun') && openRuns.has(row.id)
          ? [row, ...row.rows]
          : [row]
      ),
    [displayRows, openRuns]
  );
  const { announcements } = useMemo(
    () => buildRowAnnouncer(visibleRows, nameFor, t),
    [visibleRows, nameFor, t]
  );
  const sortableIds = useMemo(() => visibleRows.map((r) => r.id), [visibleRows]);

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = sortableIds.indexOf(String(active.id));
    const to = sortableIds.indexOf(String(over.id));
    const moved = visibleRows[from];
    const target = visibleRows[to];
    if (!moved || !target) return;
    const members = target.kind === 'entryRun' || target.kind === 'prereqRun' ? target.rows : null;
    const overId = members ? members[to > from ? members.length - 1 : 0].id : target.id;
    if (moved.kind === 'entryRun') onReorder(moved.rows[0].id, overId, moved.rows.length);
    else if (moved.kind === 'prereqRun') onReorder(moved.rows[moved.rows.length - 1].id, overId);
    else onReorder(moved.id, overId);
  }

  function toggleFor(id: string) {
    return {
      expanded: openRuns.has(id),
      onToggle: () =>
        setOpenRuns((current) => {
          const next = new Set(current);
          if (!next.delete(id)) next.add(id);
          return next;
        }),
    };
  }

  function renderEntry(row: EntryMergedRow, continuation: boolean, run?: EntryRun) {
    const members = run?.members ?? [row];
    const trainedLevel = trainedSkills.get(row.entry.skillTypeID)?.level ?? 0;
    return (
      <EntryRow
        row={row}
        run={run}
        levels={levels}
        name={nameFor(row.entry.skillTypeID)}
        attributes={attributesFor(row.entry.skillTypeID)}
        trained={members.every((m) => trainedLevel >= m.entry.targetLevel)}
        boostedSteps={boostedSteps}
        alphaCappedSteps={alphaCappedSteps}
        startDate={startDate}
        columns={columns}
        isDesktop={isDesktop}
        reducedMotion={reducedMotion}
        continuation={continuation}
        onRemove={onRemove}
        onRemoveEntries={onRemoveEntries}
        onStageSkillDetail={onStageSkillDetail}
        removalBlockedReason={removalBlockedReason}
        onSetPriority={onSetPriority}
        pinnedInProgress={pinnedInProgress}
        milestoneStatus={milestoneStatusFor(row.entry.skillTypeID, row.entry.targetLevel)}
        onAddMilestone={onAddMilestone}
        onRenameMilestone={onRenameMilestone}
        onRemoveMilestone={onRemoveMilestone}
      />
    );
  }

  function renderPrereq(row: PrereqMergedRow, run?: PrereqRun) {
    const members = run?.members ?? [row];
    return (
      <PrereqRow
        row={row}
        run={run}
        name={nameFor(row.step.skillTypeID)}
        attributes={attributesFor(row.step.skillTypeID)}
        boosted={members.some((m) => boostedSteps?.has(m.stepIndex))}
        alphaCapped={members.some((m) => alphaCappedSteps?.has(m.stepIndex))}
        startDate={startDate}
        columns={columns}
        isDesktop={isDesktop}
        reducedMotion={reducedMotion}
        onPromote={onPromotePrereq}
        onStageSkillDetail={onStageSkillDetail}
      />
    );
  }

  function renderEntryRun(id: string, members: readonly EntryMergedRow[]) {
    const last = members[members.length - 1];
    const summary: EntryMergedRow = {
      ...last,
      id,
      steps: members.flatMap((m) => m.steps),
      stepIndices: members.flatMap((m) => m.stepIndices),
    };
    const entries = members.map((m) => m.entry);
    return renderEntry(summary, false, {
      ...toggleFor(id),
      members,
      milestones: entries.flatMap((e) => milestoneStatusFor(e.skillTypeID, e.targetLevel) ?? []),
      blockedReason: groupRemovalBlockedReason?.(entries),
    });
  }

  if (rows.length === 0) {
    return <EmptyState title={t('plans.yourEntriesEmpty')} className="py-4" />;
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: t('plans.dragInstructions') },
      }}
      autoScroll={{ threshold: { x: 0.2, y: 0.25 }, acceleration: 20 }}
    >
      <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
        <div className="rounded-xs border border-line">
          {isDesktop && (columns.perLevelTime || columns.cumulativeTime) && (
            <div
              className={`${eyebrowClassName} flex items-center justify-between gap-2 border-b border-line px-2 py-1`}
            >
              <span className="flex-1" />
              {columns.perLevelTime && <span className={TIME_CELL}>{t('plans.columnTakes')}</span>}
              {columns.cumulativeTime && (
                <span className={TIME_CELL}>{t('plans.columnDoneBy')}</span>
              )}
              <span aria-hidden="true" className={ACTION_SPACER} />
            </div>
          )}
          <ul>
            {displayRows.map((row) => {
              const band = bandsAt.get(
                row.kind === 'entryRun' || row.kind === 'prereqRun' ? row.rows[0].id : row.id
              );
              return (
                <Fragment key={row.id}>
                  {band && <BandHeader band={band} />}
                  {row.kind === 'entry' && renderEntry(row, false)}
                  {row.kind === 'prereq' && renderPrereq(row)}
                  {row.kind === 'entryRun' && (
                    <>
                      {renderEntryRun(row.id, row.rows)}
                      {openRuns.has(row.id) &&
                        row.rows.map((m) => <Fragment key={m.id}>{renderEntry(m, true)}</Fragment>)}
                    </>
                  )}
                  {row.kind === 'prereqRun' && (
                    <>
                      {renderPrereq(row.rows[row.rows.length - 1], {
                        ...toggleFor(row.id),
                        members: row.rows,
                      })}
                      {openRuns.has(row.id) &&
                        row.rows.map((m) => <Fragment key={m.id}>{renderPrereq(m)}</Fragment>)}
                    </>
                  )}
                  {row.kind === 'marker' && (
                    <MarkerRow
                      id={row.id}
                      markerIndex={row.markerIndex}
                      attributes={markerAttributesFor?.(row.markerIndex)}
                      implants={markerImplants}
                      reducedMotion={reducedMotion}
                      onRemove={onRemoveMarker}
                      onEdit={onEditMarker}
                    />
                  )}
                </Fragment>
              );
            })}
          </ul>
        </div>
      </SortableContext>
    </DndContext>
  );
}
