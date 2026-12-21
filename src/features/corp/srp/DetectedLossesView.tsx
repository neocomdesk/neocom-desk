import { useTranslation } from 'react-i18next';
import {
  DataTable,
  EmptyState,
  LoadFailedState,
  Panel,
  Spinner,
  type DataTableColumn,
} from '@/components/ui';
import { TableScroll } from '@/components/ui/TableScroll';
import { usePartyNames } from '@/features/character/usePartyNames';
import { formatIsk } from '@/lib/isk';
import { formatTimestamp } from '@/lib/timestamp';
import { useTimeZone } from '@/lib/timeFormat';
import { useIsPhone } from '@/lib/useIsPhone';
import { useKillmailInfoModalStore } from '@/stores/killmailInfoModal';
import type { DetectedLossRow } from '../srpClaimTypes';
import { useDetectedLosses } from './useDetectedLosses';
import { useSrpClaimNames } from './useSrpClaimNames';

export function DetectedLossesView() {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const phone = useIsPhone();
  const names = useSrpClaimNames();
  const load = useDetectedLosses();
  const showKillmail = useKillmailInfoModalStore((s) => s.show);
  const rows = load.data ?? [];
  const pilots = usePartyNames(rows.map((row) => row.victimCharacterId));
  const columns: DataTableColumn<DetectedLossRow>[] = [
    {
      id: 'pilot',
      header: t('srp.detected.columns.pilot'),
      primary: true,
      sortValue: (row) => pilots.get(row.victimCharacterId) ?? '',
      render: (row) =>
        pilots.get(row.victimCharacterId) ??
        t('srp.detected.pilotFallback', { id: row.victimCharacterId }),
    },
    {
      id: 'ship',
      header: t('srp.detected.columns.ship'),
      sortValue: (row) => names.hull(row.hullTypeId),
      render: (row) => (
        <span className="min-w-0">
          {names.hull(row.hullTypeId)}{' '}
          <span className="text-text-dim">· {names.system(row.solarSystemId)}</span>
        </span>
      ),
    },
    {
      id: 'value',
      header: t('srp.detected.columns.value'),
      align: 'right',
      sortValue: (row) => row.value,
      className: 'whitespace-nowrap tabular-nums',
      render: (row) => t('srp.officer.iskAmount', { isk: formatIsk(row.value) }),
    },
    {
      id: 'lost',
      header: t('srp.detected.columns.lost'),
      sortValue: (row) => row.killedAt,
      className: 'whitespace-nowrap tabular-nums',
      render: (row) => formatTimestamp(new Date(row.killedAt), zone),
    },
  ];
  let body;
  if (load.status === 'failed') {
    body = <LoadFailedState title={t('srp.detected.loadFailed')} onRetry={load.retry} />;
  } else if (load.status !== 'ready') {
    body = <Spinner label={t('common.loading')} />;
  } else if (rows.length === 0) {
    body = <EmptyState title={t('srp.detected.empty.title')} hint={t('srp.detected.empty.hint')} />;
  } else {
    body = (
      <TableScroll>
        <DataTable
          label={t('srp.detected.title')}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.killmailId}
          defaultSort={{ columnId: 'lost', direction: 'desc' }}
          onRowClick={(row) => showKillmail({ killmailId: row.killmailId, hash: row.hash })}
          stackLayout={phone ? 'dense' : 'labelled'}
          mobileSort
          className="dt-dense-tight"
        />
      </TableScroll>
    );
  }
  return (
    <Panel
      title={t('srp.detected.title')}
      meta={<span className="text-xs text-text-dim">{t('srp.detected.meta')}</span>}
    >
      {body}
    </Panel>
  );
}
