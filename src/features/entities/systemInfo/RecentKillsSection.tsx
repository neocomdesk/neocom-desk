import { useTranslation } from 'react-i18next';
import { IskAmount, TypeIcon } from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { formatAge } from '@/lib/age';
import { cx } from '@/lib/cx';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import { loadTypes } from '@/sde/loadSde';
import { openKillmail } from '@/stores/entityInfoNavigator';
import { InfoSection } from './InfoSection';
import type { SystemKillsLoad } from './useSystemKills';
import { ZkillGate } from './ZkillGate';

const PICTURE_CLASS = 'size-14 shrink-0 md:size-20';

export function RecentKillsSection({ load }: { load: SystemKillsLoad }) {
  const { t } = useTranslation();
  const types = useAsyncLoad(loadTypes).data;
  const now = useNow();
  return (
    <InfoSection title={t('placeInfo.system.recentKills')} meta={t('placeInfo.system.zkillSource')}>
      <ZkillGate load={load}>
        {(summary) =>
          summary.recent.length === 0 ? (
            <p className="text-sm text-text-dim">{t('placeInfo.system.noLosses')}</p>
          ) : (
            <ul className="grid gap-2 md:grid-cols-3 lg:grid-cols-5">
              {summary.recent.map((row) => (
                <li
                  key={row.killmailId}
                  className="flex items-center overflow-hidden rounded-xs border border-line bg-panel-2"
                >
                  {row.shipTypeId === null ? (
                    <span
                      className={cx(
                        PICTURE_CLASS,
                        'flex items-center justify-center text-text-faint'
                      )}
                    >
                      <Icon.Container aria-hidden="true" size={Icon.ICON_SIZE.lg} />
                    </span>
                  ) : (
                    <TypeIcon typeId={row.shipTypeId} size={128} className={PICTURE_CLASS} />
                  )}
                  <div className="flex min-w-0 flex-1 items-baseline justify-between gap-2 p-2 md:block">
                    <button
                      type="button"
                      onClick={() => openKillmail(row.killmailId, row)}
                      className={cx(inlineLinkClassName, 'min-w-0 max-w-full truncate text-sm')}
                    >
                      {(row.shipTypeId !== null && types?.[String(row.shipTypeId)]?.name) ||
                        t('placeInfo.system.unknownShip')}
                    </button>
                    <p className="flex shrink-0 flex-wrap justify-between gap-x-3 text-xs">
                      <span className="tabular-nums">
                        {row.value !== null && <IskAmount value={row.value} decimals={0} />}
                      </span>
                      <span className="whitespace-nowrap text-right text-text-dim max-md:min-w-8">
                        {formatAge(now - row.time, t)}
                      </span>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </ZkillGate>
    </InfoSection>
  );
}
