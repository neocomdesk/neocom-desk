import { useTranslation } from 'react-i18next';
import { ProgressBar, TextInput, Tooltip } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { plainTextActionClassName } from '@/components/ui/plainTextActionClassName';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { cx } from '@/lib/cx';
import { formatCount } from '@/lib/formatCount';

export interface PlanRunsRow {
  id: string;
  name: string;
  runs: number;
  done: number;
  running: number;
  left: number;
  next: string;
  fromStock: string | null;
}

const NUMBER_CELL = 'w-px whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums sm:px-3';
const HEAD_BASE = cx(eyebrowClassName, 'whitespace-nowrap pb-1');
const HEAD_CELL = cx(HEAD_BASE, 'px-1.5 text-right sm:px-3');
const NAME_HEAD_CELL = cx(HEAD_BASE, 'pr-1.5 text-left');

export function PlanRunsTable({
  rows,
  budget,
  onBudgetChange,
  onNextChange,
}: {
  rows: readonly PlanRunsRow[];
  budget: string;
  onBudgetChange: (value: string) => void;
  onNextChange: (planId: string, value: string) => void;
}) {
  const { t } = useTranslation();
  const sum = (pick: (row: PlanRunsRow) => number) =>
    rows.reduce((count, row) => count + pick(row), 0);
  const count = (value: number) => (
    <span className={cx(value === 0 && 'text-text-faint')}>{formatCount(value)}</span>
  );
  return (
    <table className="w-full">
      <thead>
        <tr>
          <th scope="col" className={NAME_HEAD_CELL}>
            {t('industry.progress.colPlan')}
          </th>
          <th scope="col" className={HEAD_CELL}>
            {t('industry.progress.colDone')}
          </th>
          <th scope="col" className={HEAD_CELL}>
            {t('industry.progress.colRunning')}
          </th>
          <th scope="col" className={HEAD_CELL}>
            {t('industry.progress.colLeft')}
          </th>
          <th scope="col" className={cx(HEAD_CELL, 'pr-0 sm:pr-0')}>
            {t('industry.progress.colNext')}
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line border-y border-line">
        {rows.map((row) => (
          <tr key={row.id}>
            <th scope="row" className="py-1.5 pr-1.5 text-left font-medium text-text">
              {row.name}
              <ProgressBar
                decorative
                size="xs"
                className="mt-1"
                label={row.name}
                value={row.done + row.running}
                max={row.runs}
                tone={row.done === row.runs ? 'success' : 'accent'}
              />
              {row.fromStock !== null && (
                <Tooltip content={row.fromStock} openOnTap>
                  <button type="button" className={plainTextActionClassName('mt-0.5 font-normal')}>
                    {t('industry.progress.usesStock')}
                  </button>
                </Tooltip>
              )}
            </th>
            <td className={NUMBER_CELL}>{count(row.done)}</td>
            <td className={NUMBER_CELL}>{count(row.running)}</td>
            <td className={NUMBER_CELL}>{count(row.left)}</td>
            <td className={cx(NUMBER_CELL, 'pr-0 sm:pr-0')}>
              {row.left > 0 ? (
                <TextInput
                  size="sm"
                  className="w-12 text-right sm:w-16"
                  inputMode="numeric"
                  aria-label={t('industry.progress.nextRunsFor', { name: row.name })}
                  value={row.next}
                  onChange={(event) => onNextChange(row.id, event.target.value)}
                />
              ) : row.done === row.runs ? (
                <Pill tone="success">{t('industry.progress.finished')}</Pill>
              ) : (
                <span className="text-text-faint">—</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
      {rows.length > 1 && (
        <tfoot>
          <tr className="font-semibold text-text">
            <th scope="row" className="py-1.5 pr-1.5 text-left font-semibold">
              {t('industry.progress.allPlans')}
            </th>
            <td className={NUMBER_CELL}>{formatCount(sum((row) => row.done))}</td>
            <td className={NUMBER_CELL}>{formatCount(sum((row) => row.running))}</td>
            <td className={NUMBER_CELL}>{formatCount(sum((row) => row.left))}</td>
            <td className={cx(NUMBER_CELL, 'pr-0 sm:pr-0')}>
              <TextInput
                size="sm"
                className="w-12 text-right sm:w-16"
                inputMode="numeric"
                aria-label={t('industry.progress.nextTotal')}
                placeholder={String(sum((row) => row.left))}
                value={budget}
                onChange={(event) => onBudgetChange(event.target.value)}
              />
            </td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}

export interface NextRunsLine {
  typeID: number;
  name: string;
  fromStock: number;
  toBuy: number;
}

export function NextRunsTable({
  lines,
  summary,
}: {
  lines: readonly NextRunsLine[];
  summary: string;
}) {
  const { t } = useTranslation();
  const showStock = lines.some((line) => line.fromStock > 0);
  return (
    <div className="space-y-1">
      <p className="font-semibold text-text">{summary}</p>
      {lines.length > 0 && (
        <div className="max-h-56 overflow-y-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th scope="col" className={NAME_HEAD_CELL}>
                  {t('industry.progress.colMaterial')}
                </th>
                {showStock && (
                  <th scope="col" className={HEAD_CELL}>
                    {t('industry.progress.colStock')}
                  </th>
                )}
                <th scope="col" className={cx(HEAD_CELL, 'pr-0 sm:pr-0')}>
                  {t('industry.progress.colBuy')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {lines.map((line) => (
                <tr key={line.typeID}>
                  <th scope="row" className="py-1 pr-1.5 text-left font-normal text-text-dim">
                    {line.name}
                  </th>
                  {showStock && (
                    <td className={cx(NUMBER_CELL, 'py-1 text-success')}>
                      {line.fromStock > 0 ? formatCount(line.fromStock) : ''}
                    </td>
                  )}
                  <td className={cx(NUMBER_CELL, 'py-1 pr-0 text-text sm:pr-0')}>
                    {formatCount(line.toBuy)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
