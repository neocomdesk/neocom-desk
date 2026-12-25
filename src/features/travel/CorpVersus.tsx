import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/ui';
import { NO_DATA } from '@/features/entities/systemInfo/StatTile';
import { formatNumber } from '@/lib/numberLocale';
import { formatUtcDay } from '@/lib/timestamp';
import type { KillGroupReport } from '../../../functions/src/killIndexKeys';
import { killsOf } from './groupReport';
import type { OwnReport } from './useOwnReport';

export function CorpVersus({
  theirs,
  groupId,
  own,
}: {
  theirs: KillGroupReport;
  groupId: number;
  own: OwnReport;
}) {
  const { t } = useTranslation();
  if (!own.report.victims || !theirs.victims) return null;

  const title = t('killReport.versus.title');
  const rows = [
    { label: t('killReport.versus.ourKills'), ...killsOf(own.report, groupId) },
    { label: t('killReport.versus.theirKills'), ...killsOf(theirs, own.ownId) },
  ];

  return (
    <DataTable
      label={title}
      rows={rows}
      rowKey={(row) => row.label}
      density="compact"
      responsive="table"
      stickyHeader={false}
      columns={[
        {
          id: 'side',
          header: title,
          stickyStart: true,
          stickyStartOnPanel: true,
          render: (row) => row.label,
        },
        {
          id: 'kills',
          header: t('travel.pilot.kills'),
          align: 'right',
          render: (row) => formatNumber(row.kills),
        },
        {
          id: 'latest',
          header: t('killReport.versus.latest'),
          align: 'right',
          render: (row) => (row.lastDay === null ? NO_DATA : formatUtcDay(row.lastDay)),
        },
      ]}
    />
  );
}
