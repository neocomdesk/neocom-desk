import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { IncompleteNotice, InfoTooltip } from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { linkedOfficeIds, officeStock } from '@/engine/pi/customsOfficeStock';
import { loadCharacterAssets } from '@/features/assets/assets';
import { loadTypeNames, loadTypeVolumes } from '@/features/character/typeNames';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useCustomsOfficeLinkMap } from '../customsOfficeLinks';
import { OfficeStockList } from '../OfficeStockList';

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
}: {
  characterId: number;
  planetId: number;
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
  const title = t('piColonies.customsOffice.title');
  return (
    <section className="space-y-2 border-t border-line p-3">
      <h4 className={`flex items-center gap-1.5 ${eyebrowClassName}`}>
        {title}
        <InfoTooltip
          label={t('common.aboutLabel', { label: title })}
          content={t('piColonies.customsOffice.help')}
        />
      </h4>
      {data ? (
        <div className="space-y-2 md:max-w-md">
          {data.truncated && <IncompleteNotice hint={t('piColonies.customsOffice.partial')} />}
          <OfficeStockList
            stock={data.stock}
            typeNames={data.typeNames}
            volumes={data.volumes}
            linked
          />
        </div>
      ) : (
        <p className="text-xs text-text-dim">{t('piColonies.customsOffice.unread')}</p>
      )}
    </section>
  );
}
