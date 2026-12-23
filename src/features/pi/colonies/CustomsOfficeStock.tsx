import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { IncompleteNotice, TypeIcon } from '@/components/ui';
import { linkedOfficeIds, officeStock } from '@/engine/pi/customsOfficeStock';
import { loadCharacterAssets } from '@/features/assets/assets';
import { loadTypeNames, loadTypeVolumes } from '@/features/character/typeNames';
import { formatCount } from '@/lib/formatCount';
import { typeNameOr } from '@/lib/typeNameOr';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { PiData } from '@/sde/types';
import { useCustomsOfficeLinkMap } from '../customsOfficeLinks';

async function loadOfficeStock(characterId: number, officeIds: readonly number[]) {
  const { cached } = await loadCharacterAssets(characterId);
  if (!cached) return null;
  const stock = officeStock(cached.data, officeIds);
  const typeIds = stock.map((line) => line.typeId);
  const [typeNames, volumes] = await Promise.all([
    loadTypeNames(typeIds),
    loadTypeVolumes(typeIds),
  ]);
  return { stock, typeNames, volumes, truncated: cached.truncated };
}

export function CustomsOfficeStock({
  characterId,
  planetId,
  pi,
}: {
  characterId: number;
  planetId: number;
  pi: PiData | null;
}) {
  const { t } = useTranslation();
  const offices = linkedOfficeIds(useCustomsOfficeLinkMap(), planetId).join(',');
  const load = useCallback(
    () => loadOfficeStock(characterId, offices.split(',').map(Number)),
    [characterId, offices]
  );
  const { status, data } = useKeyedLoad(offices === '' ? null : `${characterId}|${offices}`, load);
  const failed = status === 'failed' || data === null;
  if (!failed && !data?.truncated && !data?.stock.length) return null;
  return (
    <div className="space-y-1">
      <h4 className="text-xs font-semibold">{t('piColonies.customsOffice.title')}</h4>
      {data ? (
        <>
          {data.truncated && <IncompleteNotice hint={t('piColonies.customsOffice.partial')} />}
          {data.stock.map(({ typeId, units }) => {
            const volume = pi?.schematics[String(typeId)]?.volume ?? data.volumes.get(typeId);
            return (
              <p key={typeId} className="flex items-center gap-2 text-xs">
                <TypeIcon typeId={typeId} size={32} width={20} height={20} />
                {typeNameOr(t, data.typeNames.get(typeId), typeId)}
                <span className="text-text-dim tabular-nums">
                  {volume === undefined
                    ? t('piColonies.expanded.storedUnits', { count: units })
                    : t('piColonies.page.officeLine', {
                        count: units,
                        m3: formatCount(units * volume),
                      })}
                </span>
              </p>
            );
          })}
        </>
      ) : (
        <p className="text-xs text-text-dim">{t('piColonies.customsOffice.unread')}</p>
      )}
    </div>
  );
}
