import { useTranslation } from 'react-i18next';
import { Eyebrow } from '@/components/ui/Eyebrow';
import { sum } from '@/engine/math';
import { useTypeNames } from '@/features/character/useTypeNames';
import { SystemLink } from '@/features/entities';
import { InfoSection } from '@/features/entities/systemInfo/InfoSection';
import { KillWeek } from '@/features/entities/systemInfo/KillWeek';
import { StatTile } from '@/features/entities/systemInfo/StatTile';
import { DAY_HOURS } from '@/engine/activityHours';
import { chunk } from '@/lib/chunk';
import { formatNumber } from '@/lib/numberLocale';
import { formatUtcDay } from '@/lib/timestamp';
import { useSolarSystemIndex } from '@/features/route/useSolarSystems';
import { CorpVersus } from './CorpVersus';
import { FitNote, HullColumn, ShipUseCounts } from './HullColumn';
import type { KillReportRead } from './groupReport';

export function GroupCombat({
  read,
  groupId,
  memberIds,
}: {
  read: KillReportRead;
  groupId: number;
  memberIds: readonly number[] | null;
}) {
  const { t } = useTranslation();
  const { report, from, through, missing } = read;
  const names = useTypeNames(report.ships.map(([shipTypeId]) => shipTypeId));
  const systems = useSolarSystemIndex();
  const change = (before: number) =>
    t('killReport.before', { count: before, formatted: formatNumber(before) });
  const basis = [
    t('killReport.basis', { from: formatUtcDay(from), through: formatUtcDay(through) }),
    missing.length > 0 && t('travel.pilot.ships.usedMissing', { count: missing.length }),
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="space-y-4">
      <InfoSection title={t('killReport.title')}>
        <p className="mb-2 text-[0.6875rem] text-text-dim">{basis}</p>
        <div className="grid grid-cols-2 gap-3">
          <StatTile
            label={t('killReport.kills')}
            value={formatNumber(report.kills[0])}
            sub={change(report.kills[1])}
            valueClassName="text-isk-pos"
          />
          <StatTile
            label={t('killReport.losses')}
            value={formatNumber(report.losses[0])}
            sub={change(report.losses[1])}
            valueClassName="text-isk-neg"
          />
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {report.ships.length > 0 && (
            <HullColumn
              title={t('travel.pilot.ships.used')}
              name={(id) =>
                names.get(id) ?? (names.size === 0 ? '…' : t('common.unknownType', { id }))
              }
              hulls={report.ships.map(([shipTypeId, kills, losses, fit]) => ({
                shipTypeId,
                count: <ShipUseCounts ship={{ shipTypeId, kills, losses }} />,
                note: fit && (
                  <FitNote
                    killmailId={fit[0]}
                    label={t('killReport.commonFit')}
                    basis={t('killReport.fitAlike', { alike: fit[1], count: fit[2] })}
                  />
                ),
              }))}
            />
          )}
          {systems && report.systems.length > 0 && (
            <section className="min-w-0 space-y-1.5" aria-label={t('killReport.where')}>
              <Eyebrow as="h3">{t('killReport.where')}</Eyebrow>
              <ul className="space-y-1 text-sm">
                {report.systems.map(([systemId, count]) => (
                  <li key={systemId} className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 truncate">
                      <SystemLink systemId={systemId}>
                        {systems.get(systemId)?.name ?? `#${systemId}`}
                      </SystemLink>
                    </span>
                    <span className="shrink-0 text-xs text-text-dim tabular-nums">
                      {t('killReport.fights', { count, formatted: formatNumber(count) })}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </InfoSection>
      <CorpVersus theirs={report} groupId={groupId} memberIds={memberIds} />
      {sum(report.hours) > 0 && (
        <KillWeek weekHours={chunk(report.hours, DAY_HOURS)} subject="group" />
      )}
    </div>
  );
}
