import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import * as Icon from '@/components/ui/icons';
import { formatCountdown } from '@/lib/duration';
import { useTimeZone } from '@/lib/timeFormat';
import { SkillLink } from '@/features/entities';
import { doneByText } from '../doneBy';
import type { AttributePair } from '../attributePairBands';
import type { ColumnVisibility } from '../columnPreference';
import type { MergedRow } from '../queueRows';
import { romanLevel } from '@/engine/projection';
import { AttributePairBadge, MetaTimes, TimeCell } from './cells';
import { AlphaCapMark, BoosterMark } from './marks';
import { GRIP_BUTTON, ICON_BUTTON, META_LINE, NAME_CELL, useRowSortable } from './rowChrome';

interface PrereqRowProps {
  row: Extract<MergedRow, { kind: 'prereq' }>;
  name: string;
  attributes: AttributePair | undefined;
  boosted: boolean;
  alphaCapped: boolean;
  startDate: Date | undefined;
  columns: ColumnVisibility;
  isDesktop: boolean;
  reducedMotion: boolean;
  onPromote: (rowId: string) => void;
  onStageSkillDetail: (skillTypeID: number) => void;
}

export const PrereqRow = memo(function PrereqRow({
  row,
  name,
  attributes,
  boosted,
  alphaCapped,
  startDate,
  columns,
  isDesktop,
  reducedMotion,
  onPromote,
  onStageSkillDetail,
}: PrereqRowProps) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const { id, step } = row;
  const { setNodeRef, style, handleProps, isDragging } = useRowSortable(id, reducedMotion);
  const levelText = romanLevel(step.level);
  const label = `${name} ${levelText}`;

  const dragHandle = (
    <button
      type="button"
      {...handleProps}
      aria-label={t('plans.dragPrereq', { name: label })}
      className={GRIP_BUTTON}
    >
      <Icon.DragHandle />
    </button>
  );

  const promoteButton = (
    <button
      type="button"
      className={ICON_BUTTON}
      onClick={() => onPromote(id)}
      aria-label={t('plans.promotePrereq', { name: label })}
    >
      <Icon.AddToPlan size={Icon.ICON_SIZE.sm} aria-hidden="true" />
    </button>
  );

  const nameSpan = (
    <span className={NAME_CELL}>
      <SkillLink
        typeId={step.skillTypeID}
        onClick={() => onStageSkillDetail(step.skillTypeID)}
        className="truncate lg:scroll-mt-40"
      >
        {name}
      </SkillLink>{' '}
      <span className="shrink-0">
        <span>{levelText}</span>
        <span className="ml-2 text-[0.6875rem] uppercase">{t('plans.prereq')}</span>
        {boosted && <BoosterMark />}
        {alphaCapped && <AlphaCapMark />}
      </span>
    </span>
  );

  const attributeBadge =
    columns.attributePair && attributes ? (
      <AttributePairBadge primary={attributes.primary} secondary={attributes.secondary} />
    ) : null;

  const metaLine =
    attributeBadge || columns.perLevelTime || columns.cumulativeTime ? (
      <div className={META_LINE}>
        {attributeBadge}
        <MetaTimes
          takes={columns.perLevelTime ? formatCountdown(step.seconds) : undefined}
          doneBy={
            columns.cumulativeTime
              ? doneByText(step.cumulativeSeconds, startDate, timeZone)
              : undefined
          }
        />
      </div>
    ) : null;

  return (
    <li
      data-plan-members={id}
      ref={setNodeRef}
      style={style}
      className={`border-b border-line px-2 py-1 text-xs text-text-dim italic last:border-b-0 ${
        isDragging ? 'bg-panel-2' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        {dragHandle}
        {isDesktop ? (
          <>
            {nameSpan}
            {attributeBadge}
            {columns.perLevelTime && (
              <TimeCell value={formatCountdown(step.seconds)} label={t('plans.columnTakes')} />
            )}
            {columns.cumulativeTime && (
              <TimeCell
                value={doneByText(step.cumulativeSeconds, startDate, timeZone)}
                label={t('plans.columnDoneBy')}
              />
            )}
          </>
        ) : (
          <div className="min-w-0 flex-1">
            {nameSpan}
            {metaLine}
          </div>
        )}
        {promoteButton}
      </div>
    </li>
  );
});
