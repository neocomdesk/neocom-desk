import { useTranslation } from 'react-i18next';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { sum } from '@/engine/math';
import { formatMonthYear } from '@/lib/formatDateTick';
import { formatNumber } from '@/lib/numberLocale';
import { systemZkillUrl } from '@/lib/zkillboard';
import type { SystemStats } from '@/lib/zkillboardSystemStats';
import { BarChart } from './BarChart';
import { InfoSection } from './InfoSection';
import { KillWeek } from './KillWeek';
import { RecentKillsSection } from './RecentKillsSection';
import { NO_DATA } from './StatTile';
import { TopListsSection } from './TopListsSection';
import { useSystemKills } from './useSystemKills';
import { useSystemStats } from './useSystemStats';
import { ZkillGate } from './ZkillGate';

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-xs text-text-dim">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function ProfileSection({ stats }: { stats: SystemStats }) {
  const { t } = useTranslation();
  const solo = stats.soloRatio === null ? null : Math.round(stats.soloRatio);
  return (
    <InfoSection title={t('placeInfo.system.pvpProfile')} meta={t('placeInfo.system.allTime')}>
      <dl className="grid grid-cols-2 gap-2">
        <Figure
          value={solo === null ? NO_DATA : `${formatNumber(solo)}%`}
          label={t('placeInfo.system.soloKills')}
        />
        <Figure
          value={
            stats.avgGangSize === null
              ? NO_DATA
              : formatNumber(Math.round(stats.avgGangSize * 10) / 10)
          }
          label={t('placeInfo.system.averageGang')}
        />
      </dl>
      {solo !== null && (
        <ProgressBar
          decorative
          label={t('placeInfo.system.soloKills')}
          value={solo}
          size="md"
          className="mt-2"
        />
      )}
    </InfoSection>
  );
}

function WeekSection({ week }: { week: NonNullable<SystemStats['week']> }) {
  const { t } = useTranslation();
  return (
    <InfoSection title={t('placeInfo.system.last7Days')}>
      <dl className="grid grid-cols-4 gap-2 md:grid-cols-2">
        {(['kills', 'pilots', 'corporations', 'alliances'] as const).map((key) => (
          <Figure
            key={key}
            value={formatNumber(week[key])}
            label={t(`placeInfo.system.weekFigure.${key}`)}
          />
        ))}
      </dl>
    </InfoSection>
  );
}

function MonthsSection({ months }: { months: SystemStats['months'] }) {
  const { t } = useTranslation();
  const ships = months.map((month) => month.ships);
  const label = (month: SystemStats['months'][number]) => formatMonthYear(month.year, month.month);
  return (
    <InfoSection title={t('placeInfo.system.monthsTitle')}>
      <BarChart
        counts={ships}
        label={t('placeInfo.system.monthsLabel', { count: sum(ships) })}
        startLabel={label(months[0]!)}
        endLabel={label(months.at(-1)!)}
      />
    </InfoSection>
  );
}

export function PvpTab({ systemId }: { systemId: number }) {
  const { t } = useTranslation();
  const kills = useSystemKills(systemId);
  const stats = useSystemStats(systemId);
  const bothFailed = kills.data?.ok === false && stats.data?.ok === false;
  const retryBoth = () => {
    kills.retry();
    stats.retry();
  };
  return (
    <div className="space-y-4">
      {!bothFailed && <RecentKillsSection load={kills} />}
      <div className={bothFailed ? 'pt-3' : undefined}>
        <ZkillGate load={bothFailed ? { ...stats, retry: retryBoth } : stats}>
          {(value) => (
            <div className="space-y-4">
              <div className="grid gap-x-8 gap-y-4 md:grid-cols-[2fr_1fr]">
                {value.weekHours && <KillWeek weekHours={value.weekHours} />}
                <div className="space-y-4">
                  <ProfileSection stats={value} />
                  {value.week && <WeekSection week={value.week} />}
                </div>
              </div>
              <TopListsSection systemId={systemId} week={value.topLists} day={kills} />
              {value.months.length > 1 && <MonthsSection months={value.months} />}
            </div>
          )}
        </ZkillGate>
      </div>
      <p className="text-sm">
        <ExternalLink variant="inline" href={systemZkillUrl(systemId)}>
          {t('travel.starMap.panel.zkillboard')}
        </ExternalLink>
      </p>
    </div>
  );
}
