import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { cx } from '@/lib/cx';
import { formatCountdown } from '@/lib/duration';

export const NOTICEABLE_SECONDS = 60;

export function Figure({
  label,
  value,
  sub,
  tone = '',
}: {
  label: string;
  value: ReactNode;
  sub: ReactNode;
  tone?: string;
}) {
  return (
    <div className="min-w-0 flex-1 px-3 first:pl-0">
      <p className={eyebrowClassName}>{label}</p>
      <p className={cx('text-base font-semibold whitespace-nowrap tabular-nums md:text-xl', tone)}>
        {value}
      </p>
      <p className="text-[0.6875rem] text-text-dim tabular-nums">{sub}</p>
    </div>
  );
}

export function CompareTable({
  title,
  rows,
  hidden = 0,
}: {
  title: string;
  rows: readonly { key: number; label: string; now: number; next: number }[];
  hidden?: number;
}) {
  const { t } = useTranslation();
  const th = cx(eyebrowClassName, 'pb-1 pl-3 text-right font-semibold');
  return (
    <div>
      <table className="w-full">
        <thead>
          <tr>
            <th className={cx(eyebrowClassName, 'w-full pb-1 text-left')}>{title}</th>
            <th className={th}>{t('plans.sim.now')}</th>
            <th className={th}>{t('plans.sim.new')}</th>
            <th className={th}>{t('plans.sim.diff')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, label, now, next }) => (
            <tr key={key} className="border-t border-line">
              <th scope="row" className="max-w-0 truncate py-1.5 pr-2 text-left font-normal">
                {label}
              </th>
              <td className="py-1.5 pl-2 text-right whitespace-nowrap text-text-dim tabular-nums">
                {formatCountdown(now)}
              </td>
              <td className="py-1.5 pl-3 text-right whitespace-nowrap tabular-nums">
                {formatCountdown(next)}
              </td>
              <td className="py-1.5 pl-3 text-right whitespace-nowrap tabular-nums">
                {Math.abs(next - now) < NOTICEABLE_SECONDS ? (
                  <span className="text-text-dim">—</span>
                ) : (
                  <span className={next < now ? 'text-success' : 'text-warning'}>
                    {next < now ? '−' : '+'}
                    {formatCountdown(Math.abs(next - now))}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {hidden > 0 && (
        <p className="pt-1 text-text-dim">{t('plans.sim.moreSkills', { count: hidden })}</p>
      )}
    </div>
  );
}
