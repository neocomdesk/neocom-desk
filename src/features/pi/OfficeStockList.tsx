import { useTranslation } from 'react-i18next';
import { TypeIcon } from '@/components/ui';
import type { OfficeStockLine } from '@/engine/pi/customsOfficeStock';
import { formatCount } from '@/lib/formatCount';
import { typeNameOr } from '@/lib/typeNameOr';
import { PiProductLink } from './PiProductLink';

export function OfficeStockList({
  stock,
  typeNames,
  volumes,
  linked = false,
}: {
  stock: readonly OfficeStockLine[];
  typeNames: ReadonlyMap<number, string>;
  volumes: ReadonlyMap<number, number>;
  linked?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-col gap-1">
      {stock.map(({ typeId, units }) => {
        const name = typeNameOr(t, typeNames.get(typeId), typeId);
        const volume = volumes.get(typeId);
        return (
          <li key={typeId} className="flex flex-wrap items-center gap-x-2 text-xs">
            <TypeIcon typeId={typeId} size={32} width={20} height={20} />
            <span className="min-w-0 flex-1 truncate">
              {linked ? <PiProductLink typeId={typeId}>{name}</PiProductLink> : name}
            </span>
            <span className="tabular-nums">
              {t('piColonies.expanded.storedUnits', { count: units })}
            </span>
            {volume !== undefined && (
              <span className="text-text-dim tabular-nums">
                {t('piColonies.expanded.broughtInM3', { m3: formatCount(units * volume) })}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
