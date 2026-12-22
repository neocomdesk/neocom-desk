import { useTranslation } from 'react-i18next';
import { TypeIcon } from '@/components/ui';
import type { PiData } from '@/sde/types';
import type { ColonyForecast } from '@/engine/pi/forecast';
import { eveWhen } from '@/lib/eveTime';
import { HOUR_MS } from '@/lib/age';
import { typeNameOr } from '@/lib/typeNameOr';
import { hoursLabel } from './coloniesFormat';

function Line({
  typeId,
  name,
  children,
}: {
  typeId: number;
  name: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-x-3 py-1.5 text-xs">
      <TypeIcon typeId={typeId} size={32} width={20} height={20} />
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1 leading-5">
        <span className="min-w-0 flex-1 max-md:basis-full">{name}</span>
        {children}
      </div>
    </li>
  );
}

export function ColonyForecastSection({
  forecast,
  nowMs,
  pi,
  typeNames,
  schematicNames,
}: {
  forecast: ColonyForecast;
  nowMs: number;
  pi: PiData;
  typeNames: ReadonlyMap<number, string>;
  schematicNames: ReadonlyMap<number, string>;
}) {
  const { t } = useTranslation();
  const { fills, factories, horizonMs, hasExtractors, snapshotMs } = forecast;
  const intro = t('piColonies.forecast.intro', {
    age: hoursLabel((nowMs - snapshotMs) / HOUR_MS),
  });
  const storeName = (typeId: number) => {
    const kind = pi.infrastructure.pinKindByTypeId[String(typeId)];
    if (kind === 'launchpad') return t('piColonies.expanded.launchpad');
    if (kind === 'storage') return t('piColonies.forecast.storage');
    return t('piColonies.expanded.commandCenter');
  };
  const left = (atMs: number) => hoursLabel((atMs - nowMs) / HOUR_MS);

  if (fills.length === 0 && factories.every((group) => group.dryAtMs === null)) {
    const quiet = !hasExtractors
      ? t('piColonies.forecast.quiet')
      : horizonMs > nowMs
        ? t('piColonies.forecast.quietUntilStop', { left: left(horizonMs) })
        : t('piColonies.forecast.quietStopped');
    return (
      <p className="border-b border-line p-3 text-xs text-text-dim">
        {quiet} {intro}
      </p>
    );
  }

  const when = (atMs: number, soon: string, now: string, urgentHours = 0) => (
    <>
      <span
        className={`tabular-nums ${atMs - nowMs < urgentHours * HOUR_MS ? 'text-danger' : 'text-warning'}`}
      >
        {atMs > nowMs ? t(soon, { left: left(atMs) }) : t(now)}
      </span>
      <span className="text-text-dim tabular-nums">{eveWhen(atMs, nowMs)}</span>
    </>
  );

  return (
    <div className="border-b border-line p-3">
      <p className="text-xs text-text-dim">{intro}</p>
      <ul className="divide-y divide-line">
        {fills.map((fill) => (
          <Line key={fill.pinId} typeId={fill.typeId} name={storeName(fill.typeId)}>
            {when(fill.atMs, 'piColonies.forecast.fullIn', 'piColonies.forecast.fullNow', 24)}
          </Line>
        ))}
        {factories.map((group) => (
          <Line
            key={group.schematicId}
            typeId={group.outputTypeId}
            name={t('piColonies.forecast.factories', {
              count: group.count,
              product:
                schematicNames.get(group.schematicId) ??
                typeNameOr(t, typeNames.get(group.outputTypeId), group.outputTypeId),
            })}
          >
            {group.dryAtMs === null ? (
              <span className="text-text-dim">
                {t(hasExtractors ? 'piColonies.forecast.fedUntilStop' : 'piColonies.forecast.fed')}
              </span>
            ) : (
              <>
                {when(group.dryAtMs, 'piColonies.forecast.dryIn', 'piColonies.forecast.dryNow')}
                {group.missingTypeId !== null && (
                  <span className="text-text-dim">
                    {t('piColonies.forecast.outOf', {
                      input: typeNameOr(t, typeNames.get(group.missingTypeId), group.missingTypeId),
                    })}
                  </span>
                )}
              </>
            )}
          </Line>
        ))}
      </ul>
    </div>
  );
}
