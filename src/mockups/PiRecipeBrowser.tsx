import { formatNumber } from '@/lib/numberLocale';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Button,
  Eyebrow,
  NativeSelect,
  Panel,
  SearchInput,
  SegmentedControl,
  TypeIcon,
} from '@/components/ui';
import { SwapEnds } from '@/components/ui/icons';
import { buildMapGraph, canMake, traceProduct, type MapProduct } from '@/features/pi/map/mapModel';
import { MapBoard } from '@/features/pi/map/MapBoard';
import { loadPi } from '@/sde/loadSde';
import type { PiData } from '@/sde/types';
import type { PlanetType } from '@/engine/pi/goalTypes';
import { expandChain } from '@/engine/pi/chain';
import { NewComponent } from './NewComponent';

type Props = {
  tryProduct: (id: number) => void;
  initial: string;
  remember: (name: string) => void;
  robotics: number;
  coolant: number;
  made: number;
  cool: number;
  mechanical: number;
  electronics: number;
  plan: () => void;
  improve: ReactNode;
  inspect: (name: string) => void;
};
const owned = new Set<PlanetType>(['barren', 'storm', 'gas', 'lava']);
const colonies = new Map<PlanetType, string[]>([
  ['barren', ['Akiainavas II', 'Akiainavas III']],
  ['storm', ['Akiainavas V']],
  ['gas', ['Akiainavas VI']],
  ['lava', ['Akiainavas IV']],
]);
const madeOn = new Map([
  [9848, ['Akiainavas III']],
  [9832, ['Akiainavas V']],
  [3689, ['Akiainavas II']],
  [9836, ['Akiainavas IV']],
  [2390, ['Akiainavas VI']],
]);
const row = 'flex flex-wrap items-center justify-between gap-2';
const nodeStyle = 'w-full normal-case! tracking-normal! px-1! text-xs!';
export function PiRecipeBrowser(props: Props) {
  const [pi, setPi] = useState<PiData>();
  const [error, fail] = useState(false);
  useEffect(() => {
    void loadPi()
      .then(setPi)
      .catch(() => fail(true));
  }, []);
  if (!pi)
    return (
      <Panel>{error ? 'Recipes could not load. Reopen Map to retry.' : 'Loading recipes…'}</Panel>
    );
  return <Browser {...props} pi={pi} />;
}
function Browser({
  pi,
  tryProduct,
  initial,
  remember,
  robotics,
  coolant,
  made,
  cool,
  mechanical,
  electronics,
  plan,
  improve,
  inspect,
}: Props & { pi: PiData }) {
  const graph = useMemo(() => buildMapGraph(pi), [pi]);
  const all = [...graph.byId.values()];
  const [view, switchView] = useState('One product');
  const [query, search] = useState('');
  const [scope, filter] = useState('All tiers');
  const [ticked, setTicked] = useState(new Set(graph.planetTypes));
  const [root, setRoot] = useState(all.find((p) => p.name === initial)?.typeId ?? 9848);
  const [detail, focus] = useState(root === 9848 ? 9836 : root);
  const target = graph.byId.get(root)!;
  const selected = graph.byId.get(detail)!;
  const recipe = pi.schematics[detail];
  const uses = all.filter((p) => p.inputs.includes(detail));
  const goal =
    root === 9848
      ? Math.floor(robotics / 3) * 3
      : root === 9832
        ? Math.floor(coolant / 5) * 5
        : (pi.schematics[root]?.quantity ?? 1);
  const chain = expandChain(root, pi, { unitsPerHour: Math.max(goal, 1) / 24 });
  const demand = chain.nodes.find((n) => n.typeId === detail);
  const items = all
    .filter(
      (p) =>
        p.name.toLowerCase().includes(query.trim().toLowerCase()) &&
        (scope === 'All tiers' ||
          (scope === 'My production' && madeOn.has(p.typeId)) ||
          (scope === 'My planet types' && canMake(graph, p.typeId, owned)) ||
          scope === 'P' + p.tier)
    )
    .sort(
      (a, b) =>
        Number(madeOn.has(b.typeId)) - Number(madeOn.has(a.typeId)) ||
        b.tier - a.tier ||
        a.name.localeCompare(b.name)
    );
  function choose(id: number) {
    remember(graph.byId.get(id)!.name);
    setRoot(id);
    focus(id === 9848 ? 9836 : id);
    switchView('One product');
    requestAnimationFrame(() =>
      document.getElementById('pi-chain')?.scrollIntoView({ block: 'nearest' })
    );
  }
  function inspectNode(id: number) {
    focus(id);
    if (window.innerWidth < 1280)
      requestAnimationFrame(() =>
        document.getElementById('pi-recipe')?.scrollIntoView({ block: 'center' })
      );
  }
  function node(p: MapProduct, action: () => void, active: boolean) {
    return (
      <Button
        key={p.typeId}
        wrap
        align="start"
        size="sm"
        className={nodeStyle}
        onClick={action}
        variant={active ? 'accent' : 'ghost'}
        aria-pressed={active}
      >
        <TypeIcon typeId={p.typeId} size={32} width={24} height={24} />
        <span className="text-left">{p.name}</span>
      </Button>
    );
  }
  const levels = target.inputs.map((i) => graph.byId.get(i)!);
  const upstream = levels.some((p) => p.inputs.length);
  const label =
    root === 9848 || root === 9832
      ? goal + ' / day'
      : target.tier === 0
        ? 'Raw resource'
        : 'One batch';
  const trace = traceProduct(graph, root, { owned, ticked });
  return (
    <>
      <div className={row}>
        <SegmentedControl
          label="Map view"
          uppercase={false}
          fill
          className="w-full md:w-[26rem]"
          value={view}
          onChange={switchView}
          options={['One product', 'My production', 'Whole map'].map((value) => ({
            value,
            label: value,
          }))}
        />
        <span className="text-xs text-text-dim">
          {pi.raw.length} resources · {Object.keys(pi.schematics).length} recipes
        </span>
      </div>
      {view === 'Whole map' ? (
        <Panel title="Whole map" meta="Toggle planet types or select a product to trace">
          <MapBoard
            graph={graph}
            owned={owned}
            noColonies={false}
            ticked={ticked}
            needTypes={new Set()}
            litIds={
              new Set(all.filter((p) => canMake(graph, p.typeId, ticked)).map((p) => p.typeId))
            }
            newIds={new Set()}
            whatIfTypes={new Set()}
            whatIfTicked={new Set()}
            trace={trace}
            dimOthers={false}
            pickRanks={new Map()}
            pickPlanets={new Map()}
            colonyNames={colonies}
            madeOn={madeOn}
            figureOf={() => ({ kind: 'unranked', reason: 'unpriced' })}
            onPlanet={(type) => {
              const next = new Set(ticked);
              if (next.has(type)) next.delete(type);
              else next.add(type);
              setTicked(next);
            }}
            onPreview={() => {}}
            onProduct={choose}
            productHref={(id) => '/planetary-industry/map?product=' + id}
          />
        </Panel>
      ) : (
        <div className="grid items-start gap-3 md:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)_17rem]">
          <Panel title="Products" meta={String(items.length)}>
            <div className="space-y-2">
              <SearchInput
                aria-label="Find a product"
                placeholder="Find a product…"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <NativeSelect
                aria-label="Product scope"
                className="w-full"
                value={scope}
                onChange={(e) => filter(e.target.value)}
              >
                {[
                  'All tiers',
                  'My planet types',
                  'My production',
                  'P0',
                  'P1',
                  'P2',
                  'P3',
                  'P4',
                ].map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </NativeSelect>
              <div className="max-h-28 space-y-1 overflow-y-auto pr-1 md:max-h-[27rem]">
                {items.length === 0 && <p>No matches in this filter.</p>}
                {items.map((p) => node(p, () => choose(p.typeId), root === p.typeId))}
              </div>
            </div>
          </Panel>
          <div className="min-w-0 space-y-3" id="pi-chain">
            {view === 'My production' ? (
              <Panel title="My production" meta="Proposed units per day">
                {[
                  [3689, mechanical],
                  [9836, electronics],
                  [9848, made],
                  [9832, cool],
                  [2390, 2400],
                ].map(([id, n]) => (
                  <div
                    key={id}
                    className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-line py-3"
                  >
                    {node(graph.byId.get(id)!, () => choose(id), false)}
                    <span className="text-right">
                      {madeOn.get(id)?.[0]}
                      <br />
                      {n} / day
                    </span>
                  </div>
                ))}
                <p className="mt-3">
                  II and IV each supply {(made / 3) * 10} units to III for Robotics. V makes Coolant
                  independently. VI exports spare Electrolytes.
                </p>
              </Panel>
            ) : (
              <>
                <Panel title={target.name} meta={'P' + target.tier + ' · ' + label}>
                  <NewComponent name="Production chain">
                    <div className="mt-2 space-y-3">
                      {levels.length === 0 ? (
                        <p className="capitalize">Extract on {target.hosts.join(', ')}</p>
                      ) : (
                        <>
                          <div className="flex items-center justify-between">
                            <Eyebrow>{upstream ? 'Inputs' : 'Raw materials'}</Eyebrow>
                            <Eyebrow>{upstream ? 'Intermediate products' : 'Source'}</Eyebrow>
                          </div>
                          {levels.map((p) => (
                            <div
                              key={p.typeId}
                              className="grid grid-cols-[1fr_1.5rem_1fr] items-center gap-1 border-b border-line pb-3"
                            >
                              {p.inputs.length ? (
                                <div className="space-y-2">
                                  {p.inputs.map((i) =>
                                    node(graph.byId.get(i)!, () => inspectNode(i), i === detail)
                                  )}
                                </div>
                              ) : (
                                node(p, () => inspectNode(p.typeId), p.typeId === detail)
                              )}
                              <SwapEnds size={18} className="text-accent" />
                              {p.inputs.length ? (
                                <div className="space-y-1">
                                  {node(p, () => inspectNode(p.typeId), p.typeId === detail)}
                                  {root === 9848 && (
                                    <p
                                      className={
                                        'text-xs ' +
                                        ((p.typeId === 9836 ? electronics : mechanical) <
                                        Math.floor(robotics / 3) * 10
                                          ? 'text-warning'
                                          : 'text-text-dim')
                                      }
                                    >
                                      {p.typeId === 9836 ? electronics : mechanical} available ·{' '}
                                      {Math.floor(robotics / 3) * 10} needed
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-xs capitalize">{p.hosts.join(', ')}</span>
                              )}
                            </div>
                          ))}
                        </>
                      )}
                      <div className={row}>
                        <div>{node(target, () => inspectNode(root), root === detail)}</div>
                        <strong
                          className={
                            (root === 9848 && made < robotics) || (root === 9832 && cool < coolant)
                              ? 'text-warning'
                              : 'text-success'
                          }
                        >
                          {root === 9848
                            ? made + ' of ' + robotics + ' / day'
                            : root === 9832
                              ? cool + ' of ' + coolant + ' / day'
                              : (pi.schematics[root]?.quantity ?? 1) + ' units'}
                        </strong>
                      </div>
                    </div>
                  </NewComponent>
                  {(root === 9848 || root === 9832) && (
                    <div className={row + ' mt-3'}>
                      <span className="text-text-dim">{madeOn.get(root)?.[0]}</span>
                      <Button size="sm" variant="accent" onClick={plan}>
                        Edit daily goals
                      </Button>
                    </div>
                  )}
                  {target.tier > 0 && root !== 9848 && root !== 9832 && (
                    <div className={row + ' mt-3'}>
                      <span className="text-xs text-text-dim">
                        Check daily quantities and planet types
                      </span>
                      <Button variant="accent" size="sm" onClick={() => tryProduct(root)}>
                        Try this product
                      </Button>
                    </div>
                  )}
                </Panel>
                {root === 9848 && (
                  <Panel title="What if" meta="Updates Plan and Supply run">
                    {improve}
                  </Panel>
                )}
                {target.tier > 2 && (
                  <p className="text-xs text-text-dim">
                    Showing the last two stages. Select an input and trace it to see earlier stages.
                  </p>
                )}
              </>
            )}
          </div>
          <div id="pi-recipe" className="min-w-0 space-y-3 md:col-start-2 xl:col-start-auto">
            <Panel title={selected.name} meta={'P' + selected.tier}>
              <div className="space-y-3">
                {recipe ? (
                  <>
                    <Eyebrow>
                      {recipe.facility === 'highTech' ? 'High-tech' : recipe.facility} ·{' '}
                      {recipe.cycleTime / 60} min / cycle
                    </Eyebrow>
                    {recipe.inputs.map((i) => (
                      <div key={i.typeID} className={row}>
                        <span>{i.name}</span>
                        <strong>{i.quantity}</strong>
                      </div>
                    ))}
                    <div className={row + ' border-t border-line pt-2 text-accent'}>
                      <span>Output</span>
                      <strong>{recipe.quantity} units</strong>
                    </div>
                  </>
                ) : (
                  <p className="capitalize">Extract on {selected.hosts.join(', ')}</p>
                )}
                {demand && goal > 0 && target.tier > 0 && (
                  <p className="text-text-dim">
                    {formatNumber(Math.round(demand.unitsPerHour * 24))} units for{' '}
                    {label.toLowerCase()}
                  </p>
                )}
                {recipe && (
                  <p className="text-xs text-text-dim">
                    {canMake(graph, detail, owned)
                      ? 'All raw materials occur on your planet types.'
                      : 'Some raw materials require other planet types.'}
                  </p>
                )}
                {madeOn.has(detail) && (
                  <Button size="sm" onClick={() => inspect(selected.name)}>
                    Inspect {madeOn.get(detail)?.[0]}
                  </Button>
                )}
                {root !== detail && (
                  <Button size="sm" onClick={() => choose(detail)}>
                    Trace this input
                  </Button>
                )}
              </div>
            </Panel>
            <Panel title="Used to make">
              <div className="max-h-60 space-y-1 overflow-y-auto">
                {uses.length ? (
                  uses.map((p) => node(p, () => choose(p.typeId), false))
                ) : (
                  <p>Final product</p>
                )}
              </div>
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
