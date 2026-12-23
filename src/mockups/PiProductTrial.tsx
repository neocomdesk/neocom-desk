import { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Checkbox,
  Eyebrow,
  NativeSelect,
  Panel,
  SearchSelect,
  SlideOver,
  TextInput,
  TypeIcon,
} from '@/components/ui';
import { expandChain } from '@/engine/pi/chain';
import { buildMapGraph } from '@/features/pi/map/mapModel';
import { PlanetFinder } from '@/features/pi/map/PlanetFinder';
import { productOptions } from '@/features/pi/products';
import { loadPi } from '@/sde/loadSde';
import type { PiData } from '@/sde/types';
import { formatNumber } from '@/lib/numberLocale';
import type { PlanetType } from '@/engine/pi/goalTypes';

const row = 'flex flex-wrap items-center justify-between gap-2';
export interface Trial {
  id: number;
  units: number;
}
interface Props {
  value: Trial;
  change: (next: Trial) => void;
  close: () => void;
  trace: (product: string) => void;
}
export function PiProductTrial(props: Props) {
  const [added, add] = useState<PlanetType>();
  const [finder, find] = useState(false);
  const [all, showAll] = useState(false);
  const [data, setData] = useState<PiData>();
  const [error, fail] = useState(false);
  useEffect(() => {
    void loadPi()
      .then(setData)
      .catch(() => fail(true));
  }, []);
  return (
    <SlideOver
      open
      onClose={props.close}
      title="Try a product"
      subtitle="Separate estimate · your active plan stays unchanged"
      wide
    >
      {data ? (
        <Requirements
          {...props}
          data={data}
          added={added}
          add={add}
          finder={finder}
          find={find}
          all={all}
          showAll={showAll}
        />
      ) : (
        <p>{error ? 'Could not load recipes. Close and reopen to retry.' : 'Loading recipes…'}</p>
      )}
    </SlideOver>
  );
}
function Requirements({
  value,
  change,
  trace,
  data,
  added,
  add,
  finder,
  find,
  all,
  showAll,
}: Props & {
  data: PiData;
  added: PlanetType | undefined;
  add: (type?: PlanetType) => void;
  finder: boolean;
  find: (show: boolean) => void;
  all: boolean;
  showAll: (show: boolean) => void;
}) {
  const graph = useMemo(() => buildMapGraph(data), [data]);
  const options = useMemo(
    () => productOptions(data).map((p) => ({ id: p.typeId, name: p.name, group: 'P' + p.tier })),
    [data]
  );
  const recipe = data.schematics[value.id];
  const daily = Math.ceil(value.units / recipe.quantity) * recipe.quantity;
  const { nodes } = expandChain(value.id, data, { unitsPerHour: Math.max(1, daily) / 24 });
  const types = new Set<PlanetType>(['barren', 'gas', 'storm', 'lava']);
  if (added) types.add(added);
  const source = nodes.filter((n) => n.tier === 0);
  const missing = source.filter((n) => !graph.byId.get(n.typeId)!.hosts.some((t) => types.has(t)));
  const choices = graph.planetTypes.filter((type) =>
    (missing.length ? missing : source).some((n) => graph.byId.get(n.typeId)!.hosts.includes(type))
  );
  const nearby = added ? [added] : choices;
  const pins = nodes.reduce((total, n) => total + (n.factoryPins ?? 0), 0);
  return (
    <div className="space-y-4 p-2 text-sm">
      <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
        <div className="space-y-2">
          <Eyebrow>Product</Eyebrow>
          <SearchSelect
            options={options}
            aria-label="Trial product"
            value={value.id}
            onChange={(id) => {
              if (id !== null) {
                change({ ...value, id });
                add(undefined);
                find(false);
              }
            }}
            searchPlaceholder="Search PI products…"
            noResultsLabel="No matching products"
            className="w-full"
          />
        </div>
        <label className="space-y-2">
          <Eyebrow as="span" className="block">
            Units / day
          </Eyebrow>
          <TextInput
            aria-label="Trial units per day"
            type="number"
            min={1}
            max={1000000}
            value={value.units || ''}
            onChange={(e) =>
              change({
                ...value,
                units: Math.max(0, Math.min(1000000, Math.floor(Number(e.target.value)))),
              })
            }
          />
        </label>
      </div>
      {!daily ? (
        <p>Enter a daily quantity to calculate requirements.</p>
      ) : (
        <>
          <div className={row}>
            <div className="flex items-center gap-3">
              <TypeIcon typeId={value.id} size={64} width={40} height={40} />
              <div>
                <strong>
                  {formatNumber(daily)} {recipe.name} / day
                </strong>
                <p className="text-xs text-text-dim">
                  {formatNumber(daily / recipe.quantity)} final batches · {formatNumber(pins)}{' '}
                  factories across the chain
                </p>
              </div>
            </div>
            <Button size="sm" onClick={() => trace(recipe.name)}>
              View chain
            </Button>
          </div>
          {daily !== value.units && (
            <p className="text-warning">Rounded up to complete batches of {recipe.quantity}.</p>
          )}
          <div className="grid items-start gap-4 md:grid-cols-2">
            <Panel title="Can my planets supply it?">
              <div className="space-y-3">
                <strong className={missing.length ? 'text-warning' : 'text-success'}>
                  {missing.length
                    ? 'Missing sources for ' + missing.map((n) => n.name).join(', ')
                    : 'Your selected planet types cover all raw materials.'}
                </strong>
                <p className="text-xs text-text-dim">
                  Main pilot · {added ? 'last slot used in trial' : 'one spare slot'}. This checks
                  planet types only. Survey yield, power and links in EVE before building.
                </p>
                <div className={row}>
                  <NativeSelect
                    aria-label="Try one more planet"
                    value={added ?? ''}
                    onChange={(e) => {
                      add(graph.planetTypes.find((t) => t === e.target.value));
                      find(false);
                    }}
                  >
                    <option value="">My planets only</option>
                    {graph.planetTypes.map((t) => (
                      <option key={t} value={t}>
                        + {t}
                      </option>
                    ))}
                  </NativeSelect>
                  <Button
                    size="sm"
                    variant="accent"
                    aria-expanded={finder}
                    onClick={() => find(!finder)}
                  >
                    {finder ? 'Hide systems' : 'Find nearby planets'}
                  </Button>
                </div>
                {finder && (
                  <>
                    <p className="text-xs text-text-dim">
                      Systems with any of these types · {nearby.join(', ')}
                    </p>
                    <PlanetFinder
                      types={nearby}
                      homeSystemId={30011407}
                      homeName="Akiainavas"
                      homeSecurity={0.745255}
                    />
                  </>
                )}
              </div>
            </Panel>
            <Panel
              title="Daily requirements"
              actions={
                <label className="flex min-h-9 items-center gap-2 text-xs">
                  <Checkbox checked={all} onChange={(e) => showAll(e.target.checked)} />
                  All stages
                </label>
              }
            >
              <div className="divide-y divide-line">
                {nodes
                  .filter((n) => all || n.tier === 0)
                  .map((n) => (
                    <div className={row + ' py-2'} key={n.typeId}>
                      <div className="flex items-center gap-2">
                        <TypeIcon typeId={n.typeId} size={32} width={24} height={24} />
                        <div>
                          <strong>{n.name}</strong>
                          <p
                            className={
                              'text-xs ' + (missing.includes(n) ? 'text-warning' : 'text-text-dim')
                            }
                          >
                            {n.tier === 0
                              ? graph.byId.get(n.typeId)!.hosts.join(', ')
                              : 'P' +
                                n.tier +
                                ' · ' +
                                n.factoryPins +
                                ' ' +
                                (n.factoryPins === 1 ? 'factory' : 'factories')}
                          </p>
                        </div>
                      </div>
                      <span className="tabular-nums">
                        {formatNumber(Math.round(n.unitsPerHour * 24))}
                      </span>
                    </div>
                  ))}
              </div>
              <p className="mt-2 text-xs text-text-dim">
                Average inputs at steady production, rounded to units. Factory counts assume
                continuous operation.
              </p>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
