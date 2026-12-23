import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  EmptyState,
  Panel,
  SegmentedControl,
  Spinner,
  RowMoreActions,
} from '@/components/ui';
import type { PlanetType } from '@/engine/pi/goalTypes';
import type { RecipeFilter } from '@/engine/pi/planRecipes';
import { enumParam } from '@/lib/urlState';
import { useUrlParams } from '@/lib/useUrlState';
import { Facts, Headline, HeadlineTitle, OpenRow, Tier } from '../page/parts';
import type { Translate } from '@/lib/translate';
import { PlanetImage } from '../PlanetImage';
import type { PlanAdvice } from '../planAdviceModel';
import { useChainEstimates } from '../useChainEstimates';
import { useHubTradesPerDay } from '../useHubTradesPerDay';
import { usePiPriceVsMedian } from '../usePiPriceVsMedian';
import { eitherType, planetList, planetTypeName, units } from '../piText';
import {
  buildBestToBuildView,
  type AddPlanetView,
  type BestToBuildView,
  type BuildRow,
} from './bestToBuildView';
import type { PlanPage } from './planPage';
import {
  addPlanetIntro,
  addPlanetNote,
  gainText,
  isk,
  perDayText,
  priceSpikeText,
  setupText,
  thinSalesText,
} from './planPageText';
import { Art, PickRow, ProductMenu } from './planParts';

const PARAMS = {
  'fb.filter': enumParam<RecipeFilter>(['any', 'p1', 'p2'], 'any'),
  'fb.mode': enumParam<'picks' | 'all'>(['picks', 'all'], 'picks'),
};

function planetFact(row: BuildRow, page: PlanPage, t: Translate) {
  if (row.ownPlanetIds.length === 0) return eitherType(t, row.hostTypes);
  const own = new Set<PlanetType>(
    page.snapshot.colonies
      .filter((colony) => row.ownPlanetIds.includes(colony.planet_id))
      .map((colony) => colony.planet_type)
  );
  return t('piPlan.page.build.youHave', {
    type: eitherType(t, [...own]),
    planets: planetList(page.names, row.ownPlanetIds),
  });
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
              <Facts
                facts={[
                  ...(row.parts
                    ? [
                        {
                          key: 'build',
                          label: t('piPlan.page.fact.build'),
                          value: setupText(t, row.parts),
                        },
                      ]
                    : []),
                  {
                    key: 'planet',
                    label: t('piPlan.page.fact.planet'),
                    value: planetFact(row, page, t),
                  },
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
                          value: priceSpikeText(t, row.spikePct),
                        },
                      ]
                    : []),
                  ...(row.thin
                    ? [
                        {
                          key: 'sales',
                          label: t('piPlan.page.fact.sales'),
                          value: thinSalesText(t, row.thin, page.hub.regionName),
                        },
                      ]
                    : []),
                ]}
              />
              <span className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={() => page.show({ kind: 'how', recipe: row.recipe })}>
                  {t('piPlan.page.build.showHow')}
                </Button>
                <RowMoreActions variant="ghost" size="sm" />
              </span>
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

function AddPlanet({ view, page }: { view: AddPlanetView; page: PlanPage }) {
  const { t } = useTranslation();
  if (view.rows.length === 0) return null;
  return (
    <Panel
      title={t('piPlan.chains.whatIfTitle')}
      meta={t('piPlan.make.slotsLabel', { used: view.slots.used, count: view.slots.allowed })}
      wrapMeta
      padded={false}
    >
      <p className="border-b border-line px-3 py-2 text-xs text-text-dim">
        {addPlanetIntro(t, view, page.names)}
      </p>
      {view.rows.map((row) => (
        <PickRow
          key={row.planetType}
          name={planetTypeName(t, row.planetType)}
          onClick={() => page.show({ kind: 'planet', type: row.planetType })}
          art={<PlanetImage type={row.planetType} size={32} />}
          note={addPlanetNote(t, row, page.names)}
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
          note={t('piPlan.page.build.chainNote')}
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
            {notes.length > 0 && <p className="text-xs text-text-dim">{notes.join(' ')}</p>}
          </div>
        )}
      </Panel>
      {view.addPlanet && <AddPlanet view={view.addPlanet} page={page} />}
      {view.biggerChains && <BiggerChains chains={view.biggerChains} page={page} />}
    </>
  );
}
