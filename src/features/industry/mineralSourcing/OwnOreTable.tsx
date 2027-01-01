import { useTranslation } from 'react-i18next';
import { DataTable, IskAmount, type DataTableColumn } from '@/components/ui';
import { Checkbox } from '@/components/ui/Checkbox';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { OreName } from './OreName';
import { OreOutputs } from './OreOutputs';
import { SoldMark } from './SoldMark';
import type { OwnedOre } from './useMineralSourcing';

export function OwnOreTable({
  ores,
  name,
  onToggle,
}: {
  ores: readonly OwnedOre[];
  name: (typeId: number) => string;
  onToggle: (typeId: number) => void;
}) {
  const { t } = useTranslation();
  const columns: DataTableColumn<OwnedOre>[] = [
    {
      id: 'ore',
      header: t('industry.minerals.oreColumn'),
      render: (o) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <label className="inline-flex min-h-6 items-center gap-2 pointer-coarse:min-h-11">
            <Checkbox checked={o.included} onChange={() => onToggle(o.typeId)} />
            <OreName typeId={o.typeId} name={name(o.typeId)} />
          </label>
          {o.sellGain > 0 && !(o.betterSold && !o.included) && <SoldMark gain={o.sellGain} />}
        </span>
      ),
    },
    {
      id: 'where',
      header: t('industry.minerals.whereColumn'),
      className: 'text-text-dim',
      render: (o) =>
        o.morePlaces > 0
          ? t('industry.minerals.wherePlus', { place: o.where, count: o.morePlaces })
          : o.where,
    },
    {
      id: 'units',
      header: t('industry.minerals.useColumn'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (o) =>
        t('industry.minerals.useOfOwned', {
          used: formatCount(o.unitsUsed),
          owned: formatCount(o.owned),
        }),
    },
    {
      id: 'gives',
      header: t('industry.minerals.givesColumn'),
      render: (o) =>
        o.betterSold && !o.included ? (
          <span className="text-warning">
            {t('industry.minerals.sellInstead', { amount: formatIsk(o.sellGain) })}
          </span>
        ) : o.unitsUsed > 0 ? (
          <OreOutputs outputs={o.outputs} name={name} />
        ) : (
          <span className="text-text-dim">
            {t(o.included ? 'industry.minerals.notNeeded' : 'industry.minerals.notUsed')}
          </span>
        ),
    },
    {
      id: 'sells',
      header: t('industry.minerals.sellsForColumn'),
      align: 'right',
      className: 'whitespace-nowrap',
      render: (o) => (o.sellsFor === null ? '—' : <IskAmount value={o.sellsFor} decimals={0} />),
    },
  ];
  return (
    <DataTable
      columns={columns}
      rows={ores}
      rowKey={(o) => o.typeId}
      label={t('industry.minerals.ownTitle')}
    />
  );
}
