import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, EmptyState, Panel, SegmentedControl, Spinner } from '@/components/ui';
import type { PlanetType } from '@/engine/pi/goalTypes';
import type { RecipeFilter } from '@/engine/pi/planRecipes';
import { enumParam } from '@/lib/urlState';
import { useUrlParams } from '@/lib/useUrlState';
import { planetTypeCounts } from '../chainEstimateText';
import { factoryGroups } from '../findBestHowTo';
import {
  DetailColumn,
  DetailColumns,
  DetailItem,
  Facts,
  type Fact,
  Headline,
  HeadlineTitle,
  OpenRow,
  Tier,
} from '../page/parts';
import { PlanetImage } from '../PlanetImage';
import type { PlanAdvice } from '../planAdviceModel';
import { useChainEstimates } from '../useChainEstimates';
import { useHubTradesPerDay } from '../useHubTradesPerDay';
import { usePiPriceVsMedian } from '../usePiPriceVsMedian';
import { planetTypeName, typeList, units } from '../piText';
import {
  buildBestToBuildView,
  type AddPlanetRow,
  type AddPlanetView,
  type BestToBuildView,
  type BuildRow,
} from './bestToBuildView';
import type { PlanPage } from './planPage';
import {
  addPlanetMeta,
  FACTORY_COUNT,
  gainText,
  isk,
  perDayText,
  priceSpikeText,
  thinSalesText,
} from './planPageText';
import { Art, DetailActions, OnMapLink, PickRow, ProductMenu } from './planParts';

const PARAMS = {
  'fb.filter': enumParam<RecipeFilter>(['any', 'p1', 'p2'], 'any'),
  'fb.mode': enumParam<'picks' | 'all'>(['picks', 'all'], 'picks'),
};

function IdeaDetail({ row, page }: { row: BuildRow; page: PlanPage }) {
  const { t } = useTranslation();
  const { names, hub, snapshot } = page;
  const { howTo } = row;
  const own = snapshot.colonies.filter((colony) => row.ownPlanetIds.includes(colony.planet_id));
  const heads = howTo?.headsPerExtractor ?? null;
  const sell: Fact[] = [
    ...(row.unitsPerDay !== null
      ? [
          {
            key: 'makes',
            label: t('piPlan.page.fact.makes'),
            value: t('piPlan.page.unitsPerDay', { units: units(row.unitsPerDay) }),
          },
        ]
      : []),
    ...(row.m3PerWeek !== null
      ? [
          {
            key: 'haul',
            label: t('piPlan.page.fact.haul'),
            value: t('piPlan.page.m3PerWeek', { m3: units(row.m3PerWeek) }),
          },
        ]
      : []),
    ...(row.spikePct !== null
      ? [
          {
            key: 'price',
            label: t('piPlan.page.fact.price'),
            value: <span className="text-warning">{priceSpikeText(t, row.spikePct)}</span>,
          },
        ]
      : []),
    ...(row.thin
      ? [
          {
            key: 'sales',
            label: t('piPlan.page.fact.sales'),
            value: (
              <span className="text-warning">{thinSalesText(t, row.thin, hub.regionName)}</span>
            ),
          },
        ]
      : []),
  ];
  return (
    <DetailColumns>
      {howTo && (
        <>
          <DetailColumn heading={t('piPlan.page.stage.extract')}>
            <ul>
              {howTo.extractors.map((raw) => (
                <DetailItem
                  key={raw.typeId}
                  icon={<Art typeId={raw.typeId} size={20} />}
                  text={names.type(raw.typeId)}
                  detail={t('piPlan.find.setupExtractors', { count: raw.count })}
                  figure={
                    heads !== null &&
                    t(raw.count === 1 ? 'piShared.heads' : 'piShared.headsEach', { count: heads })
                  }
                />
              ))}
            </ul>
          </DetailColumn>
          <DetailColumn heading={t('piPlan.page.fact.build')}>
            <ul>
              {factoryGroups(howTo.factories).map((group) => (
                <DetailItem
                  key={`${group.kind}-${group.typeIds[0]}`}
                  icon={<Art typeId={group.typeIds[0]} size={20} />}
                  text={typeList(names, group.typeIds)}
                  detail={t(FACTORY_COUNT[group.kind], { count: group.count })}
                />
              ))}
            </ul>
          </DetailColumn>
        </>
      )}
      <DetailColumn heading={t('piPlan.page.fact.planet')}>
        <ul>
          {own.length > 0
            ? own.map((colony) => (
                <DetailItem
                  key={colony.planet_id}
                  icon={<PlanetImage type={colony.planet_type} size={20} />}
                  text={names.planet(colony.planet_id)}
                  detail={planetTypeName(t, colony.planet_type)}
                />
              ))
            : row.hostTypes.map((type) => (
                <DetailItem
                  key={type}
                  icon={<PlanetImage type={type} size={20} />}
                  text={planetTypeName(t, type)}
                />
              ))}
        </ul>
      </DetailColumn>
      {sell.length > 0 && (
        <DetailColumn heading={t('piPlan.page.sell')}>
          <Facts facts={sell} />
        </DetailColumn>
      )}
    </DetailColumns>
  );
}

function IdeaRow({ row, page }: { row: BuildRow; page: PlanPage }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const name = page.names.type(row.typeId);
  const flags = [
    row.spikePct !== null && t('piPlan.page.flag.spike'),
    row.thin && t('piPlan.page.flag.thin'),
  ].filter((flag) => !!flag);
  return (
    <ProductMenu typeId={row.typeId} name={name}>
      <div className="border-t border-line first:border-t-0">
        <OpenRow
          open={open}
          onToggle={() => setOpen(!open)}
          className="min-h-12 py-1.5"
          detail={
            <div className="space-y-3">
              <IdeaDetail row={row} page={page} />
              <DetailActions>
                <Button size="sm" onClick={() => page.show({ kind: 'how', recipe: row.recipe })}>
                  {t('piPlan.page.build.showHow')}
                </Button>
                <OnMapLink typeId={row.typeId} />
              </DetailActions>
            </div>
          }
        >
          <Art typeId={row.typeId} />
          <span className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 lg:grid-cols-[1fr_12rem_7rem_7rem]">
            <span className="flex min-w-0 items-center gap-2">
              <span className="text-sm font-semibold text-accent">{name}</span>{' '}
              <Tier tier={row.tier} />
            </span>{' '}
            <span className="order-3 col-span-2 flex flex-wrap items-center gap-x-2 text-xs lg:order-2 lg:col-span-1">
              <PlanetImage type={row.planetType} size={20} />
              {planetTypeName(t, row.planetType)}{' '}
              {flags.length > 0 && <span className="text-warning">{flags.join(' · ')}</span>}
            </span>{' '}
            <span className="text-right text-xs text-text-dim tabular-nums max-lg:hidden lg:order-3">
              {row.m3PerWeek !== null &&
                t('piPlan.page.m3PerWeekShort', { m3: units(row.m3PerWeek) })}
            </span>{' '}
            <span className="order-2 text-right text-sm font-semibold tabular-nums lg:order-4">
              {isk(row.iskPerDay)}
              <span className="text-xs font-normal text-text-dim">{t('piPlan.page.aDay')}</span>
            </span>
          </span>
        </OpenRow>
      </div>
    </ProductMenu>
  );
}

function NewProducts({ row, page }: { row: AddPlanetRow; page: PlanPage }) {
  const { t } = useTranslation();
  if (row.unlocks.length === 0) return t('piPlan.page.add.nothingNew');
  return (
    <>
      <span className="lg:w-32">
        {t('piPlan.page.add.newProducts', { count: row.unlocks.length })}
      </span>{' '}
      {row.best && (
        <span className="flex items-center gap-1.5">
          <Art typeId={row.best.typeId} size={20} />
          {t('piPlan.page.add.best', { product: page.names.type(row.best.typeId) })}
        </span>
      )}
    </>
  );
}

function ChainPlanets({ types }: { types: readonly PlanetType[] }) {
  const { t } = useTranslation();
  return planetTypeCounts(t, types).map(({ type, label }) => (
    <span key={type} className="flex items-center gap-1.5">
      <PlanetImage type={type} size={20} />
      {label}{' '}
    </span>
  ));
}

function AddPlanet({ view, page }: { view: AddPlanetView; page: PlanPage }) {
  const { t } = useTranslation();
  if (view.rows.length === 0) return null;
  return (
    <Panel
      title={t('piPlan.chains.whatIfTitle')}
      meta={addPlanetMeta(t, view, page.names)}
      wrapMeta
      padded={false}
    >
      {view.rows.map((row) => (
        <PickRow
          key={row.planetType}
          name={planetTypeName(t, row.planetType)}
          onClick={() => page.show({ kind: 'planet', type: row.planetType })}
          art={<PlanetImage type={row.planetType} size={32} />}
          note={<NewProducts row={row} page={page} />}
          figure={row.gainPerDay === null ? '' : gainText(t, row.gainPerDay)}
          good={(row.gainPerDay ?? 0) > 0}
        />
      ))}
    </Panel>
  );
}

const CHAINS_SHOWN = 3;

function BiggerChains({
  chains: { rows, pending },
  page,
}: {
  chains: NonNullable<BestToBuildView['biggerChains']>;
  page: PlanPage;
}) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  return (
    <Panel title={t('piPlan.chains.title')} meta={t('piPlan.page.build.chainsMeta')} padded={false}>
      {(all ? rows : rows.slice(0, CHAINS_SHOWN)).map((chain) => (
        <PickRow
          key={chain.typeId}
          name={page.names.type(chain.typeId)}
          onClick={() => page.show({ kind: 'chain', typeId: chain.typeId })}
          art={<Art typeId={chain.typeId} />}
          note={<ChainPlanets types={chain.estimate.planets} />}
          figure={perDayText(t, chain.estimate.iskPerDay)}
        />
      ))}
      {pending && (
        <Spinner
          size="sm"
          showLabel
          label={t('piPlan.chains.pricing')}
          className="border-t border-line px-3 py-2 text-xs first:border-t-0"
        />
      )}
      {!pending && rows.length === 0 && (
        <p className="px-3 py-2 text-xs text-text-dim">{t('piPlan.chains.noneBuildable')}</p>
      )}
      {!pending && rows.length > CHAINS_SHOWN && (
        <div className="border-t border-line p-2">
          <Button size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
            {t(all ? 'piPlan.page.build.fewer' : 'piPlan.page.build.more')}
          </Button>
        </div>
      )}
    </Panel>
  );
}

export function BestToBuild({ advice, page }: { advice: PlanAdvice; page: PlanPage }) {
  const { t } = useTranslation();
  const { snapshot, hub } = page;
  const { pi, colonies } = snapshot;
  const [{ 'fb.filter': filter, 'fb.mode': mode }, setParams] = useUrlParams(PARAMS);
  const more = mode === 'all';
  const hasColonies = colonies.length > 0;
  const chainOf = useChainEstimates(hasColonies ? advice.chainBasis : null, pi);
  const input = useMemo(
    () => ({ advice, pi, colonies, filter, chainOf }),
    [advice, pi, colonies, filter, chainOf]
  );
  const ranked = useMemo(() => buildBestToBuildView(input), [input]);
  const shownIds = useMemo(
    () => [...ranked.top, ...(more ? ranked.rest : [])].map((row) => row.typeId),
    [ranked, more]
  );
  const { trades } = useHubTradesPerDay(shownIds, hub.regionId);
  const vsMedianPct = usePiPriceVsMedian(shownIds, hub.regionId);
  const view = useMemo(
    () => buildBestToBuildView({ ...input, tradesPerDay: trades, vsMedianPct }),
    [input, trades, vsMedianPct]
  );
  const rows = more ? [...view.top, ...view.rest] : view.top;
  const notes = [
    view.unpricedCount > 0 &&
      t('piPlan.find.unpriced', { count: view.unpricedCount, hub: hub.systemName }),
    view.needsHigherCcCount > 0 &&
      t('piPlan.page.build.higherCc', { count: view.needsHigherCcCount }),
  ].filter((note) => note !== false);
  return (
    <>
      <Headline
        aside={
          <SegmentedControl
            label={t('piPlan.find.make')}
            size="sm"
            uppercase={false}
            value={filter}
            onChange={(next) => setParams({ 'fb.filter': next })}
            options={[
              { value: 'any', label: t('piPlan.page.build.any') },
              { value: 'p1', label: 'P1' },
              { value: 'p2', label: 'P2' },
            ]}
          />
        }
      >
        <HeadlineTitle>
          {t(hasColonies ? 'piPlan.page.build.titleOwn' : 'piPlan.page.build.titleAny')}
        </HeadlineTitle>
        <p className="text-xs text-text-dim">{t('piPlan.page.build.sub')}</p>
      </Headline>
      <Panel padded={false}>
        {rows.length === 0 && (
          <EmptyState
            variant="inline"
            title={
              view.unpricedCount > 0
                ? t('piPlan.find.noneFitPrices', { hub: hub.systemName })
                : t('piPlan.find.noneFit', { level: view.basis.ccLevel })
            }
          />
        )}
        {rows.map((row) => (
          <IdeaRow key={row.typeId} row={row} page={page} />
        ))}
        {(view.rest.length > 0 || notes.length > 0) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line p-2">
            {view.rest.length > 0 && (
              <Button size="sm" onClick={() => setParams({ 'fb.mode': more ? 'picks' : 'all' })}>
                {t(more ? 'piPlan.page.build.fewer' : 'piPlan.page.build.more')}
              </Button>
            )}
            {notes.length > 0 && <p className="text-xs text-text-dim">{notes.join(' · ')}</p>}
          </div>
        )}
      </Panel>
      {view.addPlanet && <AddPlanet view={view.addPlanet} page={page} />}
      {view.biggerChains && <BiggerChains chains={view.biggerChains} page={page} />}
    </>
  );
}
