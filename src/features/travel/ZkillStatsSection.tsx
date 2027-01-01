import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, EmptyState, InfoTooltip, IskAmount, Spinner } from '@/components/ui';
import { ratioMeterColor } from '@/engine/pilotList/meterColor';
import { useRetryFocus } from '@/lib/useRetryFocus';
import { zkillFailureKey } from '@/lib/zkillFailureKey';
import type { PilotStats, PilotStatsResult } from '@/lib/zkillboard';
import { gangText, killerRatio } from './zkillFigures';
import { formatNumber } from '@/lib/numberLocale';

const NO_HISTORY_HINT = {
  pilot: 'travel.pilot.noHistoryHint',
  corporation: 'travel.pilot.noHistoryHintCorporation',
  alliance: 'travel.pilot.noHistoryHintAlliance',
} as const;

const termClassName = `flex items-center gap-1.5 ${eyebrowClassName}`;

type Subject = keyof typeof NO_HISTORY_HINT;

export function ZkillStatsStatus({
  stats,
  subject,
  onRetry,
}: {
  stats: PilotStatsResult | null;
  subject: Subject;
  onRetry?: () => void;
}): ReactNode {
  const { t } = useTranslation();
  if (stats === null) {
    return <Spinner size="sm" showLabel label={t('travel.pilot.statsLoading')} />;
  }
  if (stats.kind === 'failed') {
    return (
      <EmptyState
        title={t('travel.pilot.statsFailedTitle')}
        hint={t(zkillFailureKey(stats.reason, 'travel.pilot.statsFailedHint'))}
        action={
          onRetry && (
            <Button size="sm" onClick={onRetry}>
              {t('travel.pilot.retry')}
            </Button>
          )
        }
      />
    );
  }
  if (stats.kind === 'no-history') {
    return (
      <EmptyState title={t('travel.pilot.noHistoryTitle')} hint={t(NO_HISTORY_HINT[subject])} />
    );
  }
  return null;
}

export function ZkillStatsSection({
  stats,
  onRetry,
}: {
  stats: PilotStatsResult | null;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  const [resultRef, , holdFocus] = useRetryFocus<HTMLDivElement>(
    stats === null ? 'busy' : stats.kind === 'failed' ? 'failed' : 'ok',
    null
  );
  const wrap = (children: ReactNode) => (
    <div ref={resultRef} tabIndex={-1} className="outline-none">
      {children}
    </div>
  );
  if (stats === null || stats.kind !== 'stats')
    return wrap(
      <ZkillStatsStatus
        stats={stats}
        subject="pilot"
        onRetry={
          onRetry &&
          (() => {
            holdFocus();
            onRetry();
          })
        }
      />
    );
  const s = stats.stats;
  return wrap(
    <section aria-label={t('travel.pilot.statsLabel')} className="space-y-1">
      <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm text-text-dim tabular-nums">
        <span>
          <b className="font-semibold text-isk-pos">
            {t('travel.pilot.allTime.kills', { value: formatNumber(s.kills) })}
          </b>
        </span>
        <span>
          <b className="font-semibold text-isk-neg">
            {t('travel.pilot.allTime.losses', { value: formatNumber(s.losses) })}
          </b>
        </span>
        <span>
          <b className="font-semibold text-text">
            <IskAmount value={s.iskDestroyed} />
          </b>{' '}
          {t('travel.pilot.allTime.destroyed')}
        </span>
        <span>
          <b className="font-semibold text-text">
            <IskAmount value={s.iskLost} />
          </b>{' '}
          {t('travel.pilot.allTime.lost')}
        </span>
        <span>{t('travel.pilot.allTime.solo', { value: formatNumber(s.soloKills) })}</span>
      </p>
      <p className="text-xs text-text-dim">{t('travel.pilot.statsSource')}</p>
    </section>
  );
}

export function ZkillRatioMeters({ stats }: { stats: PilotStats }) {
  const { t } = useTranslation();
  const killer = killerRatio(stats);
  if (stats.dangerRatio === null && stats.gangRatio === null && killer === null) return null;
  return (
    <section
      aria-label={t('travel.pilot.fightTitle')}
      className="flex h-full flex-col gap-2.5 rounded-xs border border-line bg-panel px-3 py-2.5"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className={termClassName}>{t('travel.pilot.fightTitle')}</h3>
        <span className={eyebrowClassName}>{t('publicInfo.allTime')}</span>
      </div>
      <div className="grid flex-1 auto-cols-fr grid-flow-col grid-rows-[auto_auto_auto] gap-x-2.5 @3xl/profile:grid-flow-row @3xl/profile:grid-rows-none @3xl/profile:content-around @3xl/profile:gap-y-2.5">
        {stats.dangerRatio !== null && (
          <RatioMeter
            label={t('travel.pilot.dangerMeter')}
            help={t('travel.pilot.dangerMeterHelp')}
            low={t('travel.pilot.snuggly')}
            high={t('travel.pilot.dangerous')}
            value={stats.dangerRatio}
            valueText={(v) => t('travel.pilot.dangerousShare', { value: v })}
          />
        )}
        {stats.gangRatio !== null && (
          <RatioMeter
            label={t('travel.pilot.gangMeter')}
            help={t('travel.pilot.gangMeterHelp')}
            low={t('travel.pilot.solo')}
            high={t('travel.pilot.gang')}
            value={stats.gangRatio}
            valueText={(v) => gangText(t, v)}
          />
        )}
        {killer !== null && (
          <RatioMeter
            label={t('travel.pilot.killerMeter')}
            help={t('travel.pilot.killerMeterHelp')}
            low={t('travel.pilot.victim')}
            high={t('travel.pilot.killer')}
            value={killer}
            valueText={(v) =>
              v > 50
                ? t('travel.pilot.killerShare', { value: v })
                : v < 50
                  ? t('travel.pilot.victimShare', { value: 100 - v })
                  : t('travel.pilot.evenShare')
            }
          />
        )}
      </div>
    </section>
  );
}

function RatioMeter({
  label,
  help,
  low,
  high,
  value,
  valueText,
}: {
  label: string;
  help: string;
  low: string;
  high: string;
  value: number;
  valueText: (rounded: number) => string;
}) {
  const { t } = useTranslation();
  const clamped = Math.min(100, Math.max(0, value));
  const rounded = Math.round(clamped);
  const text = valueText(rounded);
  return (
    <div className="row-span-3 grid min-w-0 grid-rows-subgrid gap-y-1.5 @3xl/profile:row-span-1 @3xl/profile:grid-rows-none">
      <div className="flex flex-col gap-0.5 @3xl/profile:flex-row @3xl/profile:items-baseline @3xl/profile:justify-between @3xl/profile:gap-x-2">
        <span className={termClassName}>
          {label}
          <InfoTooltip
            label={t('common.aboutLabel', { label })}
            content={help}
            className="normal-case"
          />
        </span>
        <span className="text-base font-semibold text-text tabular-nums @3xl/profile:hidden">
          {rounded}%
        </span>
        <span className="hidden text-sm font-semibold text-text tabular-nums @3xl/profile:inline">
          {text}
        </span>
      </div>
      <RatioBar label={label} value={clamped} text={text} />
      <div
        aria-hidden
        className="flex flex-wrap justify-between gap-x-1 text-[0.6875rem] text-text-dim"
      >
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}

function RatioBar({ label, value, text }: { label: string; value: number; text: string }) {
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      aria-valuetext={text}
      className="relative h-1.5 bg-panel-2"
    >
      <div
        className="h-full"
        style={{ width: `${value}%`, backgroundColor: ratioMeterColor(value) }}
      />
      <span aria-hidden className="absolute -inset-y-0.5 left-1/2 w-px bg-line-bright" />
    </div>
  );
}

export function DangerLine({ ratio }: { ratio: number }) {
  const { t } = useTranslation();
  const label = t('travel.pilot.dangerMeter');
  const value = Math.min(100, Math.max(0, ratio));
  const text = t('travel.pilot.dangerousShare', { value: Math.round(value) });
  return (
    <div className="flex items-center gap-3 px-2 text-xs">
      <span className="flex items-center gap-1.5">
        {label}
        <InfoTooltip
          label={t('common.aboutLabel', { label })}
          content={t('travel.pilot.dangerMeterHelp')}
        />
      </span>
      <div className="min-w-0 flex-1">
        <RatioBar label={label} value={value} text={text} />
      </div>
      <span className="tabular-nums">{text}</span>
    </div>
  );
}
