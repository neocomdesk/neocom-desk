import { useDeferredValue, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Disclosure } from '@/components/ui';
import { PlaceLink } from '@/features/entities';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { DetailColumn, DetailColumns, DetailItem, OpenRow } from '../page/parts';
import { PlanetImage } from '../PlanetImage';
import type { PlanAdvice } from '../planAdviceModel';
import { usePiSettings } from '../piSettings';
import { useAccountPlan } from '../useAccountPlan';
import { planetList, typeList, units } from '../piText';
import { buildMixView, type MixChange } from './improveView';
import type { PlanPage } from './planPage';
import { gainText, isk, mixHow, morePerDayText, thinSalesText, uniqueTypes } from './planPageText';
import { Art, DetailActions, ProductMenu } from './planParts';

function MixDetail({ change, page }: { change: MixChange; page: PlanPage }) {
  const { t } = useTranslation();
  const { names, hub, snapshot } = page;
  const typeOf = new Map(
    snapshot.colonies.map(({ planet_id, planet_type }) => [planet_id, planet_type])
  );
  const image = (planetId: number) => {
    const type = typeOf.get(planetId);
    return type && <PlanetImage type={type} size={20} />;
  };
  const end = (from: MixChange['hauls'][number]['from']) =>
    from === 'hub' ? hub.systemName : names.planet(from);
  const replaced = change.insteadOf.filter(({ typeIds }) => typeIds.length > 0);
  return (
    <DetailColumns>
      <DetailColumn heading={t('piPlan.page.mix.makeOn')}>
        <ul>
          <DetailItem icon={image(change.hostId)} text={names.planet(change.hostId)} />
        </ul>
      </DetailColumn>
      {change.hauls.length > 0 && (
        <DetailColumn heading={t('piPlan.page.fact.haul')}>
          <ul>
            {change.hauls.map((move) => (
              <DetailItem
                key={`${move.from}-${move.to}-${move.typeId}`}
                icon={<Art typeId={move.typeId} size={20} />}
                text={names.type(move.typeId)}
                detail={`${end(move.from)} → ${names.planet(move.to)}`}
                figure={t('piPlan.page.m3PerWeek', { m3: units(move.m3PerWeek) })}
              />
            ))}
          </ul>
        </DetailColumn>
      )}
      {change.buys.length > 0 && (
        <DetailColumn heading={t('piPlan.page.mix.buy')}>
          <ul>
            {uniqueTypes(change.buys).map((typeId) => (
              <DetailItem
                key={typeId}
                icon={<Art typeId={typeId} size={20} />}
                text={names.type(typeId)}
                detail={<PlaceLink id={hub.systemId}>{hub.systemName}</PlaceLink>}
              />
            ))}
          </ul>
        </DetailColumn>
      )}
      {replaced.length > 0 && (
        <DetailColumn heading={t('piPlan.page.mix.insteadOf')}>
          <ul>
            {replaced.map(({ planetId, typeIds }) => (
              <DetailItem
                key={planetId}
                icon={image(planetId)}
                text={typeList(names, typeIds)}
                detail={
                  change.skipsQuickWinsOf.includes(planetId)
                    ? `${names.planet(planetId)} · ${t('piPlan.page.mix.skip')}`
                    : names.planet(planetId)
                }
              />
            ))}
          </ul>
        </DetailColumn>
      )}
      {change.thin && (
        <DetailColumn heading={t('piPlan.page.fact.sales')}>
          <p className="py-1 text-xs text-warning">
            {thinSalesText(t, change.thin, hub.regionName)}
          </p>
        </DetailColumn>
      )}
    </DetailColumns>
  );
}

function MixRow({
  change,
  page,
  open,
  onToggle,
}: {
  change: MixChange;
  page: PlanPage;
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const { names, planProduct } = page;
  const name = names.type(change.typeId);
  return (
    <ProductMenu typeId={change.typeId} name={name}>
      <div className="border-t border-line first:border-t-0">
        <OpenRow
          open={open}
          onToggle={onToggle}
          className="min-h-14 py-2"
          detail={
            <div className="space-y-3">
              <MixDetail change={change} page={page} />
              <DetailActions>
                <Button size="sm" onClick={() => planProduct(change.typeId)}>
                  {t('piPlan.page.planProduct')}
                </Button>
              </DetailActions>
            </div>
          }
        >
          <span className="flex w-10 shrink-0 justify-center">
            <Art typeId={change.typeId} />
          </span>
          <span className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 lg:grid-cols-[13rem_1fr_9rem]">
            <span className="text-sm font-semibold text-accent">{name}</span>{' '}
            <span className="order-3 col-span-2 text-sm lg:order-2 lg:col-span-1">
              {mixHow(t, change)}{' '}
              <span className="block text-xs text-text-dim">
                {planetList(names, change.planetIds)}
                {change.thin && (
                  <span className="text-warning">{` · ${t('piPlan.page.flag.thin')}`}</span>
                )}
              </span>
            </span>{' '}
            <span className="order-2 text-right text-xs text-success tabular-nums lg:order-3">
              {gainText(t, change.gainPerDay)}
            </span>
          </span>
        </OpenRow>
      </div>
    </ProductMenu>
  );
}

function Mix({ advice, page }: { advice: PlanAdvice; page: PlanPage }) {
  const { t } = useTranslation();
  const { haulBetweenPlanets, buyTiers } = usePiSettings((state) => state.value);
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const { plan, failed } = useAccountPlan(advice, page.snapshot.pi, {
    haul: haulBetweenPlanets ?? false,
    buyTiers,
    regionId: page.hub.regionId,
  });
  const mix = useMemo(() => buildMixView(advice, plan), [advice, plan]);
  if (failed) {
    return (
      <p className="border-t border-line px-3 py-2 text-xs text-text-dim">
        {t('piPlan.account.failed')}
      </p>
    );
  }
  if (!mix) return null;
  return (
    <Disclosure
      label={t('piPlan.account.title')}
      trailing={morePerDayText(t, mix.morePerDay)}
      expanded={shown}
      onToggle={() => setShown(!shown)}
      className="border-t border-line"
    >
      <p className="px-3 py-2 text-xs text-text-dim">
        {[
          t('piPlan.page.mix.intro', { isk: isk(mix.totalPerDay) }),
          mix.unknownCount > 0 && t('piPlan.page.improve.leftOut', { count: mix.unknownCount }),
        ]
          .filter((part) => !!part)
          .join(' · ')}
      </p>
      {mix.changes.map((change) => (
        <MixRow
          key={`${change.typeId}-${change.hostId}`}
          change={change}
          page={page}
          open={open === change.hostId}
          onToggle={() => setOpen(open === change.hostId ? null : change.hostId)}
        />
      ))}
    </Disclosure>
  );
}

export function BestMix({ advice, page }: { advice: PlanAdvice; page: PlanPage }) {
  const painted = useDeferredValue(true, false);
  const hydrated = useHydratedStore(usePiSettings);
  return painted && hydrated ? <Mix advice={advice} page={page} /> : null;
}
