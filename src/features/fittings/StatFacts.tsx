import { Fragment, useContext, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, Fields } from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import * as Icon from '@/components/ui/icons';
import { unheatedIfChanged } from '@/engine/fittings/stats';
import type { FittingStats } from '@/engine/fittings/types';
import { changeVerdict, type StatChangeKey } from '@/engine/fittings/variationDelta';
import { PreviewedFigure } from './statPreview';
import { StatPreviewAfterContext, useChangedKeys } from './statPreviewContext';
import { STAT_DETAIL, STAT_EYEBROW, statRowClassName } from './statKit';

export function HeatFigure<S extends { unheated: S | null }>({
  keys,
  better,
  compact,
  ...props
}: {
  stats: S;
  format: (stats: S) => string;
  note?: string;
  toneClassName?: string;
  keys?: readonly StatChangeKey[];
  better?: 'higher' | 'lower';
  compact?: boolean;
}) {
  const after = useContext(StatPreviewAfterContext);
  const plain = <PlainHeatFigure {...props} />;
  if (after && isFittingStats(props.stats)) {
    return (
      <FormattedChange
        before={props.format(props.stats)}
        after={props.format(after as unknown as S)}
        keys={keys}
        better={better}
        compact={compact}
      >
        {plain}
      </FormattedChange>
    );
  }
  return <PreviewedFigure keys={keys}>{plain}</PreviewedFigure>;
}

function isFittingStats(value: object): value is FittingStats {
  return 'capacitorBudget' in value && 'tank' in value;
}

const TONE = { better: 'text-success', worse: 'text-danger', neutral: 'text-text' } as const;
const SEPARATOR = ' · ';
const MARK = {
  better: <Icon.StatBetter weight="fill" className="inline size-2.5" />,
  worse: <Icon.StatWorse weight="fill" className="inline size-2.5" />,
  neutral: '→',
} as const;
const NUMBER = /[−-]?\d[\d,]*\.?\d*/;

function firstNumber(text: string): number | null {
  const found = NUMBER.exec(text)?.[0];
  return found === undefined ? null : Number(found.replace('−', '-').replace(/,/g, ''));
}

function numericVerdict(
  before: string,
  after: string,
  better: 'higher' | 'lower'
): keyof typeof TONE {
  const from = firstNumber(before);
  const to = firstNumber(after);
  if (from === null || to === null || from === to) return 'neutral';
  return to > from === (better === 'higher') ? 'better' : 'worse';
}
const LEAD = /^[^\d+\-−.]*/;

export function FormattedChange({
  before,
  after,
  keys,
  better,
  compact = false,
  children,
}: {
  before: string;
  after: string;
  keys?: readonly StatChangeKey[];
  better?: 'higher' | 'lower';
  compact?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const changed = useChangedKeys(keys);
  if (before === after) return <>{children}</>;
  const verdicts = new Set(changed.map(changeVerdict));
  if (verdicts.size === 0 && better) verdicts.add(numericVerdict(before, after, better));
  const tone = verdicts.size === 1 ? TONE[[...verdicts][0] as keyof typeof TONE] : TONE.neutral;
  if (compact) {
    const verdict = verdicts.size === 1 ? [...verdicts][0]! : 'neutral';
    return (
      <>
        <span className="sr-only">{t('fittings.statChange.spoken', { before, after })}</span>
        <span aria-hidden="true" className={tone} data-verdict={verdict}>
          <span className="-ml-2.5 inline-block w-2.5 text-[0.6875rem] leading-none">
            {MARK[verdict as keyof typeof MARK]}
          </span>
          {after}
        </span>
      </>
    );
  }
  const was = before.split(SEPARATOR);
  const now = after.split(SEPARATOR);
  const parts =
    was.length === now.length ? was.map((value, i) => [value, now[i] ?? '']) : [[before, after]];
  return (
    <>
      <span className="sr-only">{t('fittings.statChange.spoken', { before, after })}</span>
      <span aria-hidden="true">
        {parts.map(([from = '', to = ''], index) => (
          <Fragment key={index}>
            {index > 0 && SEPARATOR}
            {from === to ? (
              from
            ) : (
              <ChangedPart
                from={from}
                to={to}
                tone={tone}
                verdict={verdicts.size === 1 ? [...verdicts][0]! : 'neutral'}
              />
            )}
          </Fragment>
        ))}
      </span>
    </>
  );
}

function ChangedPart({
  from,
  to,
  tone,
  verdict,
}: {
  from: string;
  to: string;
  tone: string;
  verdict: string;
}) {
  const suffix = sharedSuffix(from, to);
  const lead = sharedLead(from, to);
  const start = from.slice(lead.length, Math.max(lead.length, from.length - suffix.length));
  const end = to.slice(lead.length, Math.max(lead.length, to.length - suffix.length));
  return (
    <>
      {lead}
      <span className="text-text-dim">{start}</span>
      <span className={tone} data-verdict={verdict}>
        {' → '}
        {end}
      </span>
      {suffix}
    </>
  );
}

function sharedSuffix(from: string, to: string): string {
  let length = 0;
  while (
    length < from.length &&
    length < to.length &&
    from[from.length - 1 - length] === to[to.length - 1 - length]
  )
    length += 1;
  const common = from.slice(from.length - length);
  const space = common.indexOf(' ');
  return space < 0 ? '' : common.slice(space);
}

function sharedLead(from: string, to: string): string {
  const lead = LEAD.exec(from)?.[0] ?? '';
  return lead !== '' && to.startsWith(lead) ? lead : '';
}

function PlainHeatFigure<S extends { unheated: S | null }>({
  stats,
  format,
  note,
  toneClassName,
}: {
  stats: S;
  format: (stats: S) => string;
  note?: string;
  toneClassName?: string;
}) {
  const { t } = useTranslation();
  const unheated = unheatedIfChanged(stats, format);
  if (unheated === null) {
    if (note)
      return (
        <HintText content={note} className={toneClassName}>
          {format(stats)}
        </HintText>
      );
    return toneClassName ? (
      <span className={toneClassName}>{format(stats)}</span>
    ) : (
      <>{format(stats)}</>
    );
  }
  const was = t('fittings.stats.unheated', { value: unheated });
  return (
    <HintText content={note ? `${was} · ${note}` : was} className={toneClassName ?? 'text-warning'}>
      {format(stats)}
      <span className="sr-only"> ({was})</span>
    </HintText>
  );
}

const NOTE_TONE = {
  dim: 'text-text-dim',
  warning: 'text-warning',
  danger: 'text-danger',
} as const;

export function StatNote({
  tone = 'dim',
  children,
}: {
  tone?: keyof typeof NOTE_TONE;
  children: ReactNode;
}) {
  return <div className={`text-[0.6875rem] ${NOTE_TONE[tone]}`}>{children}</div>;
}

export function StatGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <h4 className={STAT_EYEBROW}>{label}</h4>
      {children}
    </div>
  );
}

export interface StatRowProps {
  name: ReactNode;
  detail?: ReactNode;
  detailTone?: 'warning';
  figure?: ReactNode;
  action?: ReactNode;
  inline?: boolean;
}

const FIGURE = 'max-w-[60%] shrink-0 text-right tabular-nums';

export function StatRowContent({
  name,
  detail,
  detailTone,
  figure,
  action,
  inline = false,
}: StatRowProps) {
  const detailLine = (
    <span
      className={`min-w-0 flex-1 ${STAT_DETAIL} ${detailTone === 'warning' ? 'text-warning' : ''}`}
    >
      {detail}
    </span>
  );
  if (inline)
    return (
      <>
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0 flex-1 font-semibold">{name}</span>
          {figure !== undefined && <span className={FIGURE}>{figure}</span>}
          {action}
        </span>
        {detail !== undefined && detailLine}
      </>
    );
  return (
    <>
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 font-semibold">{name}</span>
        {action}
      </span>
      {(detail !== undefined || figure !== undefined) && (
        <span className="flex items-start justify-between gap-3">
          {detailLine}
          {figure !== undefined && <span className={FIGURE}>{figure}</span>}
        </span>
      )}
    </>
  );
}

export function StatRow(props: StatRowProps) {
  return (
    <li className={statRowClassName()}>
      <StatRowContent {...props} />
    </li>
  );
}

export function StatRows({ children }: { children: ReactNode }) {
  return <ul className="flex flex-col text-xs">{children}</ul>;
}

export function StatFields({ children }: { children: ReactNode }) {
  return <Fields variant="compact">{children}</Fields>;
}

export const StatField = Field;

export interface Fact {
  id?: string;
  label: string;
  value: ReactNode;
}

export function Facts({ items }: { items: Fact[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs tabular-nums">
      {items.map((item) => (
        <div key={item.id ?? item.label} className="min-w-0">
          <dt className="text-[0.6875rem] text-text-dim">{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
