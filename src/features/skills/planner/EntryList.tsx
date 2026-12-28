import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { Fragment, useMemo } from 'react';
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
import { monthStarts } from './monthStarts';
import { useTimeZone } from '@/lib/timeFormat';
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
  onReorder: (activeId: string, overId: string) => void;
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
  const timeZone = useTimeZone();
  const months = useMemo(() => monthStarts(rows, startDate, timeZone), [rows, startDate, timeZone]);
  const entryFacts = useMemo(
    () =>
      new Map(
        rows.flatMap((row) => {
          if (row.kind !== 'entry') return [];
          const { skillTypeID, targetLevel } = row.entry;
          const status = milestoneStatusFor(skillTypeID, targetLevel);
          const facts = {
            milestones: status ? [status] : NO_MILESTONES,
            blockedReason: removalBlockedReason([row.entry]),
          };
          return [[row.id, facts] as const];
        })
      ),
    [rows, milestoneStatusFor, removalBlockedReason]
  );
  const { announcements } = useMemo(() => buildRowAnnouncer(rows, nameFor, t), [rows, nameFor, t]);
  const sortableIds = useMemo(() => rows.map((r) => r.id), [rows]);

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id) onReorder(String(active.id), String(over.id));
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
        <div className="border-line max-md:-mx-3 max-md:border-t md:rounded-xs md:border">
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
            {rows.map((row) => {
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
              const band = bandsAt.get(row.id);
              const month = months.get(row.id);
              const skillTypeID =
                row.kind === 'entry' ? row.entry.skillTypeID : row.step.skillTypeID;
              return (
                <Fragment key={row.id}>
                  {month && (
                    <li className={`${eyebrowClassName} border-b border-line px-2 py-1`}>
                      {month}
                    </li>
                  )}
                  {band && <BandHeader band={band} />}
                  {row.kind === 'entry' ? (
                    <EntryRow
                      row={row}
                      milestones={entryFacts.get(row.id)?.milestones ?? NO_MILESTONES}
                      blockedReason={entryFacts.get(row.id)?.blockedReason}
                      name={nameFor(skillTypeID)}
                      attributes={attributesFor(skillTypeID)}
                      trained={
                        (trainedSkills.get(skillTypeID)?.level ?? 0) >= row.entry.targetLevel
                      }
                      boostedSteps={boostedSteps}
                      alphaCappedSteps={alphaCappedSteps}
                      startDate={startDate}
                      columns={columns}
                      isDesktop={isDesktop}
                      reducedMotion={reducedMotion}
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
                      row={row}
                      name={nameFor(skillTypeID)}
                      attributes={attributesFor(skillTypeID)}
                      boosted={boostedSteps?.has(row.stepIndex) ?? false}
                      alphaCapped={alphaCappedSteps?.has(row.stepIndex) ?? false}
                      startDate={startDate}
                      columns={columns}
                      isDesktop={isDesktop}
                      reducedMotion={reducedMotion}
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
