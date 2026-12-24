import { useCallback, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Spinner, TypeIcon } from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { Eyebrow } from '@/components/ui/Eyebrow';
import { topShips, type KillRecord } from '@/engine/pilotList/killActivity';
import type { LikelyFit, ShipUse } from '@/engine/pilotList/shipUse';
import { loadTypeNames } from '@/features/character/typeNames';
import { ItemInfoLink } from '@/features/entities';
import { cx } from '@/lib/cx';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { formatDateOnly } from '@/lib/timestamp';
import type { PilotTopShip } from '@/lib/zkillboard';
import { openKillmail } from '@/stores/entityInfoNavigator';
import { HULLS_SHOWN, type PilotIndexState } from './usePilotIndex';

const NO_NAMES: ReadonlyMap<number, string> = new Map();

interface Hull {
  shipTypeId: number;
  count: ReactNode;
  note?: ReactNode;
}

export function PilotShips({
  kills,
  flown,
  index = null,
}: {
  kills: readonly KillRecord[] | null;
  flown: readonly PilotTopShip[] | null;
  index?: PilotIndexState;
}) {
  const { t } = useTranslation();
  const recent = index !== null && index !== 'loading' && index.ships.length > 0 ? index : null;
  const flew = useMemo<Hull[]>(
    () =>
      recent !== null
        ? recent.ships.map((ship) => ({
            shipTypeId: ship.shipTypeId,
            count: <ShipUseCounts ship={ship} />,
            note: ship.fit && <LikelyFitNote fit={ship.fit} />,
          }))
        : (flown ?? [])
            .slice(0, HULLS_SHOWN)
            .map((ship) => ({ shipTypeId: ship.shipTypeId, count: ship.kills })),
    [flown, recent]
  );
  const killed = useMemo<Hull[]>(
    () =>
      kills === null
        ? []
        : topShips(
            kills.map((kill) => kill.victimShipTypeId),
            HULLS_SHOWN
          ),
    [kills]
  );

  const idKey = [...new Set([...flew, ...killed].map((hull) => hull.shipTypeId))]
    .sort((a, b) => a - b)
    .join(',');
  const loadNames = useCallback(() => loadTypeNames(idKey.split(',').map(Number)), [idKey]);
  const names = useKeptLoad(useKeyedLoad(idKey === '' ? null : idKey, loadNames)).data ?? NO_NAMES;

  if (index !== 'loading' && flew.length === 0 && killed.length === 0) return null;
  const day = (date: string) => formatDateOnly(new Date(`${date}T00:00:00Z`), 'UTC');
  const name = (id: number) => names.get(id) ?? t('common.unknownType', { id });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {index === 'loading' && flew.length === 0 ? (
        <section className="min-w-0 space-y-1.5" aria-label={t('travel.pilot.ships.used')}>
          <Eyebrow as="h3">{t('travel.pilot.ships.used')}</Eyebrow>
          <Spinner
            size="sm"
            showLabel
            label={t('travel.pilot.ships.loading')}
            className="text-xs"
          />
        </section>
      ) : (
        flew.length > 0 && (
          <HullColumn
            title={t(recent ? 'travel.pilot.ships.used' : 'travel.pilot.ships.flies')}
            hulls={flew}
            name={name}
            basis={
              recent
                ? [
                    t('travel.pilot.ships.usedBasis', {
                      from: day(recent.from),
                      through: day(recent.through),
                    }),
                    recent.missingDays > 0 &&
                      t('travel.pilot.ships.usedMissing', { count: recent.missingDays }),
                  ]
                    .filter(Boolean)
                    .join(' ')
                : t('travel.pilot.ships.fliesBasis')
            }
          />
        )
      )}
      {killed.length > 0 && kills !== null && (
        <HullColumn
          title={t('travel.pilot.ships.killed')}
          hulls={killed}
          name={name}
          basis={t('travel.pilot.activity.basis', { count: kills.length })}
        />
      )}
    </div>
  );
}

function ShipUseCounts({ ship }: { ship: ShipUse }) {
  const { t } = useTranslation();
  return (
    <span className="flex gap-2.5 text-right">
      <span>{ship.kills > 0 && t('travel.pilot.ships.kills', { count: ship.kills })}</span>
      <span className="min-w-12">
        {ship.losses > 0 && t('travel.pilot.ships.lost', { count: ship.losses })}
      </span>
    </span>
  );
}

function LikelyFitNote({ fit }: { fit: LikelyFit }) {
  const { t } = useTranslation();
  const alone = fit.alike === 1;
  const basis =
    fit.source === 'corpmates'
      ? t('travel.pilot.ships.fitCorpmates', { alike: fit.alike, count: fit.of })
      : fit.of === 1
        ? t('travel.pilot.ships.fitOnlyLoss')
        : alone
          ? t('travel.pilot.ships.fitNoneAlike', { count: fit.of })
          : t('travel.pilot.ships.fitAlike', { alike: fit.alike, count: fit.of });
  return (
    <>
      <button
        type="button"
        className={cx(inlineLinkClassName, 'inline-flex min-h-6 items-center')}
        onClick={() => openKillmail(fit.killmailId)}
      >
        {t(alone ? 'travel.pilot.ships.lastFit' : 'travel.pilot.ships.likelyFit')}
      </button>{' '}
      <span className="text-text-dim">{basis}</span>
    </>
  );
}

function HullColumn({
  title,
  hulls,
  name,
  basis,
}: {
  title: string;
  hulls: Hull[];
  name: (id: number) => string;
  basis: string;
}) {
  return (
    <section className="min-w-0 space-y-1.5" aria-label={title}>
      <Eyebrow as="h3">{title}</Eyebrow>
      <ul className="space-y-1 text-sm">
        {hulls.map((hull) => (
          <li key={hull.shipTypeId} className="flex items-center gap-2">
            <TypeIcon
              typeId={hull.shipTypeId}
              size={32}
              width={20}
              height={20}
              className="rounded-xs border border-line"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="min-w-0 flex-1 truncate">
                  <ItemInfoLink typeId={hull.shipTypeId}>{name(hull.shipTypeId)}</ItemInfoLink>
                </span>
                <span className="shrink-0 text-xs text-text-dim tabular-nums">{hull.count}</span>
              </div>
              {hull.note && <p className="text-xs">{hull.note}</p>}
            </div>
          </li>
        ))}
      </ul>
      <p className="text-[0.6875rem] text-text-dim">{basis}</p>
    </section>
  );
}
