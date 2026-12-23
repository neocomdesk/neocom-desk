import { formatCount } from '@/lib/formatCount';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { useTableExport } from '@/components/ui/useTableExport';
import { JITA, type Place } from './piRedesignFixtures';
import { SystemName } from './piRedesignParts';
import { COOLANT, type Scenario } from './piRedesignScenario';

interface Leg {
  route: string;
  to?: Place;
  item: string;
  m3: number;
  jumps: string;
}

interface Need {
  item: string;
  perDay: number;
  factories: number | null;
  source: string;
}

const LEG_COLUMNS: DataTableColumn<Leg>[] = [
  {
    id: 'route',
    header: 'Route',
    primary: true,
    sortValue: (leg) => leg.route,
    render: (leg) =>
      leg.to ? (
        <>
          Tanoo I → <SystemName place={leg.to} />
        </>
      ) : (
        leg.route
      ),
  },
  { id: 'item', header: 'Item', sortValue: (leg) => leg.item, render: (leg) => leg.item },
  {
    id: 'm3',
    header: 'm³ a trip',
    align: 'right',
    sortValue: (leg) => leg.m3,
    render: (leg) => formatCount(leg.m3),
  },
  {
    id: 'jumps',
    header: 'Jumps',
    align: 'right',
    sortValue: (leg) => leg.jumps,
    render: (leg) => leg.jumps,
  },
];

const NEED_COLUMNS: DataTableColumn<Need>[] = [
  {
    id: 'item',
    header: 'Item',
    primary: true,
    sortValue: (need) => need.item,
    render: (need) => need.item,
  },
  {
    id: 'day',
    header: 'A day',
    align: 'right',
    sortValue: (need) => need.perDay,
    render: (need) => formatCount(need.perDay),
  },
  {
    id: 'factories',
    header: 'Factories',
    align: 'right',
    sortValue: (need) => need.factories ?? 0,
    render: (need) => need.factories ?? '—',
  },
  { id: 'source', header: 'From', sortValue: (need) => need.source, render: (need) => need.source },
];

const LEG_CSV = [
  { header: 'Route', value: (leg: Leg) => leg.route },
  { header: 'Item', value: (leg: Leg) => leg.item },
  { header: 'm3 per trip', value: (leg: Leg) => leg.m3 },
  { header: 'Jumps', value: (leg: Leg) => leg.jumps },
];

const NEED_CSV = [
  { header: 'Item', value: (need: Need) => need.item },
  { header: 'Per day', value: (need: Need) => need.perDay },
  { header: 'Factories', value: (need: Need) => need.factories },
  { header: 'From', value: (need: Need) => need.source },
];

export function HaulingTable({ scenario }: { scenario: Scenario }) {
  const rows: Leg[] = [
    {
      route: 'Tanoo V → Tanoo I',
      item: 'Electrolytes',
      m3: scenario.inputVolume,
      jumps: 'same system',
    },
    { route: 'Tanoo I → Jita', to: JITA, item: 'Coolant', m3: scenario.outputVolume, jumps: '19' },
  ];
  const tableExport = useTableExport({ surface: 'pi-plan-hauling', rows, columns: LEG_CSV });
  return (
    <div className="space-y-1">
      <div className="flex justify-end">
        <TableActionsMenu name="Hauling" tableExport={tableExport} />
      </div>
      <DataTable
        {...tableExport.tableProps}
        label="Hauling for Coolant"
        columns={LEG_COLUMNS}
        rows={rows}
        rowKey={(leg) => leg.route}
        density="compact"
        responsive="table"
      />
    </div>
  );
}

export function NeedsTable({ scenario }: { scenario: Scenario }) {
  const { inputsADay, made, factories, supply } = scenario;
  const p1Factories = Math.ceil(inputsADay / 960);
  const rows: Need[] = [
    { item: 'Coolant', perDay: made, factories, source: supply[COOLANT].planet },
    { item: 'Electrolytes', perDay: inputsADay, factories: p1Factories, source: 'Tanoo V' },
    { item: 'Water', perDay: inputsADay, factories: p1Factories, source: 'Tanoo I' },
    {
      item: 'Ionic Solutions',
      perDay: inputsADay * 150,
      factories: null,
      source: 'Tanoo V, extracted',
    },
    {
      item: 'Aqueous Liquids',
      perDay: inputsADay * 150,
      factories: null,
      source: 'Tanoo I, extracted',
    },
  ];
  const tableExport = useTableExport({ surface: 'pi-plan-flow', rows, columns: NEED_CSV });
  return (
    <div className="space-y-1">
      <div className="flex justify-end">
        <TableActionsMenu name="Everything Coolant needs" tableExport={tableExport} />
      </div>
      <DataTable
        {...tableExport.tableProps}
        label="Everything Coolant needs"
        columns={NEED_COLUMNS}
        rows={rows}
        rowKey={(need) => need.item}
        density="compact"
        responsive="table"
      />
    </div>
  );
}
