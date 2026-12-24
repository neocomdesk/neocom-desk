import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TypeIcon } from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { Eyebrow } from '@/components/ui/Eyebrow';
import type { LikelyFit, ShipUse } from '@/engine/pilotList/shipUse';
import { ItemInfoLink } from '@/features/entities';
import { cx } from '@/lib/cx';
import { openKillmail } from '@/stores/entityInfoNavigator';

export interface Hull {
  shipTypeId: number;
  count: ReactNode;
  note?: ReactNode;
}

export function ShipUseCounts({ ship }: { ship: ShipUse }) {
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

export function LikelyFitNote({ fit }: { fit: LikelyFit }) {
  const { t } = useTranslation();
  const alone = fit.alike === 1;
  const basis =
    fit.source === 'group'
      ? t('killReport.fitAlike', { alike: fit.alike, count: fit.of })
      : fit.source === 'corpmates'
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
        {t(
          fit.source === 'group'
            ? 'killReport.commonFit'
            : alone
              ? 'travel.pilot.ships.lastFit'
              : 'travel.pilot.ships.likelyFit'
        )}
      </button>{' '}
      <span className="text-text-dim">{basis}</span>
    </>
  );
}

export function HullColumn({
  title,
  hulls,
  name,
  basis,
}: {
  title: string;
  hulls: Hull[];
  name: (id: number) => string;
  basis?: string;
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
      {basis && <p className="text-[0.6875rem] text-text-dim">{basis}</p>}
    </section>
  );
}
