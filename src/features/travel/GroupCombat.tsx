import { useTranslation } from 'react-i18next';
import { DataTable, TypeIcon } from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { DAY_HOURS } from '@/engine/activityHours';
import { sum } from '@/engine/math';
import { useTypeNames } from '@/features/character/useTypeNames';
import { ItemInfoLink, SystemLink } from '@/features/entities';
import { InfoSection } from '@/features/entities/systemInfo/InfoSection';
import { GroupHours } from '@/features/entities/systemInfo/KillWeek';
import { useSolarSystemIndex } from '@/features/route/useSolarSystems';
import { chunk } from '@/lib/chunk';
import { formatNumber } from '@/lib/numberLocale';
import { formatUtcDay } from '@/lib/timestamp';
import { openKillmail } from '@/stores/entityInfoNavigator';
import { CorpVersus } from './CorpVersus';
import type { KillReportRead } from './groupReport';
import { useOwnReport } from './useOwnReport';

const TABLE = { density: 'compact', responsive: 'table', stickyHeader: false } as const;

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
  const own = useOwnReport(groupId, memberIds);
  const shipName = (id: number) =>
    names.get(id) ?? (names.size === 0 ? '…' : t('common.unknownType', { id }));
  const basis = [
    t('killReport.basis', { from: formatUtcDay(from), through: formatUtcDay(through) }),
    missing.length > 0 && t('travel.pilot.ships.usedMissing', { count: missing.length }),
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="space-y-4">
      {(report.ships.length > 0 || report.systems.length > 0 || own) && (
        <InfoSection title={t('killReport.title')} meta={basis}>
          <div className="grid items-start gap-x-6 gap-y-4 md:grid-cols-2">
            {report.ships.length > 0 && (
              <DataTable
                {...TABLE}
                label={t('travel.pilot.ships.used')}
                rows={report.ships}
                rowKey={([shipTypeId]) => shipTypeId}
                columns={[
                  {
                    id: 'ship',
                    header: t('travel.pilot.ships.used'),
                    render: ([shipTypeId]) => (
                      <span className="flex items-center gap-2">
                        <TypeIcon
                          typeId={shipTypeId}
                          size={32}
                          width={20}
                          height={20}
                          className="rounded-xs border border-line"
                        />
                        <ItemInfoLink typeId={shipTypeId}>{shipName(shipTypeId)}</ItemInfoLink>
                      </span>
                    ),
                  },
                  {
                    id: 'fit',
                    header: t('killReport.commonFit'),
                    headerTooltip: t('killReport.commonFitHelp'),
                    render: ([shipTypeId, , , fit]) =>
                      fit && (
                        <button
                          type="button"
                          className={inlineLinkClassName}
                          aria-label={t('killReport.openFit', {
                            ship: shipName(shipTypeId),
                            alike: fit[1],
                            count: fit[2],
                          })}
                          onClick={() => openKillmail(fit[0])}
                        >
                          {t('killReport.fitAlike', { alike: fit[1], count: fit[2] })}
                        </button>
                      ),
                  },
                  {
                    id: 'kills',
                    header: t('travel.pilot.kills'),
                    align: 'right',
                    render: ([, kills]) => formatNumber(kills),
                  },
                  {
                    id: 'losses',
                    header: t('travel.pilot.losses'),
                    align: 'right',
                    render: ([, , losses]) => formatNumber(losses),
                  },
                ]}
              />
            )}
            <div className="min-w-0 space-y-4">
              {systems && report.systems.length > 0 && (
                <DataTable
                  {...TABLE}
                  label={t('killReport.where')}
                  rows={report.systems}
                  rowKey={([systemId]) => systemId}
                  columns={[
                    {
                      id: 'system',
                      header: t('killReport.where'),
                      render: ([systemId]) => (
                        <SystemLink systemId={systemId}>
                          {systems.get(systemId)?.name ?? `#${systemId}`}
                        </SystemLink>
                      ),
                    },
                    {
                      id: 'fights',
                      header: t('killReport.fights'),
                      align: 'right',
                      render: ([, count]) => formatNumber(count),
                    },
                  ]}
                />
              )}
              {own && <CorpVersus theirs={report} groupId={groupId} own={own} />}
            </div>
          </div>
        </InfoSection>
      )}
      {sum(report.hours) > 0 && (
        <GroupHours
          theirs={chunk(report.hours, DAY_HOURS)}
          ours={own && chunk(own.report.hours, DAY_HOURS)}
        />
      )}
    </div>
  );
}
