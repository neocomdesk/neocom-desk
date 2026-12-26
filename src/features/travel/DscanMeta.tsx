import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useCallback } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { IskAmount, Spinner } from '@/components/ui';
import type { HoleSizeRead } from '@/engine/pilotList/dscanHoleSize';
import { buildWorth, type HullCount } from '@/engine/pilotList/dscanWorth';
import { useMarketHub } from '@/features/market/hub';
import { formatNumber } from '@/lib/numberLocale';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';
import { getHubPrices } from '@/market/prices';
import { holeSizeCounts } from './useHoleSizes';

const SHOWN_LINES = 4;

const hullsKey = (hulls: readonly HullCount[]) =>
  hulls.map((h) => `${h.typeId}x${h.count}`).join(',');

const cardClassName = 'space-y-1 rounded-xs border border-line p-3';
const captionClassName = eyebrowClassName;

export function DscanMeta({
  hulls,
  names,
  holes,
}: {
  hulls: readonly HullCount[];
  names: ReadonlyMap<number, string>;
  holes: HoleSizeRead | null;
}) {
  const { t } = useTranslation();
  const hubId = useMarketHub((s) => s.value);
  const hub = getTradeHub(hubId) ?? DEFAULT_TRADE_HUB;
  const key = `${hub.stationId}|${hullsKey(hulls)}`;
  const loader = useCallback(
    async () =>
      getHubPrices(
        hub,
        hulls.map((h) => h.typeId)
      )
        .then((found) => new Map([...found].map(([typeId, agg]) => [typeId, agg.sellMin])))
        .catch(() => new Map<number, number | null>()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]
  );
  const prices = useKeyedLoad(key, loader);

  const worth = prices.status === 'ready' ? buildWorth(hulls, prices.data) : null;
  return (
    <section aria-label={t('travel.pilot.dscan.worth.title')} className={cardClassName}>
      <h3 className={captionClassName}>{t('travel.pilot.dscan.worth.title')}</h3>
      {worth === null ? (
        <Spinner size="sm" showLabel className="text-sm" />
      ) : (
        <table className="w-full text-sm">
          <tbody>
            {worth.lines.slice(0, SHOWN_LINES).map((line) => (
              <tr key={line.typeId}>
                <td className="py-0.5">
                  {line.count} × {names.get(line.typeId) ?? `#${line.typeId}`}
                </td>
                <td className="py-0.5 text-right tabular-nums">
                  {line.total === null ? (
                    <span className="text-text-dim">{t('travel.pilot.dscan.worth.noPrice')}</span>
                  ) : (
                    <Trans
                      i18nKey="travel.pilot.dscan.worth.isk"
                      components={{ isk: <IskAmount value={line.total} decimals={0} /> }}
                    />
                  )}
                </td>
              </tr>
            ))}
            <tr className="border-t border-line font-semibold">
              <td className="py-0.5">{t('travel.pilot.dscan.worth.total')}</td>
              <td className="py-0.5 text-right tabular-nums">
                <Trans
                  i18nKey="travel.pilot.dscan.worth.isk"
                  components={{ isk: <IskAmount value={worth.total} decimals={0} /> }}
                />
              </td>
            </tr>
          </tbody>
        </table>
      )}
      <p className="text-xs text-text-dim">
        {worth !== null && worth.unpriced > 0
          ? t('travel.pilot.dscan.worth.unpriced', { count: worth.unpriced })
          : null}{' '}
        {t('travel.pilot.dscan.worth.note', { hub: hub.systemName })}
      </p>
      {holes !== null && <HoleSizes read={holes} />}
    </section>
  );
}

function HoleSizes({ read }: { read: HoleSizeRead }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-0.5 border-t border-line pt-2 text-sm">
      <h4 className={captionClassName}>{t('travel.pilot.dscan.worth.holes.title')}</h4>
      <p className="tabular-nums">{holeSizeCounts(t, read)}</p>
      {read.massKg > 0 && (
        <p className="text-text-dim">
          {t('travel.pilot.dscan.worth.holes.mass', {
            mass: formatNumber(Math.floor(read.massKg / 1000)),
          })}
          {read.shipsWithoutMass > 0 &&
            ` ${t('travel.pilot.dscan.worth.holes.massLeftOut', { count: read.shipsWithoutMass })}`}
        </p>
      )}
    </div>
  );
}
