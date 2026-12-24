import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { Fragment, useCallback, useMemo, useState } from 'react';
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
import type { Implants, PlanEntry, PlanPriority, TrainedSkill, MarkerSetup } from '@/engine/types';
import type { AttributePair } from './attributePairBands';
import type { ColumnVisibility } from './columnPreference';
import type { MergedRow, PinnedInProgressEntry } from './queueRows';
import { buildRowAnnouncer } from './rowAnnouncer';
import { BandHeader, type BandInfo } from './entryList/BandHeader';
import { EntryRow } from './entryList/EntryRow';
import { MarkerRow } from './entryList/MarkerRow';
import { PrereqRow } from './entryList/PrereqRow';
import { dragMove, groupRows, openRows, skillLevelOf } from './groupRows';
import type { SkillLevels } from './planEditor/useSkillLevels';
import { ACTION_SPACER, TIME_CELL } from './entryList/rowChrome';

const EMPTY_IMPLANTS: Implants = {};
const NO_MILESTONES: readonly MilestoneStatus[] = [];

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
  onRemove: (entries: readonly PlanEntry[]) => void;
  levels?: SkillLevels;
  onStageSkillDetail: (skillTypeID: number) => void;
  removalBlockedReason: (entries: readonly PlanEntry[]) => string | undefined;
  onRemoveMarker: (markerIndex: number) => void;
  markerAttributesFor?: (markerIndex: number) => MarkerSetup | undefined;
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
  onRemove,
  levels,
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
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());
  const visibleRows = useMemo(
    () =>
      openRows(
        groupRows(rows, (id) => bandsAt.has(id)),
        openIds
      ),
    [rows, bandsAt, openIds]
  );
  const entryFacts = useMemo(
    () =>
      new Map(
        visibleRows.flatMap((row) => {
          if (row.kind !== 'entry') return [];
          const entries = row.members.map((m) => m.entry);
          const facts = {
            milestones: entries.flatMap(
              (e) => milestoneStatusFor(e.skillTypeID, e.targetLevel) ?? []
            ),
            blockedReason: removalBlockedReason(entries),
          };
          return [[row.id, facts] as const];
        })
      ),
    [visibleRows, milestoneStatusFor, removalBlockedReason]
  );
  const { announcements } = useMemo(
    () => buildRowAnnouncer(visibleRows, nameFor, t),
    [visibleRows, nameFor, t]
  );
  const sortableIds = useMemo(() => visibleRows.map((r) => r.id), [visibleRows]);

  const toggleRun = useCallback(
    (memberIds: readonly string[]) =>
      setOpenIds((current) => {
        const next = new Set(current);
        const wasOpen = memberIds.some((id) => next.has(id));
        for (const id of memberIds) {
          if (wasOpen) next.delete(id);
          else next.add(id);
        }
        return next;
      }),
    []
  );

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over) return;
    const move = dragMove(visibleRows, String(active.id), String(over.id));
    if (move) onReorder(move.activeId, move.overId, move.span);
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
            {visibleRows.map((row) => {
              if (row.kind === 'marker') {
                return (
                  <MarkerRow
                    key={row.id}
                    id={row.id}
                    markerIndex={row.markerIndex}
                    attributes={markerAttributesFor?.(row.markerIndex)}
                    implants={markerImplants}
                    reducedMotion={reducedMotion}
                    onRemove={onRemoveMarker}
                    onEdit={onEditMarker}
                  />
                );
              }
              const band = row.child ? undefined : bandsAt.get(row.members[0].id);
              const expanded =
                row.members.length > 1 ? row.members.some((m) => openIds.has(m.id)) : undefined;
              const { skillTypeID } = skillLevelOf(row.members[0]);
              return (
                <Fragment key={row.id}>
                  {band && <BandHeader band={band} />}
                  {row.kind === 'entry' ? (
                    <EntryRow
                      id={row.id}
                      members={row.members}
                      milestones={entryFacts.get(row.id)?.milestones ?? NO_MILESTONES}
                      blockedReason={entryFacts.get(row.id)?.blockedReason}
                      name={nameFor(skillTypeID)}
                      attributes={attributesFor(skillTypeID)}
                      trained={row.members.every(
                        (m) => (trainedSkills.get(skillTypeID)?.level ?? 0) >= m.entry.targetLevel
                      )}
                      boostedSteps={boostedSteps}
                      alphaCappedSteps={alphaCappedSteps}
                      startDate={startDate}
                      columns={columns}
                      isDesktop={isDesktop}
                      reducedMotion={reducedMotion}
                      continuation={row.child}
                      expanded={expanded}
                      onToggle={toggleRun}
                      levels={levels}
                      onRemove={onRemove}
                      onStageSkillDetail={onStageSkillDetail}
                      onSetPriority={onSetPriority}
                      pinnedInProgress={pinnedInProgress}
                      onAddMilestone={onAddMilestone}
                      onRenameMilestone={onRenameMilestone}
                      onRemoveMilestone={onRemoveMilestone}
                    />
                  ) : (
                    <PrereqRow
                      id={row.id}
                      members={row.members}
                      name={nameFor(skillTypeID)}
                      attributes={attributesFor(skillTypeID)}
                      boosted={row.members.some((m) => boostedSteps?.has(m.stepIndex))}
                      alphaCapped={row.members.some((m) => alphaCappedSteps?.has(m.stepIndex))}
                      startDate={startDate}
                      columns={columns}
                      isDesktop={isDesktop}
                      reducedMotion={reducedMotion}
                      expanded={expanded}
                      onToggle={toggleRun}
                      onPromote={onPromotePrereq}
                      onStageSkillDetail={onStageSkillDetail}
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
