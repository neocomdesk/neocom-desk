import { HeadlineTitle } from '../page/parts';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { SegmentedControl } from '@/components/ui';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useUrlParams } from '@/lib/useUrlState';
import { goalsParam } from '../goalsParam';
import {
  hrefWithout,
  parsePiProduct,
  PI_PRODUCT_PARAM,
  piProductHref,
  productNavigation,
} from '../piPlanLink';
import {
  factoryOffers,
  plannedOffers,
  togglePlanned,
  usePlannedFactories,
} from '../plannedFactory';
import { type PiNames } from '../piText';
import { whereSentence } from './mapPageText';
import {
  defaultMapFilter,
  figureTypes,
  goalShortfall,
  mapFigure,
  mapOwnership,
  mapPageColonies,
  mapProductList,
  offerChoices,
  productChain,
  productRecipe,
  usedToMake,
  wholeMap,
  whereMade,
  type MapFigureSource,
  type MapFilter,
} from './mapPageView';
import { colonyScope } from '../colonyOwners';
import { planetNamer } from '../plan/planNames';
import { ProductDetail } from './ProductDetail';
import { ProductPicker } from './ProductPicker';
import type { MapAdviceReady } from './useMapAdvice';
import { WholeMap } from './WholeMap';

const URL_PARAMS = { goals: goalsParam() };

export function MapPage({ state }: { state: MapAdviceReady }) {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [{ goals }] = useUrlParams(URL_PARAMS);
  const { graph, advice, input, snapshot, characterId, pi, chainOf, pricesFailed } = state;
  const priced = !pricesFailed;
  const scope = useMemo(
    () => colonyScope(snapshot.owners, characterId),
    [snapshot.owners, characterId]
  );

  const colonies = useMemo(() => mapPageColonies(snapshot), [snapshot]);
  const ownership = useMemo(
    () => mapOwnership(colonies, pi, snapshot.nowMs),
    [colonies, pi, snapshot.nowMs]
  );
  const names = useMemo<PiNames>(
    () => ({
      type: (typeId) => graph.byId.get(typeId)?.name ?? String(typeId),
      planet: planetNamer(snapshot, characterId, t),
    }),
    [graph, snapshot, characterId, t]
  );
  const source = useMemo<MapFigureSource>(
    () => ({
      graph,
      recipeRows: advice.recipeRows,
      unpriced: advice.recipes.unpriced,
      chainOf,
      pricesFailed,
    }),
    [graph, advice, chainOf, pricesFailed]
  );

  const [view, setView] = useState<'one' | 'all'>('one');
  const [filterPick, setFilter] = useState<MapFilter | null>(null);
  const [query, setQuery] = useState('');
  const [fromWholeMap, setFromWholeMap] = useState(false);
  const filter = filterPick ?? defaultMapFilter(ownership);
  const groups = useMemo(
    () => mapProductList({ ...source, ownership, filter, query, nameOf: names.type }),
    [source, ownership, filter, query, names]
  );
  const firstListed = useMemo(
    () =>
      mapProductList({
        ...source,
        ownership,
        filter: defaultMapFilter(ownership),
        query: '',
        nameOf: names.type,
      })[0]?.rows[0]?.typeId,
    [source, ownership, names]
  );
  const linked = parsePiProduct(location.search);
  const selected =
    linked !== null && graph.byId.has(linked) ? linked : (firstListed ?? graph.tiers[2][0].typeId);
  const product = graph.byId.get(selected)!;

  const junkLink =
    selected !== linked && new URLSearchParams(location.search).has(PI_PRODUCT_PARAM);
  useEffect(() => {
    if (junkLink) {
      navigate(hrefWithout(location, [PI_PRODUCT_PARAM]), { replace: true, state: location.state });
    }
  }, [junkLink, location, navigate]);

  const select = (typeId: number) => {
    setFromWholeMap(view === 'all');
    setView('one');
    navigate(piProductHref(typeId, location.search), productNavigation(location));
  };

  const plannedIds = usePlannedFactories((store) => store.value);
  const setPlannedIds = usePlannedFactories((store) => store.setValue);
  useHydratedStore(usePlannedFactories);
  const offers = useMemo(() => (goals.length > 0 ? factoryOffers(input) : []), [goals, input]);
  const tree = useMemo(() => {
    const planned = plannedOffers(offers, scope, plannedIds);
    return productChain({ typeId: selected, pi, graph, ownership, goals, planned });
  }, [selected, pi, graph, ownership, goals, offers, scope, plannedIds]);
  const goalInput = { typeId: selected, goals, ownership, offers, scope, plannedIds };
  const shortfall = goalShortfall({ ...goalInput, pi });
  const choices = offerChoices(goalInput).map((choice) => ({
    ...choice,
    onToggle: () => void setPlannedIds(togglePlanned(plannedIds, choice.id)),
  }));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <HeadlineTitle>{t('piMap.page.heading')}</HeadlineTitle>
        <SegmentedControl
          label={t('piMap.page.viewLabel')}
          size="sm"
          uppercase={false}
          value={view}
          onChange={setView}
          options={[
            { value: 'one', label: t('piMap.page.viewOne') },
            { value: 'all', label: t('piMap.page.viewAll') },
          ]}
        />
      </div>
      {view === 'all' ? (
        <WholeMap
          columns={wholeMap({ ...source, ownership, nameOf: names.type })}
          graph={graph}
          selected={selected}
          owns={ownership.any}
          priced={priced}
          names={names}
          onSelect={select}
        />
      ) : (
        <div className="grid items-start gap-3 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <ProductPicker
            groups={groups}
            selected={selected}
            onSelect={select}
            filter={filter}
            onFilter={setFilter}
            query={query}
            onQuery={setQuery}
            owns={ownership.any}
            priced={priced}
            planetTypes={graph.planetTypes}
            names={names}
          />
          <ProductDetail
            typeId={selected}
            tier={product.tier}
            where={whereSentence(
              t,
              whereMade({ typeId: selected, pi, graph, ownership }),
              names,
              product
            )}
            figure={mapFigure(selected, figureTypes(selected, filter, graph, ownership), source)}
            priced={priced}
            tree={tree}
            wanted={hasSupply(tree)}
            partial={ownership.unknownPlanetIds.length > 0}
            recipe={productRecipe(selected, pi)}
            shortfall={shortfall}
            choices={choices}
            usedIn={usedToMake(selected, graph, names.type)}
            names={names}
            onSelect={select}
            focusOnMount={fromWholeMap}
          />
        </div>
      )}
    </>
  );
}

function hasSupply(node: ReturnType<typeof productChain>): boolean {
  return node.supply !== null || node.children.some(hasSupply);
}
