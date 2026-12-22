import type { Meta, StoryObj } from '@storybook/react-vite';
import { SwapEnds } from '@/components/ui/icons';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  CollapsiblePanel,
  Eyebrow,
  NativeSelect,
  PageHeader,
  Panel,
  ProgressBar,
  SegmentedControl,
  Tabs,
  TabPanel,
  TextInput,
  TypeIcon,
  useTabsId,
} from '@/components/ui';
import { PlanetImage } from '@/features/pi/PlanetImage';
import { NewComponent } from './NewComponent';

const meta = {
  title: 'mockups/PiClarity',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen', shell: { path: '/planetary-industry/colonies' } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
const phone = { viewport: { value: 'mobile1', isRotated: false } };
const roster = [
  {
    name: 'Akiainavas II',
    type: 'barren',
    output: 'Mechanical Parts',
    time: 'Expired 48m ago',
    at: '11:12',
    action: 'Restart Base Metals',
    note: 'Restart the extractor in EVE. The factory has about 5 hours of inputs left.',
    fill: 64,
    storage: '6,400',
    cpu: 82,
    grid: 91,
    pins: '2 extractors · 6 basic · 2 advanced',
    daily: '240 units',
    next: 'Move Mechanical Parts to III on your daily run.',
  },
  {
    name: 'Akiainavas IV',
    type: 'lava',
    output: 'Consumer Electronics',
    time: 'Ends in 2h 15m',
    at: '14:15',
    action: 'Reset Heavy Metals',
    note: 'Reset during the same login as II, or return by 14:15 EVE. Check the head placement before submitting.',
    fill: 83,
    storage: '8,300',
    cpu: 74,
    grid: 87,
    pins: '2 extractors · 5 basic · 2 advanced',
    daily: '180 units',
    next: 'Two factories can run 12 more cycles if you bring extra P1 inputs.',
  },
  {
    name: 'Akiainavas III',
    type: 'barren',
    output: 'Robotics',
    time: 'Factory only',
    at: '—',
    action: 'Check factory inputs',
    note: 'Haul Mechanical Parts from II and Consumer Electronics from IV. Verify stock in EVE before delivery.',
    fill: 42,
    storage: '4,200',
    cpu: 65,
    grid: 49,
    pins: '1 advanced · 2 storage facilities',
    daily: '54 units',
    next: 'Consumer Electronics limits production to 18 cycles per day.',
  },
  {
    name: 'Akiainavas V',
    type: 'storm',
    output: 'Coolant',
    time: '1d 6h left',
    at: 'Tomorrow 18:00',
    action: 'Keep extracting',
    note: 'The Water and Electrolytes lines are balanced. Collect Coolant on the next run.',
    fill: 51,
    storage: '5,100',
    cpu: 71,
    grid: 82,
    pins: '2 extractors · 4 basic · 1 advanced',
    daily: '120 units',
    next: 'No changes needed before tomorrow.',
  },
  {
    name: 'Akiainavas VI',
    type: 'gas',
    output: 'Electrolytes',
    time: '2d 4h left',
    at: 'In 2 days · 16:00',
    action: 'Collect Electrolytes',
    note: 'Clear the launchpad on your next haul. Storage may fill before extraction finishes.',
    fill: 78,
    storage: '7,800',
    cpu: 48,
    grid: 70,
    pins: '1 extractor · 4 basic',
    daily: '2,400 units',
    next: 'Consider exporting spare Electrolytes to a Coolant factory.',
  },
] as const;
type Colony = (typeof roster)[number];
const recipes = [
  {
    name: 'Mechanical Parts',
    id: 3689,
    planet: roster[0],
    feed: ['Reactive Metals', 'Precious Metals'],
    raw: ['Base Metals', 'Noble Metals'],
    base: 240,
  },
  {
    name: 'Consumer Electronics',
    id: 9836,
    planet: roster[1],
    feed: ['Toxic Metals', 'Chiral Structures'],
    raw: ['Heavy Metals', 'Non-CS Crystals'],
    base: 180,
  },
  {
    name: 'Coolant',
    id: 9832,
    planet: roster[3],
    feed: ['Water', 'Electrolytes'],
    raw: ['Aqueous Liquids', 'Ionic Solutions'],
    base: 120,
  },
];
const isk = (value: number) => Math.round(value).toLocaleString('en-US') + ' ISK';
const layout = 'grid items-start gap-4 xl:grid-cols-[minmax(0,1.85fr)_minmax(20rem,1fr)]';
const stack = 'min-w-0 space-y-3';
const line = 'flex flex-wrap items-center justify-between gap-2';
function Extra({ title, children }: { title: string; children: ReactNode }) {
  const [open, toggle] = useState(false);
  return (
    <CollapsiblePanel title={title} expanded={open} onToggle={() => toggle(!open)}>
      {children}
    </CollapsiblePanel>
  );
}
function Item({ id, name }: { id: number; name: string }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <TypeIcon typeId={id} size={32} width={28} height={28} />
      {name}
    </span>
  );
}
function Meter({ name, value }: { name: string; value: number }) {
  return (
    <div className="space-y-1">
      <div className={line}>
        <span>{name}</span>
        <span className="tabular-nums">{value}%</span>
      </div>
      <ProgressBar label={name} value={value} tone={value >= 80 ? 'warning' : 'accent'} />
    </div>
  );
}
function Summary({ stats }: { stats: string[][] }) {
  return (
    <div className="grid grid-cols-2 gap-3 border-b border-line pb-3 md:grid-cols-4">
      {stats.map(([label, value]) => (
        <div key={label}>
          <Eyebrow>{label}</Eyebrow>
          <strong className="mt-1 block">{value}</strong>
        </div>
      ))}
    </div>
  );
}
function useScenario() {
  const [goal, updateGoal] = useState(72);
  function setGoal(n: number) {
    updateGoal(n);
    if (n < 57) setBoost(false);
  }
  const [coolant, setCoolant] = useState(120);
  const [boost, setBoost] = useState(false);
  const [hub, setHub] = useState('Jita');
  const [tax, setTax] = useState(5);
  const [days, setDays] = useState(1);
  const price = hub === 'Jita' ? 85000 : 81500;
  const rate = 1 - tax / 100;
  const target = Math.floor(goal / 3) * 3;
  const now = Math.min(target, 54);
  const made = Math.min(target, boost ? 72 : 54);
  const extra = Math.max(0, ((made - 54) / 3) * 10);
  const cost = extra * 8 * 2 * 460;
  const cool = Math.min(120, Math.floor(coolant / 5) * 5);
  const sales = (made * price + cool * 7200) * rate;
  const before = (54 * price + 120 * 7200) * rate;
  const required = (target / 3) * 10;
  const missing = Math.max(0, required - (boost ? 240 : 180));
  return {
    goal,
    setGoal,
    coolant,
    setCoolant,
    boost,
    setBoost,
    hub,
    setHub,
    tax,
    setTax,
    days,
    setDays,
    price,
    rate,
    now,
    made,
    extra,
    cost,
    cool,
    sales,
    before,
    required,
    missing,
  };
}
type Scenario = ReturnType<typeof useScenario>;
function Improve({ s }: { s: Scenario }) {
  if (s.goal < 57)
    return (
      <p className="text-text-dim">
        Current inputs cover this target. Increase the Robotics goal to test extra supply.
      </p>
    );
  return (
    <div className="space-y-2">
      <label className="flex min-h-9 items-center gap-2 font-semibold">
        <Checkbox checked={s.boost} onChange={(e) => s.setBoost(e.target.checked)} />
        Supply extra inputs to IV
      </label>
      <p className="text-xs text-text-dim">
        Up to 480 Toxic Metals and 480 Chiral Structures per day unlock 12 more factory cycles. No
        new pins.
      </p>
      <div className={line}>
        <span>{s.boost ? 'Included gain' : 'Potential gain'}</span>
        <strong className="text-success">
          +
          {isk(
            (Math.min(72, Math.floor(s.goal / 3) * 3) - s.now) *
              (s.price * s.rate - (10 / 3) * 16 * 460)
          )}{' '}
          / day
        </strong>
      </div>
    </div>
  );
}
type Jump = (tab: string, planet?: Colony) => void;
function showDetail() {
  if (window.innerWidth < 1280)
    requestAnimationFrame(() =>
      document.getElementById('pi-detail')?.scrollIntoView({ block: 'center' })
    );
}
function ColoniesView({ s, jump, selected }: { s: Scenario; jump: Jump; selected: Colony }) {
  const [filter, setFilter] = useState('All');
  const [order, setOrder] = useState('Urgency');
  const colonies = roster.filter((_, i) => filter === 'All' || i < 2);
  if (order === 'Storage') colonies.sort((a, b) => b.fill - a.fill);
  const p = selected;
  return (
    <>
      <Summary
        stats={[
          ['Colony slots', '5 of 6'],
          ['Extractor resets', '2 within 3h'],
          ['Next haul', 'Today · 16:00'],
          ['Current output / day', '54 Robotics · 120 Coolant'],
        ]}
      />
      <div className={layout}>
        <div className={stack}>
          <Panel
            title="Colonies"
            actions={
              <NativeSelect
                size="sm"
                aria-label="Order colonies by"
                value={order}
                onChange={(e) => setOrder(e.target.value)}
              >
                <option>Urgency</option>
                <option>Storage</option>
              </NativeSelect>
            }
            meta={
              <SegmentedControl
                size="sm"
                label="Colony view"
                value={filter}
                onChange={setFilter}
                options={[
                  { label: 'All 5', value: 'All' },
                  { label: 'Resets 2', value: 'Resets' },
                ]}
              />
            }
          >
            <div className="hidden grid-cols-[1.5fr_1fr_0.8fr_1fr] gap-3 pb-2 md:grid">
              {['Colony / product', 'Extractor', 'Launchpad', 'Output / day'].map((t) => (
                <Eyebrow key={t}>{t}</Eyebrow>
              ))}
            </div>
            <div className="divide-y divide-line">
              {colonies.map((c) => (
                <div
                  key={c.name}
                  className={
                    'grid grid-cols-2 items-center gap-3 py-2 md:grid-cols-[1.5fr_1fr_0.8fr_1fr] ' +
                    (p === c ? 'bg-accent/5' : '')
                  }
                >
                  <Button
                    wrap
                    align="start"
                    variant={p === c ? 'accent' : 'ghost'}
                    aria-pressed={p === c}
                    onClick={() => jump('colonies', c)}
                    className="px-1! tracking-normal! normal-case!"
                  >
                    <PlanetImage type={c.type} size={32} />
                    <span className="text-left">
                      <strong>{c.name}</strong>
                      <span className="block text-xs font-normal text-text-dim">{c.output}</span>
                    </span>
                  </Button>
                  <div className="max-md:text-right">
                    <strong
                      className={
                        c === roster[0]
                          ? 'text-danger'
                          : c === roster[1]
                            ? 'text-warning'
                            : 'text-text'
                      }
                    >
                      {c.time}
                    </strong>
                    <p className="text-xs text-text-dim">{c.at}</p>
                  </div>
                  <Meter name="Used" value={c.fill} />
                  <span className="tabular-nums max-md:text-right">{c.daily}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-text-dim">
              Storage is a snapshot. Output assumes timely resets and steady inputs.
            </p>
          </Panel>
          <Panel title="Supply run" actions={<Cadence s={s} />}>
            <p className="mb-2 text-text-dim">For the proposed plan · check stock before hauling</p>
            {[
              ['II → III', 'Mechanical Parts', (s.made / 3) * 10],
              ['IV → III', 'Consumer Electronics', (s.made / 3) * 10],
              ['Market → IV', 'Toxic Metals + Chiral Structures', s.extra * 8],
            ].map(
              ([route, item, n]) =>
                Number(n) > 0 && (
                  <div
                    className="grid grid-cols-[1fr_2fr_auto] gap-2 border-t border-line py-2"
                    key={route}
                  >
                    <span>{route}</span>
                    <strong>{item}</strong>
                    <span>
                      {Number(n) * s.days}
                      {route === 'Market → IV' ? ' each' : ''}
                    </span>
                  </div>
                )
            )}
            <p>
              Collect {s.made * s.days} Robotics and {s.cool * s.days} Coolant for {s.hub}.
            </p>
          </Panel>
        </div>
        <div className={stack}>
          <Panel title="Today" meta="12:00 EVE">
            <div className="space-y-3">
              {[
                ['Now', 'Restart Base Metals', 0],
                ['By 14:15', 'Reset Heavy Metals', 1],
                ['16:00', 'Check factory stock', 2],
              ].map(([time, task, i]) => (
                <div className={line} key={time}>
                  <div>
                    <Eyebrow>{time}</Eyebrow>
                    <strong>{task}</strong>
                  </div>
                  <Button size="sm" onClick={() => jump('colonies', roster[Number(i)])}>
                    {roster[Number(i)].name}
                  </Button>
                </div>
              ))}
            </div>
            <p className="mt-3 border-t border-line pt-2 text-text-dim">
              One Reset Run now covers both extractors in about 5 minutes.
            </p>
          </Panel>
          <div id="pi-detail">
            <Panel title={p.name} meta={p.type}>
              <div className="space-y-3" aria-live="polite">
                <div className="flex items-center gap-3">
                  <PlanetImage type={p.type} size={48} />
                  <div>
                    <Eyebrow>{p.output}</Eyebrow>
                    <strong>{p.action}</strong>
                  </div>
                </div>
                <p>{p.note}</p>
                <div className="grid grid-cols-2 gap-4">
                  <Meter name="CPU" value={p.cpu} />
                  <Meter name="Powergrid" value={p.grid} />
                </div>
                <p className="text-xs text-text-dim">
                  {p.pins}
                  <br />
                  Launchpad · {p.storage} / 10,000 m³
                </p>
                <p>{p.next}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="accent" onClick={() => jump('map', p)}>
                    Trace product
                  </Button>
                  <Button onClick={() => jump('plan')}>Plan changes</Button>
                </div>
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
}
function Cadence({ s }: { s: Scenario }) {
  return (
    <NativeSelect
      size="sm"
      aria-label="Haul interval"
      value={s.days}
      onChange={(e) => s.setDays(Number(e.target.value))}
    >
      {[1, 2, 3].map((n) => (
        <option value={n} key={n}>
          {n === 1 ? 'Daily' : n + ' days'}
        </option>
      ))}
    </NativeSelect>
  );
}
function PlanView({ s, jump }: { s: Scenario; jump: Jump }) {
  const [mode, setMode] = useState('Goals');
  return (
    <>
      <div className={line}>
        <SegmentedControl
          label="Planning mode"
          options={['Goals', 'Improve', 'Find setups'].map((value) => ({ value, label: value }))}
          value={mode}
          onChange={setMode}
        />
        <div className="flex items-center gap-2">
          <Eyebrow>Sell at</Eyebrow>
          <NativeSelect
            aria-label="Sell at"
            value={s.hub}
            onChange={(e) => s.setHub(e.target.value)}
          >
            <option>Jita</option>
            <option>Amarr</option>
          </NativeSelect>
        </div>
      </div>
      <div className={layout}>
        <div className={stack}>
          {mode === 'Goals' ? (
            <Panel title="Production goals" meta="Units per day">
              {(
                [
                  [9848, 'Robotics', s.goal, s.made, s.setGoal, 3, 72],
                  [9832, 'Coolant', s.coolant, s.cool, s.setCoolant, 5, 120],
                ] as const
              ).map(([id, name, value, made, change, step, max]) => (
                <div
                  key={name}
                  className="grid grid-cols-[1fr_6rem] items-center gap-3 border-b border-line py-3 last:border-0 md:grid-cols-[1fr_6rem_1.35fr_auto]"
                >
                  <Item id={id} name={String(name)} />
                  <TextInput
                    aria-label={name + ' daily goal'}
                    type="number"
                    min={0}
                    max={max}
                    step={step}
                    value={value}
                    onChange={(e) => {
                      change(Math.min(max, Math.max(0, Math.floor(Number(e.target.value)))));
                    }}
                  />
                  <div className="space-y-2">
                    <strong className={made === value ? 'text-success' : 'text-warning'}>
                      {String(made)} of {String(value)} / day
                    </strong>
                    <ProgressBar
                      label={String(name)}
                      value={made}
                      max={value || 1}
                      tone={made === value ? 'success' : 'warning'}
                    />
                  </div>
                  <Button
                    size="sm"
                    onClick={() => jump('map', name === 'Robotics' ? roster[2] : roster[3])}
                  >
                    View chain
                  </Button>
                </div>
              ))}
              <p className="text-xs text-text-dim">
                Whole batches only · 3 Robotics or 5 Coolant per cycle. One factory each, up to 24
                cycles a day.
              </p>
            </Panel>
          ) : mode === 'Improve' ? (
            <Panel title="Improvements by priority">
              <div className="space-y-3">
                <strong>1. Protect existing output</strong>
                <p>
                  Restart II before the input buffer runs out in about 5 hours. Reset IV at the same
                  time.
                </p>
                <Button onClick={() => jump('colonies', roster[0])}>Check resets</Button>
                <p className="border-t border-line pt-3 font-semibold">
                  2. Use the idle hours on IV
                </p>
                <Improve s={s} />
              </div>
            </Panel>
          ) : (
            <Panel title="One-planet setups" meta={'Est. daily sales at ' + s.hub + ' after fees'}>
              {[recipes[2], recipes[0], recipes[1]].map((r, i) => (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3"
                  key={r.id}
                >
                  <Item {...r} />
                  <span className="capitalize">{r.planet.type}</span>
                  <strong>
                    {isk([864000, 780000, 720000][i] * s.rate * (s.hub === 'Jita' ? 1 : 0.95))}
                  </strong>
                  <Button size="sm" onClick={() => jump('map', r.planet)}>
                    Recipe
                  </Button>
                </div>
              ))}
              <p className="mt-2 text-text-dim">
                One free colony slot. Compare a new planet with improving IV before committing.
              </p>
            </Panel>
          )}
          <Panel title="Colony assignments" meta="Daily supply">
            <div className="divide-y divide-line">
              {recipes.map((r) => (
                <div
                  className="grid grid-cols-2 items-center gap-2 py-3 md:grid-cols-[1fr_1.3fr_1fr_auto]"
                  key={r.id}
                >
                  <Button size="sm" onClick={() => jump('colonies', r.planet)}>
                    {r.planet.name}
                  </Button>
                  <Item {...r} />
                  <span>{r.base + (r.id === 9836 ? s.extra : 0)} available</span>
                  <span className={r.id === 9836 && s.missing ? 'text-warning' : 'text-text-dim'}>
                    {r.id === 9836 && s.missing
                      ? s.missing + ' short'
                      : r.id === 9832
                        ? 'Sell at ' + s.hub
                        : (s.made / 3) * 10 + ' to III'}
                  </span>
                </div>
              ))}
            </div>
            <div className={line + ' border-t border-line pt-3'}>
              <Item id={9848} name="Robotics" />
              <span>III · {s.made / 3} of 24 cycles</span>
              <span>
                {s.made} to {s.hub}
              </span>
            </div>
          </Panel>
          <Extra title="Hauling & market assumptions">
            <div className={line}>
              <span>Route · II and IV to III, then {s.hub}</span>
              <Cadence s={s} />
            </div>
            <div className={line + ' mt-2'}>
              <span>Estimated fees on sales</span>
              <NativeSelect
                aria-label="Estimated fees"
                value={s.tax}
                onChange={(e) => s.setTax(Number(e.target.value))}
              >
                {[0, 5, 10].map((n) => (
                  <option value={n} key={n}>
                    {n}%
                  </option>
                ))}
              </NativeSelect>
            </div>
            <p className="mt-2">
              Robotics {isk(s.price)} · Coolant 7,200 ISK · P1 inputs 460 ISK each. Excludes
              customs, fuel and the value of self-produced inputs.
            </p>
          </Extra>
        </div>
        <div className={stack}>
          <Panel title="Daily comparison" meta="Estimate">
            <div className="space-y-3">
              <Eyebrow>Sales after fees and purchased inputs</Eyebrow>
              <strong className="text-2xl tabular-nums">{isk(s.sales - s.cost)}</strong>
              {[
                ['', 'Current', 'Proposed'],
                ['Robotics', 54, s.made],
                ['Coolant', 120, s.cool],
                ['Extra inputs', '—', isk(s.cost)],
                ['Daily total', isk(s.before), isk(s.sales - s.cost)],
              ].map(([label, a, b]) => (
                <div
                  key={label}
                  className="grid grid-cols-[1fr_1.1fr_1.1fr] gap-1 border-b border-line pb-2 text-xs tabular-nums"
                >
                  <span className="text-text-dim">{label}</span>
                  <span className="text-right">{a}</span>
                  <strong className="text-right">{b}</strong>
                </div>
              ))}
              <div className={line}>
                <span>Daily change</span>
                <strong
                  className={
                    s.sales - s.cost > s.before
                      ? 'text-success'
                      : s.sales - s.cost < s.before
                        ? 'text-warning'
                        : 'text-text-dim'
                  }
                >
                  {s.sales - s.cost > s.before ? '+' : ''}
                  {isk(s.sales - s.cost - s.before)}
                </strong>
              </div>
            </div>
          </Panel>
          {mode !== 'Improve' && (
            <Panel title={s.missing ? 'Bottleneck · IV' : 'Input supply · IV'}>
              <div className="space-y-3">
                <p>
                  {s.missing ? (
                    <>
                      <strong className="text-warning">
                        {s.missing} more Consumer Electronics
                      </strong>{' '}
                      needed per day to run III for {s.required / 10} cycles.
                    </>
                  ) : (
                    'Both input lines cover the planned cycles.'
                  )}
                </p>
                <Improve s={s} />
                {s.missing > 0 && (
                  <Button size="sm" onClick={() => s.setGoal(54)}>
                    Lower target to 54
                  </Button>
                )}
              </div>
            </Panel>
          )}
          <Panel title="Next delivery">
            <div className={line}>
              <span>{((s.days * s.made) / 3) * 20} P2 units to III</span>
              <Button variant="accent" onClick={() => jump('colonies', roster[2])}>
                Supply run
              </Button>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
function MapView({ s, jump, origin }: { s: Scenario; jump: Jump; origin: Colony }) {
  const [product, select] = useState(
    origin === roster[3] || origin === roster[4] ? 'Coolant' : 'Robotics'
  );
  const [focus, inspect] = useState(
    origin === roster[0] ? 0 : origin === roster[3] || origin === roster[4] ? 2 : 1
  );
  const [stage, setStage] = useState(2);
  const [branch, setBranch] = useState(0);
  const r = recipes[focus];
  const robotics = product === 'Robotics';
  const needed = robotics ? s.required : s.cool;
  const output = robotics ? s.made : s.cool;
  const title =
    stage === 3 ? 'Robotics' : stage === 2 ? r.name : stage === 1 ? r.feed[branch] : r.raw[branch];
  const cycles = needed / 5;
  return (
    <>
      <div className={line}>
        <div className="flex flex-wrap items-center gap-3">
          <Eyebrow>Trace product</Eyebrow>
          <SegmentedControl
            label="Trace product"
            options={['Robotics', 'Coolant'].map((value) => ({ label: value, value }))}
            value={product}
            onChange={(v) => {
              select(v);
              inspect(v === 'Robotics' ? 1 : 2);
              setStage(2);
            }}
          />
        </div>
        <Button variant="accent" onClick={() => jump('plan')}>
          Edit daily goals
        </Button>
      </div>
      <div className={layout}>
        <div className={stack}>
          <Panel title="Production chain" meta="Select any stage to inspect it">
            <NewComponent name="Production chain">
              <div className="mt-2 hidden grid-cols-3 gap-3 md:grid">
                {['P0 · Extract', 'P1 · Process', 'P2 · Refine'].map((x) => (
                  <Eyebrow key={x}>{x}</Eyebrow>
                ))}
              </div>
              {recipes.map(
                (recipe, i) =>
                  (robotics ? i !== 2 : i === 2) && (
                    <div
                      key={recipe.id}
                      className={
                        'my-3 space-y-2 border-l-2 p-2 ' +
                        (focus === i ? 'border-accent bg-accent/5' : 'border-line')
                      }
                    >
                      <div className="flex items-center gap-2">
                        <PlanetImage type={recipe.planet.type} size={28} />
                        <strong>{recipe.planet.name}</strong>
                        <span className="text-xs text-text-dim capitalize">
                          {recipe.planet.type}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 items-center gap-2 md:grid-cols-[1fr_1fr_1fr] md:gap-6">
                        {[recipe.raw, recipe.feed].map((items, tier) => (
                          <div key={tier} className="relative space-y-2">
                            <SwapEnds
                              size={16}
                              aria-hidden
                              className="absolute top-1/2 -right-5 hidden -translate-y-1/2 text-text-dim md:block"
                            />
                            <Eyebrow className="md:hidden">P{tier}</Eyebrow>
                            {items.map((name, j) => (
                              <Button
                                key={name}
                                wrap
                                className="w-full tracking-normal! normal-case!"
                                variant={
                                  focus === i && stage === tier && branch === j ? 'accent' : 'ghost'
                                }
                                onClick={() => {
                                  inspect(i);
                                  setStage(tier);
                                  setBranch(j);
                                  showDetail();
                                }}
                              >
                                {name}
                              </Button>
                            ))}
                          </div>
                        ))}
                        <div className="col-span-2 space-y-2 md:col-span-1">
                          <Button
                            className="w-full tracking-normal! normal-case!"
                            wrap
                            variant={focus === i && stage === 2 ? 'accent' : 'ghost'}
                            onClick={() => {
                              inspect(i);
                              setStage(2);
                              showDetail();
                            }}
                          >
                            <Item {...recipe} />
                          </Button>
                          <p className={i === 1 && s.missing ? 'text-warning' : 'text-success'}>
                            {recipe.base + (i === 1 ? s.extra : 0)} available · {needed} needed
                          </p>
                        </div>
                      </div>
                    </div>
                  )
              )}
              <div className={line + ' border-t border-line pt-3'}>
                {robotics ? (
                  <Button
                    wrap
                    variant={stage === 3 ? 'accent' : 'ghost'}
                    onClick={() => {
                      setStage(3);
                      showDetail();
                    }}
                  >
                    <Item id={9848} name="P3 · Robotics" />
                  </Button>
                ) : (
                  <Item {...recipes[2]} />
                )}
                <strong>
                  {output} of {robotics ? s.goal : s.coolant} / day
                </strong>
              </div>
            </NewComponent>
          </Panel>
          {robotics && (
            <Panel title="What if" meta="Also updates Plan and Supply run">
              <Improve s={s} />
            </Panel>
          )}
        </div>
        <div id="pi-detail" className={stack}>
          <Panel title={title} meta={'P' + stage}>
            <div className="space-y-3">
              <Eyebrow>
                {
                  [
                    'Extraction',
                    'Basic Industry Facility',
                    'Advanced Industry Facility',
                    'Advanced Industry Facility',
                  ][stage]
                }
              </Eyebrow>
              {stage === 0 ? (
                <p>
                  Extract {title} on {r.planet.name}. Every 3,000 units feed one batch of{' '}
                  {r.feed[branch]}.
                </p>
              ) : (
                <>
                  <div className="divide-y divide-line">
                    {(stage === 3
                      ? recipes.slice(0, 2).map((p) => p.name)
                      : stage === 2
                        ? r.feed
                        : [r.raw[branch]]
                    ).map((input) => (
                      <div className={line + ' py-2'} key={input}>
                        <span>{input}</span>
                        <strong>{stage === 3 ? 10 : stage === 2 ? 40 : '3,000'}</strong>
                      </div>
                    ))}
                  </div>
                  <p className="border-t border-line pt-2 text-accent">
                    {stage === 3 ? 3 : stage === 2 ? 5 : 20} {title} per{' '}
                    {stage === 1 ? '30 minutes' : 'hour'}
                  </p>
                </>
              )}
              <Eyebrow>Required per day</Eyebrow>
              <p>
                {stage === 3
                  ? s.required / 10 + ' cycles on III'
                  : stage === 2
                    ? cycles + ' cycles · ' + cycles * 40 + ' of each input'
                    : stage === 1
                      ? cycles * 40 + ' units'
                      : (cycles * 6000).toLocaleString('en-US') + ' units'}
              </p>
              <Button onClick={() => jump('colonies', stage === 3 ? roster[2] : r.planet)}>
                Inspect {stage === 3 ? roster[2].name : r.planet.name}
              </Button>
            </div>
          </Panel>
          <Panel title="Planet explorer">
            <div className="space-y-3">
              {recipes.map((item, i) => (
                <div key={item.id} className={line}>
                  <div className="flex items-center gap-2 capitalize">
                    <PlanetImage type={item.planet.type} size={28} />
                    {item.planet.type}
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      select(i === 2 ? 'Coolant' : 'Robotics');
                      inspect(i);
                      setStage(2);
                    }}
                  >
                    {item.name}
                  </Button>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
function Desk({ start }: { start: string }) {
  const { t } = useTranslation();
  const tabsId = useTabsId();
  const [tab, setTab] = useState(start);
  const [planet, setPlanet] = useState<Colony>(start === 'colonies' ? roster[0] : roster[2]);
  const s = useScenario();
  const jump: Jump = (next, p) => {
    if (p) setPlanet(p);
    setTab(next);
    if (next === tab && next === 'colonies') showDetail();
    else
      requestAnimationFrame(() =>
        document.getElementById('pi-workspace')?.scrollIntoView({ block: 'start' })
      );
  };
  return (
    <div id="pi-workspace" className="mx-auto max-w-page space-y-3 px-2 py-4 text-sm md:px-4">
      <PageHeader
        title={t('pi.title')}
        meta={<span className="text-xs text-text-dim">Sample · 12:00 EVE</span>}
      />
      <Tabs
        tabsId={tabsId}
        label={t('piPlan.tabsLabel')}
        tabs={['plan', 'map', 'colonies'].map((id) => ({ id, label: t('piPlan.' + id + 'Tab') }))}
        value={tab}
        onChange={setTab}
      />
      <TabPanel tabsId={tabsId} tabId={tab} className="space-y-3">
        {tab === 'colonies' ? (
          <ColoniesView s={s} jump={jump} selected={planet} />
        ) : tab === 'map' ? (
          <MapView s={s} jump={jump} origin={planet} />
        ) : (
          <PlanView s={s} jump={jump} />
        )}
      </TabPanel>
    </div>
  );
}
export const Plan: Story = {
  render: () => <Desk start="plan" />,
  parameters: {
    docs: { description: { story: 'Compare the output and cost of a proposed change.' } },
  },
};
export const PlanPhone: Story = { ...Plan, globals: phone };
export const Map: Story = {
  render: () => <Desk start="map" />,
  parameters: {
    docs: {
      description: {
        story:
          'Trace a product from extraction to assembly. New components in this mockup include Production chain.',
      },
    },
  },
};
export const MapPhone: Story = { ...Map, globals: phone };
export const Colonies: Story = {
  render: () => <Desk start="colonies" />,
  parameters: {
    docs: {
      description: { story: 'Compare colony status, inspect pin budgets and plan the next run.' },
    },
  },
};
export const ColoniesPhone: Story = { ...Colonies, globals: phone };
