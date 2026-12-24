import { useRef } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import {
  DataAgeBadge,
  DataTable,
  EmptyState,
  LoadFailedState,
  Panel,
  Spinner,
  type DataTableColumn,
} from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { TableScroll } from '@/components/ui/TableScroll';
import { usePartyNames } from '@/features/character/usePartyNames';
import { formatIsk } from '@/lib/isk';
import { formatTimestamp } from '@/lib/timestamp';
import { useTimeZone } from '@/lib/timeFormat';
import { useIsPhone } from '@/lib/useIsPhone';
import { useKillmailInfoModalStore } from '@/stores/killmailInfoModal';
import type { DetectedLossRow, KillmailSource } from '../srpClaimTypes';
import { KillmailSourceStrip } from './KillmailSourceStrip';
import { KillmailTurnOff } from './KillmailTurnOff';
import { useDetectedLosses } from './useDetectedLosses';
import { useSrpClaimNames } from './useSrpClaimNames';

function emptyHint(t: TFunction, source: KillmailSource | undefined): string | undefined {
  if (source?.status === 'on' && !source.late) return t('srp.detected.empty.hintOn');
  const hint = t('srp.detected.empty.hint');
  if (source?.status !== 'off') return hint;
  return source.canManage ? undefined : `${hint} ${t('srp.detected.source.askDirector')}`;
}

export function DetectedLossesView() {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const phone = useIsPhone();
  const names = useSrpClaimNames();
  const load = useDetectedLosses();
  const showKillmail = useKillmailInfoModalStore((s) => s.show);
  const heading = useRef<HTMLHeadingElement>(null);
  const rows = load.data?.losses ?? [];
  const source = load.data?.killmailSource;
  const pilots = usePartyNames(
    rows.flatMap((row) => (row.victimCharacterId === null ? [] : [row.victimCharacterId]))
  );
  const pilotName = (row: DetectedLossRow) =>
    row.victimCharacterId === null
      ? t('srp.detected.pilotUnknown')
      : (pilots.get(row.victimCharacterId) ??
        t('srp.detected.pilotFallback', { id: row.victimCharacterId }));
  const columns: DataTableColumn<DetectedLossRow>[] = [
    {
      id: 'pilot',
      header: t('srp.detected.columns.pilot'),
      primary: true,
      sortValue: pilotName,
      render: (row) => (
        <button
          type="button"
          aria-haspopup="dialog"
          className={`${inlineLinkClassName} min-w-0 text-left wrap-anywhere`}
          onClick={() => showKillmail({ killmailId: row.killmailId, hash: row.hash })}
        >
          {pilotName(row)}
        </button>
      ),
    },
    {
      id: 'ship',
      header: t('srp.detected.columns.ship'),
      sortValue: (row) => names.hull(row.hullTypeId),
      render: (row) => <span className="wrap-anywhere">{names.hull(row.hullTypeId)}</span>,
    },
    {
      id: 'system',
      header: t('srp.detected.columns.system'),
      sortValue: (row) => names.system(row.solarSystemId),
      render: (row) => <span className="wrap-anywhere">{names.system(row.solarSystemId)}</span>,
    },
    {
      id: 'value',
      header: t('srp.detected.columns.value'),
      align: 'right',
      sortValue: (row) => row.value ?? 0,
      className: 'whitespace-nowrap tabular-nums',
      render: (row) =>
        row.value === null ? (
          <span className="text-text-faint">-</span>
        ) : (
          t('srp.officer.iskAmount', { isk: formatIsk(row.value) })
        ),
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
    body = <Spinner block="panel" label={t('common.loading')} />;
  } else if (rows.length === 0) {
    body = <EmptyState title={t('srp.detected.empty.title')} hint={emptyHint(t, source)} />;
  } else {
    body = (
      <>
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
        {load.data?.capped && (
          <p className="px-3 py-2 text-xs text-text-dim">
            {t('srp.detected.capped', { shown: rows.length })}
          </p>
        )}
      </>
    );
  }
  return (
    <Panel
      title={t('srp.detected.title')}
      headingRef={heading}
      meta={
        <>
          <span className="text-xs text-text-dim">{t('srp.detected.meta')}</span>
          {source?.status === 'on' && source.lastReadAt !== undefined && (
            <DataAgeBadge date={new Date(source.lastReadAt)} alwaysVisible className="shrink-0" />
          )}
        </>
      }
      actions={
        source && (
          <KillmailTurnOff
            source={source}
            onChanged={() => {
              heading.current?.focus();
              load.retry();
            }}
          />
        )
      }
      padded={false}
    >
      {source && <KillmailSourceStrip source={source} onChanged={load.retry} />}
      <div className={load.status === 'ready' && rows.length > 0 ? undefined : 'px-3 pb-3'}>
        {body}
      </div>
    </Panel>
  );
}
