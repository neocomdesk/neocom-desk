import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { DataTable, type DataTableColumn } from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { TableScroll } from '@/components/ui/TableScroll';
import { useTableExport } from '@/components/ui/useTableExport';
import type { FlowEnd } from '@/engine/pi/goalTypes';
import { PlaceLink } from '@/features/entities';
import { ItemContextMenu } from '@/features/market/ItemContextMenu';
import { formatCount } from '@/lib/formatCount';
import type { CsvColumn } from '@/lib/csv';
import { piProductHref } from '../piPlanLink';
import { units } from '../piText';
import type { HaulLeg, NeedRow } from './goalTables';
import type { PlanPage } from './planPage';
import { legRouteState, needSource } from './planPageText';
import { OnMapLink } from './planParts';

const legKey = (leg: HaulLeg) => `${leg.from}>${leg.to}:${leg.typeId}`;

export function HaulingTable({
  legs,
  title,
  basis,
  pending,
  page,
}: {
  legs: readonly HaulLeg[];
  title: string;
  basis: string;
  pending: boolean;
  page: PlanPage;
}) {
  const { t } = useTranslation();
  const { search } = useLocation();
  const { names, hub } = page;
  const [columns, csv] = useMemo(() => {
    const end = (at: FlowEnd) => (at === 'hub' ? hub.systemName : names.planet(at));
    const route = (leg: HaulLeg) => `${end(leg.from)} → ${end(leg.to)}`;
    const place = (at: FlowEnd) =>
      at === 'hub' ? <PlaceLink id={hub.systemId}>{hub.systemName}</PlaceLink> : names.planet(at);
    const shown: DataTableColumn<HaulLeg>[] = [
      {
        id: 'route',
        header: t('piPlan.page.tables.route'),
        primary: true,
        stickyStart: true,
        stickyStartOnPanel: 'panel-2',
        sortValue: route,
        render: (leg) => (
          <>
            {place(leg.from)} → {place(leg.to)}
          </>
        ),
      },
      {
        id: 'item',
        header: t('piPlan.legItem'),
        sortValue: (leg) => names.type(leg.typeId),
        render: (leg) => <span className="text-accent">{names.type(leg.typeId)}</span>,
      },
      {
        id: 'm3',
        header: t('piPlan.page.tables.m3'),
        align: 'right',
        sortValue: (leg) => leg.m3PerTrip,
        render: (leg) => units(leg.m3PerTrip),
      },
      {
        id: 'jumps',
        header: t('piPlan.legJumps'),
        align: 'right',
        sortFirst: 'asc',
        sortValue: (leg) => leg.jumps ?? undefined,
        render: (leg) => {
          switch (legRouteState(leg.jumps, pending)) {
            case 'pending':
              return (
                <span className="text-text-dim">
                  <span aria-hidden="true">…</span>
                  <span className="sr-only">{t('piPlan.legJumpsPending')}</span>
                </span>
              );
            case 'none':
              return (
                <HintText content={t('jumpRange.distanceUnavailable')} className="text-text-dim">
                  —
                </HintText>
              );
            case 'sameSystem':
              return t('piPlan.legSameSystem');
            case 'routed':
              return leg.jumps;
          }
        },
      },
    ];
    const exported: CsvColumn<HaulLeg>[] = [
      { header: t('piPlan.legFromCsv'), value: (leg) => end(leg.from) },
      { header: t('piPlan.legToCsv'), value: (leg) => end(leg.to) },
      { header: t('piPlan.legItem'), value: (leg) => names.type(leg.typeId) },
      { header: t('piPlan.legM3'), value: (leg) => Math.round(leg.m3PerTrip * 100) / 100 },
      { header: t('piPlan.legJumps'), value: (leg) => (pending ? null : leg.jumps) },
      {
        header: t('piPlan.csvRouteStatus'),
        value: (leg) => t(`piPlan.csvRoute.${legRouteState(leg.jumps, pending)}`),
      },
      { header: t('piPlan.page.tables.basis'), value: () => basis },
    ];
    return [shown, exported];
  }, [t, names, hub, pending, basis]);
  const tableExport = useTableExport({ surface: 'pi-plan-hauling', rows: legs, columns: csv });
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-text-dim">{basis}</p>
        <TableActionsMenu name={title} tableExport={tableExport} />
      </div>
      <TableScroll>
        <DataTable
          {...tableExport.tableProps}
          label={title}
          columns={columns}
          rows={legs}
          rowKey={legKey}
          density="compact"
          responsive="table"
          rowHref={(leg) => piProductHref(leg.typeId, search)}
          rowContextMenu={(leg, row) => (
            <ItemContextMenu
              typeId={leg.typeId}
              itemName={names.type(leg.typeId)}
              linksKeepBrowserMenu
            >
              {row}
            </ItemContextMenu>
          )}
        />
      </TableScroll>
    </div>
  );
}

export function NeedsTable({
  typeId,
  needs,
  title,
  basis,
  page,
}: {
  typeId: number;
  needs: readonly NeedRow[];
  title: string;
  basis: string;
  page: PlanPage;
}) {
  const { t } = useTranslation();
  const { search } = useLocation();
  const { names, hub } = page;
  const [columns, csv] = useMemo(() => {
    const source = (row: NeedRow) => needSource(t, row, names, hub.systemName);
    const shown: DataTableColumn<NeedRow>[] = [
      {
        id: 'item',
        header: t('piPlan.legItem'),
        primary: true,
        stickyStart: true,
        stickyStartOnPanel: 'panel-2',
        sortValue: (row) => names.type(row.typeId),
        render: (row) => <span className="text-accent">{names.type(row.typeId)}</span>,
      },
      {
        id: 'day',
        header: t('piPlan.page.tables.perDay'),
        align: 'right',
        sortValue: (row) => row.perDay,
        render: (row) => units(row.perDay),
      },
      {
        id: 'factories',
        header: t('piPlan.page.tables.factories'),
        align: 'right',
        sortValue: (row) => row.factories ?? 0,
        render: (row) => (row.factories === null ? '—' : formatCount(row.factories)),
      },
      { id: 'source', header: t('piPlan.page.tables.from'), sortValue: source, render: source },
    ];
    const exported: CsvColumn<NeedRow>[] = [
      { header: t('piPlan.flowTier'), value: (row) => `P${row.tier}` },
      { header: t('piPlan.legItem'), value: (row) => names.type(row.typeId) },
      { header: t('piPlan.page.tables.perDay'), value: (row) => row.perDay },
      { header: t('piPlan.page.tables.factories'), value: (row) => row.factories },
      { header: t('piPlan.page.tables.from'), value: source },
      { header: t('piPlan.page.tables.basis'), value: () => basis },
    ];
    return [shown, exported];
  }, [t, names, hub, basis]);
  const tableExport = useTableExport({ surface: 'pi-plan-flow', rows: needs, columns: csv });
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-text-dim">{basis}</p>
        <div className="flex shrink-0 items-center gap-2">
          <OnMapLink typeId={typeId} />
          <TableActionsMenu name={title} tableExport={tableExport} />
        </div>
      </div>
      <TableScroll>
        <DataTable
          {...tableExport.tableProps}
          label={title}
          columns={columns}
          rows={needs}
          rowKey={(row) => row.typeId}
          density="compact"
          responsive="table"
          rowHref={(row) => piProductHref(row.typeId, search)}
          rowContextMenu={(need, row) => (
            <ItemContextMenu
              typeId={need.typeId}
              itemName={names.type(need.typeId)}
              linksKeepBrowserMenu
            >
              {row}
            </ItemContextMenu>
          )}
        />
      </TableScroll>
    </div>
  );
}
