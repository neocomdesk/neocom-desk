import { useState, type ReactNode } from 'react';
import {
  Button,
  Checkbox,
  Modal,
  SearchInput,
  SlideOver,
  Spinner,
  TextInput,
  TypeIcon,
} from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import type { PlanetType } from '@/engine/pi/goalTypes';
import { securityStatusColor, shownSecurity } from '@/engine/securityStatus';
import { LoadMeter } from '@/features/pi/DirectiveRow';
import { ColonyRichness } from '@/features/pi/map/ColonyRichness';
import { PiExplainer } from '@/features/pi/PiExplainer';
import { PlanetImage } from '@/features/pi/PlanetImage';
import { needsSkyhookNote } from '@/features/pi/findBestView';
import { hostsOf, rawInputsOf } from '@/features/pi/productPlanets';
import { usePlanetFinder } from '@/features/pi/usePlanetFinder';
import { cx } from '@/lib/cx';
import { fixed1 } from '@/lib/fixedFormat';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { loadPi } from '@/sde/loadSde';
import type { PiData } from '@/sde/types';
import {
  ALT_COLONIES,
  COLONIES,
  IDEAS,
  ISK_PER_DAY,
  JITA,
  TANOO,
  MORE_IDEAS,
  NEW_PLANETS,
  type SampleColony,
} from './piRedesignFixtures';
import { HOME, usePriced, type HomeSystem, type Overlay } from './piRedesignOverlayState';
import { SystemName, Facts, Tier } from './piRedesignParts';
import { nameOf, orList, productsOf, title, useOwnership, type Ownership } from './piRedesignPi';

export interface OverlayActions {
  onMap: (typeId: number) => void;
  onPlanProduct: (typeId: number) => void;
}

function Part({ heading, children }: { heading: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
      <h3 className="text-sm font-semibold">{heading}</h3>
      {children}
    </section>
  );
}

function Finder({ type, near }: { type: PlanetType; near: HomeSystem }) {
  const [highsecOnly, setHighsecOnly] = useState(near.highsec);
  const state = usePlanetFinder({ originSystemId: near.id, types: [type], highsecOnly });
  return (
    <div className="space-y-2">
      <label className="flex min-h-7 items-center gap-2 text-xs touch:min-h-11">
        <Checkbox
          checked={highsecOnly}
          onChange={(event) => setHighsecOnly(event.target.checked)}
        />
        Highsec only
      </label>
      {state.status === 'loading' && <Spinner size="sm" showLabel label="Looking nearby" />}
      {state.status === 'failed' && (
        <p className="text-xs text-text-dim">The system data didn't load. Try again later.</p>
      )}
      {state.status === 'ready' && state.systems.length === 0 && (
        <p className="text-xs text-text-dim">None within 12 jumps.</p>
      )}
      {state.status === 'ready' &&
        state.systems.some((system) => needsSkyhookNote(system.security)) && (
          <p className="flex items-start gap-2 text-xs text-text-dim">
            <Icon.PiSkyhook aria-hidden="true" className="size-4 shrink-0" />
            Nullsec planets may have a Skyhook next to the customs office. You still export through
            the customs office.
          </p>
        )}
      {state.status === 'ready' && (
        <ul className="divide-y divide-line">
          {state.systems.map((system) => (
            <li key={system.systemId} className="flex items-baseline gap-3 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <SystemName
                  place={{ id: system.systemId, name: system.name ?? `System ${system.systemId}` }}
                  className="inline-flex items-center touch:min-h-9"
                />
              </span>
              <span className="text-xs text-text-dim">
                {system.jumps === 0
                  ? 'here'
                  : `${system.jumps} ${system.jumps === 1 ? 'jump' : 'jumps'}`}
              </span>
              {system.security !== undefined && (
                <span
                  className="w-7 text-right text-xs tabular-nums"
                  style={{ color: securityStatusColor(system.security) }}
                >
                  {fixed1(shownSecurity(system.security))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ProductButton({
  typeId,
  name,
  figure,
  onClick,
  children,
}: {
  typeId: number;
  name: string;
  figure?: string;
  onClick: () => void;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'flex min-h-9 w-full items-center gap-2 rounded-xs px-1 text-left text-sm touch:min-h-11',
        rowInteractiveClassName,
        focusRingInsetClassName
      )}
    >
      <TypeIcon typeId={typeId} size={32} width={24} height={24} />
      <span className="min-w-0 flex-1 text-accent">{name}</span>
      {children}
      {figure && <span className="text-xs text-text-dim tabular-nums">{`${figure}/day`}</span>}
    </button>
  );
}

function ChainBody({
  typeId,
  pi,
  actions,
}: {
  typeId: number;
  pi: PiData;
  actions: OverlayActions;
}) {
  const { missingRaws, coloniesOn } = useOwnership();
  const missing = missingRaws(typeId, pi);
  const priced = usePriced();
  const isk = priced ? ISK_PER_DAY[nameOf(typeId, pi)] : undefined;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <TypeIcon typeId={typeId} size={64} width={48} height={48} />
        <p className="text-lg font-semibold tabular-nums">
          {isk ?? (priced ? 'No estimate' : nameOf(typeId, pi))}
          {isk && <span className="text-sm font-normal text-text-dim">/day</span>}
          <span className="block text-xs font-normal text-text-dim">
            {isk && 'Est., '}multi-planet, needs hauling
          </span>
        </p>
      </div>
      <p className="text-sm">
        {missing.length === 0
          ? 'Your planet types can make all of it between them. Those planets would stop making what they make now.'
          : `You are missing ${orList(
              missing.map((raw) => nameOf(raw, pi)),
              'and'
            )}.`}
      </p>
      <Part heading="Where each raw material comes from">
        <ul className="divide-y divide-line">
          {rawInputsOf(typeId, pi).map((raw) => {
            const hosts = hostsOf(raw, pi);
            const mine = coloniesOn(hosts);
            return (
              <li key={raw} className="flex items-center gap-2 py-2 text-sm">
                <TypeIcon typeId={raw} size={32} width={24} height={24} />
                <span className="min-w-0 flex-1">
                  {nameOf(raw, pi)}
                  <span
                    className={cx(
                      'block text-xs',
                      mine.length > 0 ? 'text-text-dim' : 'text-warning'
                    )}
                  >
                    {mine.length > 0 ? orList(mine) : `needs ${orList(hosts.map(title))}`}
                  </span>
                </span>
                {mine.length > 0 && (
                  <Icon.Done className="size-4 text-success" aria-label="You have this" />
                )}
              </li>
            );
          })}
        </ul>
      </Part>
      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        <Button variant="primary" size="sm" onClick={() => actions.onPlanProduct(typeId)}>
          Plan this product
        </Button>
        <Button size="sm" onClick={() => actions.onMap(typeId)}>
          See it on the Map
        </Button>
      </div>
    </div>
  );
}

function PlanetBody({
  type,
  near = HOME,
  pi,
  actions,
}: {
  type: PlanetType;
  near?: HomeSystem;
  pi: PiData;
  actions: OverlayActions;
}) {
  const planet = NEW_PLANETS.find((each) => each.type === type);
  const { unlockedBy } = useOwnership();
  const priced = usePriced();
  const unlocked = unlockedBy(type, pi).sort(
    (a, b) => Number(b.typeId === planet?.typeId) - Number(a.typeId === planet?.typeId)
  );
  return (
    <div className="space-y-4">
      <p className="text-sm">
        All 6 of your planet slots are used, so give up Tanoo VI first. It earns the least
        {priced && ', 650.4K a day'}.
      </p>
      <Part
        heading={
          <>
            Nearest to <SystemName place={near} />
          </>
        }
      >
        <Finder type={type} near={near} />
      </Part>
      <Part heading={`${unlocked.length} products it unlocks`}>
        <ul>
          {unlocked.map((product) => (
            <li key={product.typeId}>
              <ProductButton
                typeId={product.typeId}
                name={product.name}
                figure={
                  priced
                    ? (ISK_PER_DAY[product.name] ??
                      (planet?.typeId === product.typeId ? planet.isk : undefined))
                    : undefined
                }
                onClick={() => actions.onMap(product.typeId)}
              />
            </li>
          ))}
        </ul>
      </Part>
    </div>
  );
}

function OwnLayout({ colony }: { colony: SampleColony }) {
  const [note, setNote] = useState<string | null>(null);
  return (
    <div className="space-y-2 pt-1">
      <p className="text-sm">
        {`Or copy your layout from ${colony.name}${colony.pilot ? `, ${colony.pilot.name}` : ''}.`}
      </p>
      <span className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => setNote('Template copied')}>
          Copy template
        </Button>
        <Button size="sm" onClick={() => setNote('Template downloaded')}>
          Download template
        </Button>
        <span role="status" className="text-xs text-text-dim">
          {note}
        </span>
      </span>
      <p className="text-[0.6875rem] text-text-dim">In game: Templates → Import &amp; Export.</p>
    </div>
  );
}

function HowBody({ typeId, pi }: { typeId: number; pi: PiData }) {
  const priced = usePriced();
  const own = useOwnership();
  const idea = [...IDEAS, ...MORE_IDEAS].find((each) => each.typeId === typeId);
  if (!idea) return null;
  const source = own.any
    ? [...COLONIES, ...ALT_COLONIES].find((colony) =>
        colony.product.split(', ').includes(idea.name)
      )
    : undefined;
  const raws = rawInputsOf(typeId, pi);
  const processed = idea.tier === 2 ? pi.schematics[String(typeId)].inputs : [];
  const pins = [
    { key: 'pad', icon: <Icon.PiLaunchpad className="size-5" />, text: '1 launchpad' },
    ...raws.map((raw) => ({
      key: `raw-${raw}`,
      icon: <TypeIcon typeId={raw} size={32} width={20} height={20} />,
      text: `${idea.tier === 1 ? '2 extractors' : 'Extractor'} on ${nameOf(raw, pi)}`,
    })),
    ...processed.map((input) => ({
      key: `p1-${input.typeID}`,
      icon: <TypeIcon typeId={input.typeID} size={32} width={20} height={20} />,
      text: `Basic factory making ${nameOf(input.typeID, pi)}`,
    })),
    {
      key: 'out',
      icon: <TypeIcon typeId={typeId} size={32} width={20} height={20} />,
      text: `${idea.tier === 2 ? 'Advanced factory' : '2 basic factories'} making ${idea.name}`,
    },
  ];
  return (
    <div className="space-y-4">
      <Part heading={`1. Use a planet: ${title(idea.planet)}`}>
        <p className="flex items-center gap-2 text-sm">
          <PlanetImage type={idea.planet} size={28} />
          {own.any
            ? `You have ${orList(own.coloniesOn([idea.planet]), 'and')}.`
            : `Any ${title(idea.planet)} planet will do.`}
        </p>
      </Part>
      <Part heading="2. Build this">
        <ul className="divide-y divide-line">
          {pins.map((pin) => (
            <li key={pin.key} className="flex items-center gap-2 py-1.5 text-sm">
              <span className="flex size-5 shrink-0 justify-center text-text-dim">{pin.icon}</span>
              {pin.text}
            </li>
          ))}
        </ul>
        <p className="text-xs text-text-dim">{`Fits a level ${idea.tier === 1 ? 4 : 5} Command Center`}</p>
        <LoadMeter label="CPU" used={idea.tier === 1 ? 26 : 41} budget={100} />
        <LoadMeter label="Power" used={idea.tier === 1 ? 59 : 82} budget={100} />
        {source && <OwnLayout colony={source} />}
      </Part>
      <Part heading="3. Keep it running">
        <Facts
          facts={[
            { label: 'Restart', value: 'Every 2 days' },
            { label: 'Haul', value: `${idea.haul} m³ a week to`, place: JITA },
            ...(priced ? [{ label: 'Earns', value: `${idea.isk} ISK a day` }] : []),
          ]}
        />
      </Part>
    </div>
  );
}

function CustomsBody() {
  const [rate, setRate] = useState('10');
  const [own, setOwn] = useState<Record<string, string>>({});
  const [off, setOff] = useState<readonly string[]>([]);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm">
        <span className="flex-1">
          Customs for all of <SystemName place={TANOO} />
        </span>
        <TextInput
          size="sm"
          aria-label="Customs for all of Tanoo, percent"
          value={rate}
          onChange={(event) => setRate(event.target.value)}
          inputMode="decimal"
          className="w-16 text-right"
        />
        %
      </div>
      <Part heading="Planets to plan with">
        <ul className="divide-y divide-line">
          {[...COLONIES]
            .sort((a, b) => a.id.localeCompare(b.id))
            .map((colony) => {
              const included = !off.includes(colony.id);
              return (
                <li key={colony.id} className="flex items-center gap-3 py-2 text-sm">
                  <label className="flex min-w-0 flex-1 items-center gap-3 touch:min-h-11">
                    <Checkbox
                      checked={included}
                      onChange={() =>
                        setOff(
                          included ? [...off, colony.id] : off.filter((id) => id !== colony.id)
                        )
                      }
                    />
                    <PlanetImage type={colony.type} size={24} />
                    <span className={cx('min-w-0', !included && 'text-text-dim')}>
                      {colony.name}
                      <span className="block text-xs text-text-dim">
                        {included ? colony.product : 'Left out of the plan'}
                      </span>
                    </span>
                  </label>
                  <TextInput
                    size="sm"
                    aria-label={`Customs for ${colony.name}, percent`}
                    placeholder={rate}
                    value={own[colony.id] ?? ''}
                    onChange={(event) => setOwn({ ...own, [colony.id]: event.target.value })}
                    inputMode="decimal"
                    className="w-16 text-right"
                  />
                  %
                </li>
              );
            })}
        </ul>
        <p className="text-xs text-text-dim">Leave a rate empty to use the Tanoo rate.</p>
      </Part>
    </div>
  );
}

function ProductPickBody({ pi, actions }: { pi: PiData; actions: OverlayActions }) {
  const [query, setQuery] = useState('');
  const shown = productsOf(pi)
    .filter((product) => product.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="space-y-2">
      <SearchInput
        aria-label="Find a product"
        placeholder="Find a product"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <ul className="h-80 overflow-y-auto">
        {shown.map((product) => (
          <li key={product.typeId}>
            <ProductButton
              typeId={product.typeId}
              name={product.name}
              onClick={() => actions.onPlanProduct(product.typeId)}
            >
              <Tier tier={product.tier} />
            </ProductButton>
          </li>
        ))}
        {shown.length === 0 && <li className="py-3 text-sm text-text-dim">No product matches.</li>}
      </ul>
    </div>
  );
}

function RichnessBody({ colonyId, pi }: { colonyId: string; pi: PiData }) {
  const colony = COLONIES.find((each) => each.id === colonyId) ?? COLONIES[0];
  const resources = pi.raw
    .filter((raw) => (raw.planetTypes as readonly string[]).includes(colony.type))
    .map((raw) => ({ typeId: raw.typeID, name: raw.name }));
  return (
    <ColonyRichness
      planetId={40000000 + COLONIES.indexOf(colony)}
      type={colony.type}
      resources={resources}
    />
  );
}

function headingOf(
  overlay: Overlay,
  pi: PiData,
  own: Ownership
): { title: string; subtitle?: string } {
  switch (overlay.kind) {
    case 'chain':
      return { title: nameOf(overlay.typeId, pi) };
    case 'planet':
      return {
        title: `Add ${overlay.type === 'ice' ? 'an' : 'a'} ${title(overlay.type)} planet`,
        subtitle: `You have ${orList(own.types.map(title), 'and')}`,
      };
    case 'how':
      return { title: `How to make ${nameOf(overlay.typeId, pi)}` };
    case 'richness':
      return {
        title: `What is rich on ${COLONIES.find((colony) => colony.id === overlay.colonyId)?.name}?`,
      };
    case 'customs':
      return { title: 'Planets and customs' };
    case 'product':
      return { title: 'Add a product' };
    case 'explainer':
      return { title: '' };
  }
}

export function Overlays({
  overlay,
  onClose,
  actions,
}: {
  overlay: Overlay | null;
  onClose: () => void;
  actions: OverlayActions;
}) {
  const load = useAsyncLoad(loadPi);
  const own = useOwnership();
  if (overlay?.kind === 'explainer') return <PiExplainer open onClose={onClose} />;
  if (overlay === null || load.status !== 'ready') return null;
  const pi = load.data;
  const heading = headingOf(overlay, pi, own);
  if (overlay.kind === 'product') {
    return (
      <Modal open onClose={onClose} title={heading.title} sheetOnPhone>
        <ProductPickBody pi={pi} actions={actions} />
      </Modal>
    );
  }
  return (
    <SlideOver
      open
      onClose={onClose}
      title={heading.title}
      subtitle={heading.subtitle}
      contentKey={JSON.stringify(overlay)}
    >
      {overlay.kind === 'chain' && <ChainBody typeId={overlay.typeId} pi={pi} actions={actions} />}
      {overlay.kind === 'planet' && (
        <PlanetBody type={overlay.type} near={overlay.near} pi={pi} actions={actions} />
      )}
      {overlay.kind === 'how' && <HowBody typeId={overlay.typeId} pi={pi} />}
      {overlay.kind === 'richness' && <RichnessBody colonyId={overlay.colonyId} pi={pi} />}
      {overlay.kind === 'customs' && <CustomsBody />}
    </SlideOver>
  );
}
