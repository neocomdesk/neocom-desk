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
import { levelRange } from '../rowAnnouncer';
import { AttributePairBadge, MetaValue, TimeCell } from './cells';
import { AlphaCapMark, BoosterMark } from './marks';
import { pressRow } from './pressRow';
import { RunCaret } from './RunCaret';
import { GRIP_BUTTON, ICON_BUTTON, NAME_CELL, useRowSortable } from './rowChrome';

interface PrereqRowProps {
  id: string;
  members: readonly Extract<MergedRow, { kind: 'prereq' }>[];
  name: string;
  attributes: AttributePair | undefined;
  boosted: boolean;
  alphaCapped: boolean;
  startDate: Date | undefined;
  columns: ColumnVisibility;
  isDesktop: boolean;
  reducedMotion: boolean;
  expanded: boolean | undefined;
  onToggle: (memberIds: readonly string[]) => void;
  onPromote: (rowId: string) => void;
  onStageSkillDetail: (skillTypeID: number) => void;
}

export const PrereqRow = memo(function PrereqRow({
  id,
  members,
  name,
  attributes,
  boosted,
  alphaCapped,
  startDate,
  columns,
  isDesktop,
  reducedMotion,
  expanded,
  onToggle,
  onPromote,
  onStageSkillDetail,
}: PrereqRowProps) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const row = members[members.length - 1];
  const memberIds = members.map((m) => m.id);
  const membersAttr = memberIds.join(' ');
  const { setNodeRef, style, handleProps, isDragging } = useRowSortable(
    id,
    reducedMotion,
    membersAttr
  );
  const levelText = levelRange(members[0].step.level, row.step.level);
  const label = `${name} ${levelText}`;
  const seconds = members.reduce((total, m) => total + m.step.seconds, 0);
  const toggle = () => onToggle(memberIds);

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
      onClick={() => onPromote(row.id)}
      aria-label={t('plans.promotePrereq', { name: label })}
    >
      <Icon.AddToPlan size={Icon.ICON_SIZE.sm} aria-hidden="true" />
    </button>
  );

  const nameSpan = (
    <span className={NAME_CELL}>
      <SkillLink
        typeId={row.step.skillTypeID}
        onClick={() => onStageSkillDetail(row.step.skillTypeID)}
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
      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-12 text-[0.6875rem]">
        {attributeBadge}
        {columns.perLevelTime && (
          <MetaValue label={t('plans.columnTakes')} value={formatCountdown(seconds)} />
        )}
        {columns.cumulativeTime && (
          <MetaValue
            label={t('plans.columnDoneBy')}
            value={doneByText(row.step.cumulativeSeconds, startDate, timeZone)}
          />
        )}
      </div>
    ) : null;

  const caret = <RunCaret name={label} expanded={expanded} onToggle={toggle} />;

  return (
    <li
      data-plan-members={membersAttr}
      ref={setNodeRef}
      style={style}
      onClick={expanded === undefined ? undefined : pressRow(toggle)}
      className={`border-b border-line px-2 py-1.5 text-xs text-text-dim italic last:border-b-0 ${
        isDragging ? 'bg-panel-2' : ''
      }`}
    >
      {isDesktop ? (
        <div className="flex items-center justify-between gap-2">
          {dragHandle}
          {caret}
          {nameSpan}
          {attributeBadge}
          {columns.perLevelTime && (
            <TimeCell value={formatCountdown(seconds)} label={t('plans.columnTakes')} />
          )}
          {columns.cumulativeTime && (
            <TimeCell
              value={doneByText(row.step.cumulativeSeconds, startDate, timeZone)}
              label={t('plans.columnDoneBy')}
            />
          )}
          {promoteButton}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            {dragHandle}
            {caret}
            {nameSpan}
            {promoteButton}
          </div>
          {metaLine}
        </>
      )}
    </li>
  );
});
