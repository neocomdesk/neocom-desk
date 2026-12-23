import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Button, Panel, SearchInput, SegmentedControl, Spinner, TypeIcon } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import type { PlanetType } from '@/engine/pi/goalTypes';
import { piTier } from '@/engine/pi/chain';
import { NativeSelect } from '@/components/ui/NativeSelect';
import { MadeMark } from '@/features/pi/map/MadeMark';
import { canMakeWith, hostsOf, planetTypesOf } from '@/features/pi/productPlanets';
import { formatCount } from '@/lib/formatCount';
import { cx } from '@/lib/cx';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { loadPi } from '@/sde/loadSde';
import type { PiData } from '@/sde/types';
import { ISK_PER_DAY } from './piRedesignFixtures';
import {
  amount,
  commonHosts,
  nameOf,
  orList,
  productsOf,
  title,
  useOwnership,
  type Ownership,
  type Product,
} from './piRedesignPi';
import { Tier } from './piRedesignParts';
import { usePriced } from './piRedesignOverlayState';
import { COOLANT, type Scenario, type Supply } from './piRedesignScenario';

const TIER_NAMES = ['Raw', 'Processed', 'Refined', 'Specialized', 'Advanced'];
const NODE_WIDTH = 176;
const NODE_HEIGHT = 54;
const COLUMN_STEP = 232;
const ROW_STEP = 66;

const figureOf = (product: Product, pi: PiData, types: ReadonlySet<PlanetType>) =>
  product.tier > 2 || commonHosts(product.typeId, pi).some((type) => types.has(type))
    ? ISK_PER_DAY[product.name]
    : undefined;

const figureLabel = (tier: number) =>
  tier > 2 ? 'Est., multi-planet, needs hauling' : tier > 0 ? 'ISK/day, one planet' : '';

function sourceOf(rawId: number, productId: number, pi: PiData, own: Ownership) {
  const common = commonHosts(productId, pi);
  const hosts = common.some((type) => own.types.includes(type)) ? common : hostsOf(rawId, pi);
  const mine = hosts.filter((type) => own.types.includes(type));
  return { hosts, mine };
}

function RawSource({ rawId, productId, pi }: { rawId: number; productId: number; pi: PiData }) {
  const own = useOwnership();
  const { hosts, mine } = sourceOf(rawId, productId, pi, own);
  return (
    <span
      className={cx(
        'block text-[0.6875rem]',
        mine.length > 0 || !own.any ? 'text-text-dim' : 'text-warning'
      )}
    >
      {mine.length > 0
        ? `from ${orList(mine.map(title))}`
        : `${own.any ? 'needs' : 'from'} ${orList(hosts.map(title))}`}
    </span>
  );
}

interface ChainNode {
  key: string;
  typeId: number;
  column: number;
  y: number;
}

function layoutChain(productId: number, pi: PiData) {
  const nodes: ChainNode[] = [];
  const wires: { from: ChainNode; to: ChainNode }[] = [];
  let leaf = 0;
  const place = (typeId: number, path: string): ChainNode => {
    const inputs = pi.schematics[String(typeId)]?.inputs ?? [];
    const children = inputs.map((input) => place(input.typeID, `${path}/${input.typeID}`));
    const y =
      children.length > 0
        ? children.reduce((sum, child) => sum + child.y, 0) / children.length
        : leaf++ * ROW_STEP;
    const node = { key: path, typeId, column: piTier(typeId, pi), y };
    nodes.push(node);
    children.forEach((child) => wires.push({ from: child, to: node }));
    return node;
  };
  place(productId, String(productId));
  return { nodes, wires, height: Math.max(1, leaf) * ROW_STEP };
}

type SupplyMap = Record<number, Supply> | null;

function NodeNote({
  typeId,
  product,
  pi,
  supply,
}: {
  typeId: number;
  product: Product;
  pi: PiData;
  supply: SupplyMap;
}) {
  const { makersOf } = useOwnership();
  const own = supply?.[typeId];
  if (!own && piTier(typeId, pi) === 0) {
    return <RawSource rawId={typeId} productId={product.typeId} pi={pi} />;
  }
  const makers = makersOf(nameOf(typeId, pi));
  if (!own && makers.length > 0) {
    return (
      <span className="flex items-center gap-1 text-[0.6875rem] font-normal text-text-dim">
        <MadeMark />
        {makers.length > 2 ? `${makers.length} of your planets` : orList(makers, 'and')}
      </span>
    );
  }
  return own ? (
    <span className="block text-[0.6875rem] font-normal text-text-dim tabular-nums">
      {own.planet}
      {own.stopped && <span className="text-danger">, stopped now</span>}
      {own.have !== undefined && own.need !== undefined && (
        <span className={cx('block', own.have < own.need && 'text-warning')}>
          {`${formatCount(own.have)} of ${formatCount(own.need)} a day`}
        </span>
      )}
    </span>
  ) : null;
}

function ChainItem({
  onClick,
  className,
  style,
  children,
}: {
  onClick?: () => void;
  className: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      style={style}
      className={cx(className, rowInteractiveClassName, focusRingInsetClassName)}
    >
      {children}
    </button>
  ) : (
    <div style={style} className={className}>
      {children}
    </div>
  );
}

function ChainDiagram({
  product,
  pi,
  supply,
  onSelect,
}: {
  product: Product;
  pi: PiData;
  supply: SupplyMap;
  onSelect: (typeId: number) => void;
}) {
  const { nodes, wires, height } = useMemo(
    () => layoutChain(product.typeId, pi),
    [product.typeId, pi]
  );
  const width = product.tier * COLUMN_STEP + NODE_WIDTH;
  return (
    <div className="overflow-x-auto max-lg:hidden">
      <div style={{ width }}>
        <div className="flex pb-2">
          {TIER_NAMES.slice(0, product.tier + 1).map((name) => (
            <span
              key={name}
              className="shrink-0 text-[0.6875rem] text-text-dim"
              style={{ width: COLUMN_STEP }}
            >
              {name}
            </span>
          ))}
        </div>
        <div className="relative" style={{ height }}>
          <svg aria-hidden="true" className="absolute inset-0" width={width} height={height}>
            {wires.map(({ from, to }) => {
              const x1 = from.column * COLUMN_STEP + NODE_WIDTH;
              const x2 = to.column * COLUMN_STEP;
              const y1 = from.y + NODE_HEIGHT / 2;
              const y2 = to.y + NODE_HEIGHT / 2;
              const mid = (x1 + x2) / 2;
              return (
                <path
                  key={`${from.key}>${to.key}`}
                  d={`M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`}
                  className="fill-none stroke-accent/60"
                  strokeWidth={1.5}
                />
              );
            })}
          </svg>
          {nodes.map((node) => (
            <ChainItem
              key={node.key}
              onClick={
                node.column > 0 && node.typeId !== product.typeId
                  ? () => onSelect(node.typeId)
                  : undefined
              }
              className="absolute flex items-center gap-2 bg-panel text-left text-xs"
              style={{
                left: node.column * COLUMN_STEP,
                top: node.y,
                width: NODE_WIDTH,
                height: NODE_HEIGHT,
              }}
            >
              <TypeIcon typeId={node.typeId} size={64} width={32} height={32} />
              <span className="min-w-0 flex-1 leading-tight">
                <span
                  className={cx(
                    node.typeId === product.typeId && 'font-semibold',
                    node.column > 0 && node.typeId !== product.typeId && 'text-accent'
                  )}
                >
                  {nameOf(node.typeId, pi)}
                </span>
                <NodeNote typeId={node.typeId} product={product} pi={pi} supply={supply} />
              </span>
            </ChainItem>
          ))}
        </div>
      </div>
    </div>
  );
}

interface ChainListProps {
  typeId: number;
  product: Product;
  pi: PiData;
  supply: SupplyMap;
  onSelect: (typeId: number) => void;
}

function ChainList({ typeId, ...props }: ChainListProps) {
  const { product, pi, supply, onSelect } = props;
  const inputs = pi.schematics[String(typeId)]?.inputs ?? [];
  return (
    <ul className={typeId === product.typeId ? '' : 'ml-3 border-l border-line pl-3'}>
      {inputs.map((input) => (
        <li key={input.typeID}>
          <ChainItem
            className="flex min-h-11 w-full items-center gap-2 py-1.5 text-left text-sm"
            onClick={piTier(input.typeID, pi) > 0 ? () => onSelect(input.typeID) : undefined}
          >
            <TypeIcon typeId={input.typeID} size={32} width={24} height={24} />
            <span className="leading-tight">
              <span className={cx(piTier(input.typeID, pi) > 0 && 'text-accent')}>
                {nameOf(input.typeID, pi)}
              </span>
              <NodeNote typeId={input.typeID} product={product} pi={pi} supply={supply} />
            </span>
          </ChainItem>
          <ChainList {...props} typeId={input.typeID} />
        </li>
      ))}
    </ul>
  );
}

function recipeText(product: Product, pi: PiData): string {
  const { inputs, quantity, cycleTime } = pi.schematics[String(product.typeId)];
  const parts = inputs.map((input) => `${formatCount(input.quantity)} ${nameOf(input.typeID, pi)}`);
  return `${parts.join(' + ')} make ${quantity} ${product.name} every ${cycleTime / 60} minutes`;
}

function whereText(product: Product, pi: PiData, own: Ownership): string {
  const common = commonHosts(product.typeId, pi);
  if (!own.any) {
    return common.length > 0
      ? `Runs on one ${orList(common.map(title))} planet.`
      : 'Needs several planets.';
  }
  if (product.typeId === COOLANT)
    return 'You make this on Tanoo I, with Electrolytes from Tanoo V.';
  const makers = own.makersOf(product.name);
  if (makers.length > 0) {
    return `You make this on ${orList(makers, 'and')}.`;
  }
  const missing = own.missingRaws(product.typeId, pi);
  if (common.length === 0) {
    return missing.length > 0
      ? `Needs several planets. You are missing ${missing.length} of its raw materials.`
      : 'Needs several planets. Yours cover all of it.';
  }
  const mine = own.coloniesOn(common);
  if (mine.length === 0 && missing.length === 0) {
    return `Takes two or more of your planets, or one ${orList(common.map(title))} planet.`;
  }
  return mine.length > 0
    ? `Runs on one planet. You could use ${mine.length > 3 ? 'any of your planets that fit' : mine.join(' or ')}.`
    : `Runs on one ${orList(common.map(title))} planet. You have none yet.`;
}

function Made({ name }: { name: string }) {
  const { makersOf } = useOwnership();
  const makers = makersOf(name);
  return makers.length > 0 ? (
    <span className="relative inline-flex shrink-0 items-center">
      <MadeMark />
      <span className="sr-only">{`You make this on ${orList(makers, 'and')}`}</span>
    </span>
  ) : null;
}

function MadeLegend() {
  return !useOwnership().any ? null : (
    <span className="flex items-center gap-1 text-[0.6875rem] text-text-dim">
      <MadeMark />
      You make this now
    </span>
  );
}

function ProductPicker({
  products,
  selected,
  onSelect,
  pi,
}: {
  products: readonly Product[];
  selected: number;
  onSelect: (typeId: number) => void;
  pi: PiData;
}) {
  const priced = usePriced();
  const own = useOwnership();
  const [query, setQuery] = useState('');
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = list.current;
    const row = box?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!box || !row) return;
    const top = row.offsetTop - box.offsetTop;
    if (top < box.scrollTop + 32 || top + row.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top - box.clientHeight / 2;
    }
  }, [selected]);
  const [planets, setPlanets] = useState<'now' | 'mine' | 'any' | PlanetType>(
    own.any ? 'mine' : 'any'
  );
  const usable = useMemo(
    () =>
      new Set(
        planets === 'mine' || planets === 'now'
          ? own.types
          : planets === 'any'
            ? planetTypesOf(pi)
            : [planets]
      ),
    [planets, pi, own]
  );
  const shown = products.filter(
    (product) =>
      product.name.toLowerCase().includes(query.trim().toLowerCase()) &&
      canMakeWith(product.typeId, pi, usable) &&
      (planets !== 'now' || own.makersOf(product.name).length > 0)
  );
  return (
    <Panel padded={false} fill className="flex min-w-0 flex-col max-lg:max-h-80 lg:h-[34rem]">
      <div className="space-y-2 border-b border-line p-2">
        <SearchInput
          placeholder="Find a product"
          aria-label="Find a product"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <NativeSelect
          aria-label="Show what can be made on"
          size="sm"
          value={planets}
          onChange={(event) => setPlanets(event.target.value as typeof planets)}
        >
          {own.any && <option value="mine">What my planets can make</option>}
          {own.any && <option value="now">What I make now</option>}
          <option value="any">Everything</option>
          {planetTypesOf(pi).map((type) => (
            <option key={type} value={type}>{`What one ${title(type)} planet can make`}</option>
          ))}
        </NativeSelect>
        <MadeLegend />
      </div>
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto">
        {[2, 1, 3, 4].map((tier) => {
          const rows = shown
            .filter((product) => product.tier === tier)
            .sort((a, b) => amount(figureOf(b, pi, usable)) - amount(figureOf(a, pi, usable)));
          return (
            rows.length > 0 && (
              <section key={tier}>
                <h3 className="sticky top-0 flex justify-between gap-2 bg-panel-2 px-3 py-1 text-[0.6875rem] text-text-dim">
                  <span>{`${TIER_NAMES[tier]} (P${tier})`}</span>
                  <span className="text-right">{priced && figureLabel(tier)}</span>
                </h3>
                {rows.map((product) => (
                  <button
                    key={product.typeId}
                    type="button"
                    aria-current={product.typeId === selected ? 'true' : undefined}
                    onClick={() => onSelect(product.typeId)}
                    className={cx(
                      'flex min-h-9 w-full items-center gap-2 border-l-2 px-2.5 py-1 text-left text-xs',
                      rowInteractiveClassName,
                      focusRingInsetClassName,
                      product.typeId === selected
                        ? 'border-l-accent bg-panel-2 text-accent'
                        : 'border-l-transparent'
                    )}
                  >
                    <TypeIcon typeId={product.typeId} size={32} width={24} height={24} />
                    <span className="flex min-w-0 flex-1 gap-1.5">
                      {product.name}
                      <Made name={product.name} />
                    </span>
                    <span className="shrink-0 text-text-dim tabular-nums">
                      {priced ? (figureOf(product, pi, usable) ?? 'several planets') : ''}
                    </span>
                  </button>
                ))}
              </section>
            )
          );
        })}
      </div>
    </Panel>
  );
}

function WholeMap({
  products,
  selected,
  onSelect,
  pi,
}: {
  products: readonly Product[];
  selected: Product;
  onSelect: (typeId: number) => void;
  pi: PiData;
}) {
  const priced = usePriced();
  const own = useOwnership();
  const inChain = useMemo(() => {
    const ids = new Set<number>();
    const walk = (typeId: number) => {
      ids.add(typeId);
      pi.schematics[String(typeId)]?.inputs.forEach((input) => walk(input.typeID));
    };
    walk(selected.typeId);
    return ids;
  }, [selected.typeId, pi]);
  const mine = useMemo(() => new Set(own.any ? own.types : planetTypesOf(pi)), [own, pi]);
  const raws: Product[] = pi.raw.map((raw) => ({ typeId: raw.typeID, name: raw.name, tier: 0 }));
  return (
    <Panel
      title="Every product"
      actions={<MadeLegend />}
      meta={
        <span className="max-md:hidden">
          {`Highlighted: what ${selected.name} is made from.${own.any ? " Dimmed: needs a planet type you don't have." : ''}`}
        </span>
      }
    >
      <div className="overflow-x-auto">
        <div className="grid min-w-[64rem] grid-cols-5 gap-x-3">
          {TIER_NAMES.map((name, tier) => (
            <section key={name}>
              <h3 className="min-h-11 pb-1 text-[0.6875rem] text-text-dim">
                {`${name} (P${tier})`}
                <span className="block">{priced && figureLabel(tier)}</span>
              </h3>
              {[...raws, ...products]
                .filter((product) => product.tier === tier)
                .map((product) => (
                  <button
                    key={product.typeId}
                    type="button"
                    disabled={tier === 0}
                    onClick={() => onSelect(product.typeId)}
                    className={cx(
                      'flex min-h-8 w-full items-center gap-2 border-l-2 px-1.5 py-0.5 text-left text-xs',
                      tier > 0 && rowInteractiveClassName,
                      focusRingInsetClassName,
                      inChain.has(product.typeId)
                        ? 'border-l-accent bg-accent/15 font-semibold'
                        : 'border-l-transparent',
                      !canMakeWith(product.typeId, pi, mine) && 'text-text-dim [&_img]:opacity-40'
                    )}
                  >
                    <TypeIcon typeId={product.typeId} size={32} width={20} height={20} />
                    <span className="flex min-w-0 flex-1 gap-1.5">
                      {product.name}
                      <Made name={product.name} />
                    </span>
                    <span className="shrink-0 font-normal text-text-dim tabular-nums">
                      {priced && figureOf(product, pi, mine)}
                    </span>
                  </button>
                ))}
            </section>
          ))}
        </div>
      </div>
    </Panel>
  );
}

function MapBody({
  pi,
  initialView,
  scenario,
  selectedId,
  onSelect,
  onPlan,
}: { pi: PiData } & MapProps & { initialView: 'one' | 'all' }) {
  const [view, setView] = useState(initialView);
  const products = useMemo(() => productsOf(pi), [pi]);
  const product = products.find((p) => p.typeId === selectedId) ?? products[0];
  const usedIn = products.filter((p) =>
    pi.schematics[String(p.typeId)].inputs.some((input) => input.typeID === product.typeId)
  );
  const isk = usePriced() ? ISK_PER_DAY[product.name] : undefined;
  const own = useOwnership();
  const supply = own.any && product.typeId === COOLANT ? scenario.supply : null;

  const select = (typeId: number) => {
    onSelect(typeId);
    setView('one');
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">How is it made?</h2>
        <SegmentedControl
          label="Map view"
          size="sm"
          uppercase={false}
          value={view}
          onChange={setView}
          options={[
            { value: 'one', label: 'One product' },
            { value: 'all', label: 'Whole map' },
          ]}
        />
      </div>
      {view === 'all' ? (
        <WholeMap products={products} selected={product} onSelect={select} pi={pi} />
      ) : (
        <div className="grid items-start gap-3 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <ProductPicker products={products} selected={selectedId} onSelect={select} pi={pi} />
          <Panel className="min-w-0">
            <div className="flex items-start gap-3 pb-4">
              <TypeIcon typeId={product.typeId} size={64} width={48} height={48} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-base font-semibold">
                  {product.name}
                  <Tier tier={product.tier} />
                </p>
                <p className="text-sm text-text-dim">{whereText(product, pi, own)}</p>
              </div>
              {isk && (
                <p className="max-w-28 shrink-0 text-right">
                  <span className="text-base font-semibold tabular-nums">{isk}</span>
                  <span className="block text-[0.6875rem] text-text-dim">
                    {product.tier > 2
                      ? 'ISK/day, est., multi-planet, needs hauling'
                      : 'ISK/day, one planet'}
                  </span>
                </p>
              )}
            </div>
            <ChainDiagram product={product} pi={pi} supply={supply} onSelect={select} />
            <div className="lg:hidden">
              <p className="text-xs text-text-dim">Made from</p>
              <ChainList
                typeId={product.typeId}
                product={product}
                pi={pi}
                supply={supply}
                onSelect={select}
              />
            </div>
            <p className="pt-3 text-xs text-text-dim">{recipeText(product, pi)}</p>
            {supply && scenario.made < scenario.goal && (
              <p className="pt-2 text-sm text-warning">
                {`${formatCount(scenario.goal - scenario.made)} a day short of your goal. ${scenario.planned ? 'Tanoo I has no room for a third factory.' : 'A second Coolant factory on Tanoo I adds up to 120.'}`}
              </p>
            )}
            <div className="pt-4">
              <Button size="sm" onClick={() => onPlan(product.typeId)}>
                Plan this product
              </Button>
            </div>
            {usedIn.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs">
                <span className="text-text-dim">Used to make</span>
                {usedIn.map((next) => (
                  <button
                    key={next.typeId}
                    type="button"
                    onClick={() => select(next.typeId)}
                    className={cx(
                      'inline-flex min-h-7 items-center gap-1.5 rounded-xs px-1.5 text-accent touch:min-h-9',
                      rowInteractiveClassName,
                      focusRingInsetClassName
                    )}
                  >
                    <TypeIcon typeId={next.typeId} size={32} width={20} height={20} />
                    {next.name}
                  </button>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}

interface MapProps {
  initialView?: 'one' | 'all';
  scenario: Scenario;
  selectedId: number;
  onSelect: (typeId: number) => void;
  onPlan: (typeId: number) => void;
}

export function MapView({ initialView = 'one', ...props }: MapProps) {
  const load = useAsyncLoad(loadPi);
  return load.status === 'ready' ? (
    <MapBody pi={load.data} initialView={initialView} {...props} />
  ) : (
    <Spinner block="panel" label="Loading" />
  );
}
