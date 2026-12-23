import { PiProductTrial, type Trial } from './PiProductTrial';
import { formatNumber } from '@/lib/numberLocale';
import { formatIsk } from '@/lib/isk';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Refresh, Settings } from '@/components/ui/icons';
import { PiRecipeBrowser } from './PiRecipeBrowser';
import { PiExplainer } from '@/features/pi/PiExplainer';
import {
  CUSTOMS_TAXABLE_VALUE as taxable,
  IMPORT_TAXABLE_FRACTION as importFraction,
} from '@/engine/pi/chain';
import { jumpDistancesFrom } from '@/engine/route/jumpRoute';
import { loadJumpGraph } from '@/sde/jumpGraph';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  SlideOver,
  IconButton,
  FilterChip,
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
    note: 'The factory has about 5 hours of inputs left. Reset II and IV in the same login.',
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
    next: 'Inspect the idle cycles before supplying more inputs.',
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
    next: 'Check whether III has enough inputs for 18 cycles.',
  },
  {
    name: 'Akiainavas V',
    type: 'storm',
    output: 'Coolant',
    time: '1d 6h left',
    at: 'Tomorrow 18:00',
    action: 'Check next reset',
    note: 'The Water and Electrolytes lines are balanced. Collect Coolant on the next run.',
    fill: 51,
    storage: '5,100',
    cpu: 71,
    grid: 82,
    pins: '2 extractors · 4 basic · 1 advanced',
    daily: '120 units',
    next: 'Verify the next reset time.',
  },
  {
    name: 'Akiainavas VI',
    type: 'gas',
    output: 'Electrolytes',
    time: '2d 4h left',
    at: 'In 2 days · 16:00',
    action: 'Free up storage',
    note: 'Clear the launchpad on your next haul. Storage may fill before extraction finishes.',
    fill: 78,
    storage: '7,800',
    cpu: 48,
    grid: 70,
    pins: '1 extractor · 4 basic',
    daily: '2,400 units',
    next: 'Move spare Electrolytes to a Coolant factory.',
  },
] as const;
const altPlanet = {
  ...roster[0],
  name: 'Jita IV',
  time: 'Expired 1h ago',
  at: '11:00',
  fill: 52,
  storage: '5,200',
  note: 'Switch to Mira in EVE and restart Base Metals on Jita IV.',
  next: 'Collect the output for Mira at the customs office.',
} as const;
type Colony = (typeof roster)[number] | typeof altPlanet;
const recipes = [
  { name: 'Mechanical Parts', id: 3689, planet: roster[0], base: 240 },
  { name: 'Consumer Electronics', id: 9836, planet: roster[1], base: 180 },
  { name: 'Coolant', id: 9832, planet: roster[3], base: 120 },
];
const isk = (value: number) => formatIsk(value) + ' ISK';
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
function useScenario() {
  const [pilot, setPilot] = useState('Main pilot');
  const alts = pilot === 'All pilots';
  const mira = pilot === 'Mira';
  const [lead, setLead] = useState<Record<string, number>>({ 'Main pilot': 60, Mira: 0 });
  const [overrides, override] = useState<Record<string, number>>({});
  const [trial, setTrial] = useState<Trial>({ id: 3779, units: 120 });
  const [testing, test] = useState(false);
  const [alerts, showAlerts] = useState(false);
  const [done, mark] = useState<string[]>([]);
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
  const [customs, setCustoms] = useState(5);
  const [excluded, exclude] = useState<string[]>([]);
  const roboticsEnabled = roster.slice(0, 3).every((p) => !excluded.includes(p.name));
  const coolantEnabled = !excluded.includes(roster[3].name);
  const price = hub === 'Jita' ? 85000 : 81500;
  const rate = 1 - tax / 100;
  const target = roboticsEnabled ? Math.floor(goal / 3) * 3 : 0;
  const now = Math.min(target, 54);
  const made = Math.min(target, boost ? 72 : 54);
  const extra = Math.max(0, ((made - 54) / 3) * 10);
  const cost = extra * 8 * 2 * 460;
  const cool = coolantEnabled ? Math.min(120, Math.floor(coolant / 5) * 5) : 0;
  const [ii, iv, iii, v] = roster.map((p) => (overrides[p.name] ?? customs) / 100);
  const fees = (r: number, c: number, e: number) =>
    r * taxable[3] * iii +
    c * taxable[2] * v +
    (r / 3) * 10 * taxable[2] * (ii + iv + 2 * iii * importFraction) +
    e * 16 * taxable[1] * importFraction * iv;
  const duty = fees(made, cool, extra);
  const sales = (made * price + cool * 7200) * rate - duty;
  const before = (54 * price + 120 * 7200) * rate - fees(54, 120, 0);
  const gain =
    (target - now) * price * rate -
    ((target - now) / 3) * 10 * 16 * 460 -
    (fees(target, cool, ((target - now) / 3) * 10) - fees(now, cool, 0));
  const p1 = (hub === 'Jita' ? 5600000 : 5400000) * rate - 3000 * taxable[1] * (ii + iv + iii + v);
  const required = (target / 3) * 10;
  const missing = Math.max(0, required - (boost ? 240 : 180));
  return {
    pilot,
    setPilot,
    alts,
    mira,
    lead,
    setLead,
    overrides,
    override,
    trial,
    setTrial,
    testing,
    test,
    alerts,
    showAlerts,
    done,
    mark,
    gain,
    customs,
    setCustoms,
    duty,
    p1,
    excluded,
    exclude,
    roboticsEnabled,
    coolantEnabled,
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
  if (!s.roboticsEnabled) return <p>Include II, III and IV in the plan to make Robotics.</p>;
  if (s.goal < 57)
    return (
      <p className="text-text-dim">
        Current inputs cover the planned cycles. Raise the target to at least 57 to test extra
        supply.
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
        <strong className="text-success">+{isk(s.gain)} / day</strong>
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
  const { alts, mira, done, mark } = s;
  const [order, setOrder] = useState('Priority');
  const p = selected;
  const rows = mira ? [altPlanet] : alts ? [...roster, altPlanet] : [...roster];
  const groups = [
    {
      name: 'Do now',
      items: rows.filter((c) => c === roster[0] || c === roster[1] || c === altPlanet),
    },
    { name: 'Quick wins', items: mira ? [] : [roster[4]] },
    { name: 'Running', items: mira ? [] : [roster[2], roster[3]] },
  ];
  const deadline = (c: Colony) =>
    c === altPlanet ? 0 : [0, 17, 60, 49, 9][roster.indexOf(c as (typeof roster)[number])];
  const tasks = [p.action, p.next];
  return (
    <>
      <div className={line}>
        <div>
          <h2 className="text-lg font-semibold">
            {mira
              ? '1 colony needs attention'
              : alts
                ? '3 colonies across 2 pilots need attention'
                : '2 colonies need attention'}
          </h2>
          <p className="text-text-dim">
            {mira ? (
              'Reset now · about 3 minutes'
            ) : (
              <>One Reset Run now · about {alts ? 8 : 5} minutes · next haul at 16:00 EVE</>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <NativeSelect
            aria-label="Colony pilot"
            value={s.pilot}
            onChange={(e) => {
              const name = e.target.value;
              s.setPilot(name);
              if (name === 'Mira') jump('colonies', altPlanet);
              else if (name === 'Main pilot' && p === altPlanet) jump('colonies', roster[0]);
            }}
          >
            {['Main pilot', 'Mira', 'All pilots'].map((name) => (
              <option key={name}>{name}</option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Order colonies by"
            value={order}
            onChange={(e) => setOrder(e.target.value)}
          >
            <option>Priority</option>
            <option>Storage</option>
          </NativeSelect>
          <Button onClick={() => s.showAlerts(true)}>Reset alerts</Button>
        </div>
      </div>
      <div className={layout}>
        <div className={stack}>
          <Panel
            title="Colonies"
            meta={mira ? 'Mira · 1 colony' : alts ? '6 across 2 pilots' : '5 of 6 slots'}
            actions={
              <FilterChip
                label="Resets only"
                selected={filter === 'due'}
                onToggle={() => {
                  if (filter !== 'due' && !groups[0].items.includes(p)) jump('colonies', roster[0]);
                  setFilter(filter === 'due' ? 'All' : 'due');
                }}
              />
            }
          >
            <div className="hidden grid-cols-[1.5fr_1fr_1fr_1.2fr] gap-2 pb-2 md:grid">
              {['Colony / product', 'Extractor', 'Storage full in', 'Next step'].map((t) => (
                <Eyebrow key={t}>{t}</Eyebrow>
              ))}
            </div>
            {(order === 'Storage'
              ? [
                  {
                    name: 'Fullest first',
                    items: [...(filter === 'due' ? groups[0].items : rows)].sort(
                      (a, b) => b.fill - a.fill
                    ),
                  },
                ]
              : groups.filter((g, i) => g.items.length && (filter === 'All' || i === 0))
            ).map((group) => (
              <div key={group.name}>
                <div className="bg-panel-2 px-2 py-1">
                  <Eyebrow>
                    {group.name} · {group.items.length}
                  </Eyebrow>
                </div>
                {group.items.map((c) => (
                  <div
                    key={c.name}
                    className={
                      'grid grid-cols-2 items-center gap-2 py-2 md:grid-cols-[1.5fr_1fr_1fr_1.2fr] ' +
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
                        <span className="block text-xs font-normal text-text-dim">
                          {c === altPlanet ? 'Mira · ' : ''}
                          {c.output}
                        </span>
                      </span>
                    </Button>
                    <div className="max-md:text-right">
                      <strong
                        className={
                          c === roster[0] || c === altPlanet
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
                    <div className="space-y-1">
                      <div className={line}>
                        <span>
                          {deadline(c) ? (
                            <>
                              <span className="md:hidden">Full in </span>~{deadline(c)}h
                            </>
                          ) : (
                            'Not filling'
                          )}
                        </span>
                        <span className="text-xs text-text-dim">{c.fill}%</span>
                      </div>
                      <ProgressBar
                        label={c.name + ' launchpad'}
                        value={c.fill}
                        tone={c.fill >= 80 ? 'warning' : 'accent'}
                      />
                    </div>
                    <div className="text-xs max-md:text-right">
                      {c.action}
                      <p className="text-text-dim">{c.daily} / day</p>
                    </div>
                  </div>
                ))}
              </div>
            ))}
            <p className="mt-2 text-xs text-text-dim">
              Storage forecasts use the last in-game snapshot. Output assumes timely resets.
            </p>
          </Panel>
          {!mira && (
            <Panel title="Supply run" actions={<Cadence s={s} />}>
              <p className="mb-2 text-text-dim">
                Main pilot · proposed route · verify stock before hauling
              </p>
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
              <div id="pi-haul" className="mt-3 border-t border-line pt-3">
                <Haul s={s} />
              </div>
            </Panel>
          )}
        </div>
        <div className={stack}>
          <div id="pi-detail">
            <Panel title={p.name} meta={p === altPlanet ? 'Mira · alt' : p.time}>
              <div className="space-y-3" aria-live="polite">
                <div className="flex items-center gap-3">
                  <PlanetImage type={p.type} size={48} />
                  <div>
                    <Eyebrow>
                      {p === altPlanet ? 'Mira · ' : ''}
                      {p.type} · {p.daily} / day
                    </Eyebrow>
                    <strong>{p.output}</strong>
                  </div>
                </div>
                <p>{p.note}</p>
                <Eyebrow>In EVE · personal checklist</Eyebrow>
                {tasks.map((task, i) => {
                  const key = p.name + i;
                  return (
                    <label key={key} className="flex min-h-9 items-center gap-2">
                      <Checkbox
                        checked={done.includes(key)}
                        onChange={(e) =>
                          mark(e.target.checked ? [...done, key] : done.filter((k) => k !== key))
                        }
                      />
                      {task}
                    </label>
                  );
                })}
                <div className="grid grid-cols-2 gap-4 border-t border-line pt-3">
                  <Meter name="CPU" value={p.cpu} />
                  <Meter name="Powergrid" value={p.grid} />
                </div>
                <p className="text-xs text-text-dim">
                  {p.pins}
                  <br />
                  Launchpad · {p.storage} / 10,000 m³ · opened 1h ago
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="accent" onClick={() => jump('map', p)}>
                    Trace product
                  </Button>
                  {p !== altPlanet && <Button onClick={() => jump('plan')}>Plan changes</Button>}
                </div>
              </div>
            </Panel>
          </div>
          {!mira && (
            <Panel title="Daily estimate" meta="Main pilot · two goals">
              <div className="space-y-2">
                <div className={line}>
                  <span>Current</span>
                  <strong>{isk(s.before)}</strong>
                </div>
                <div className={line}>
                  <span>Proposed</span>
                  <strong>{isk(s.sales - s.cost)}</strong>
                </div>
                <p className="text-xs text-text-dim">
                  {s.hub} sales after fees, customs and purchased inputs. Excludes spare stock.
                </p>
              </div>
            </Panel>
          )}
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
          fill
          className="w-full md:w-[26rem]"
          uppercase={false}
          options={[
            { value: 'Goals', label: 'Make a product' },
            { value: 'Improve', label: 'Improve' },
            { value: 'Find setups', label: 'Best to build' },
          ]}
          value={mode}
          onChange={setMode}
        />
        <span className="text-xs text-text-dim">
          Main pilot · {s.hub} ·{' '}
          {Object.keys(s.overrides).length ? 'Mixed customs' : s.customs + '% customs'} · {s.tax}%
          fees
        </span>
      </div>
      <div className={layout}>
        <div className={stack}>
          {mode === 'Goals' ? (
            <>
              <div className="border-l-2 border-accent bg-panel px-3 py-2">
                <strong>
                  {[s.made === s.goal, s.cool === s.coolant].filter(Boolean).length} of 2 goals
                  covered
                </strong>
                <p className="text-text-dim">
                  {!s.roboticsEnabled || !s.coolantEnabled
                    ? 'Excluded colonies can interrupt supply. Check the assignments below.'
                    : s.missing
                      ? 'Supply IV with Toxic Metals and Chiral Structures to finish the Robotics goal.'
                      : s.made < s.goal || s.cool < s.coolant
                        ? 'Use whole batches of 3 Robotics and 5 Coolant.'
                        : 'The selected colonies cover both targets.'}
                </p>
              </div>
              <Panel
                title="Production goals"
                meta="Units per day"
                actions={
                  <Button size="sm" variant="accent" onClick={() => s.test(true)}>
                    Try a product
                  </Button>
                }
              >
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
            </>
          ) : mode === 'Improve' ? (
            <Panel title="Improvements by priority">
              <div className="space-y-3">
                <Eyebrow>Akiainavas IV · use existing factories</Eyebrow>
                <strong>Raise Consumer Electronics from 180 to 240 per day</strong>
                <p>
                  At a goal of 72 Robotics, III needs six more cycles. IV has enough spare capacity
                  to cover them.
                </p>
                <Improve s={s} />
                <ol className="list-decimal space-y-2 border-t border-line pt-3 pl-5">
                  <li>Check the Heavy Metals reset and launchpad space on IV.</li>
                  <li>
                    For the full increase, import 480 Toxic Metals and 480 Chiral Structures per
                    day.
                  </li>
                  <li>
                    Route both inputs to the existing Consumer Electronics factories. Return their
                    output to the launchpad.
                  </li>
                  <li>
                    Move 240 Consumer Electronics from IV and 240 Mechanical Parts from II to III
                    each day.
                  </li>
                </ol>
                <Button onClick={() => jump('colonies', roster[1])}>Inspect IV</Button>
              </div>
            </Panel>
          ) : (
            <Panel
              title="One-planet setups"
              meta={'Generic planet · ' + s.hub + ' after sales fees, before customs'}
            >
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
                One slot free. These examples assume a new planet. Actual yields on your colonies
                can change the ranking.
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
                  <span>
                    {s.excluded.includes(r.planet.name)
                      ? 0
                      : r.base + (r.id === 9836 ? s.extra : 0)}{' '}
                    available
                  </span>
                  <span className={r.id === 9836 && s.missing ? 'text-warning' : 'text-text-dim'}>
                    {s.excluded.includes(r.planet.name)
                      ? 'Excluded'
                      : r.id === 9836 && s.missing
                        ? s.missing + ' short'
                        : r.id === 9832
                          ? s.cool + ' to ' + s.hub
                          : (s.made / 3) * 10 + ' to III'}
                  </span>
                </div>
              ))}
            </div>
            <div className={line + ' border-t border-line pt-3'}>
              <Item id={9848} name="Robotics" />
              <span>
                III ·{' '}
                {s.excluded.includes(roster[2].name) ? 'Excluded' : s.made / 3 + ' of 24 cycles'}
              </span>
              <span>
                {s.made} to {s.hub}
              </span>
            </div>
          </Panel>
          <Extra
            title={
              'Colonies & customs · ' +
              (4 - s.excluded.length) +
              ' of 4 included · ' +
              (Object.keys(s.overrides).length ? 'Mixed rates' : s.customs + '%')
            }
          >
            <p>
              Exclude a colony to test losing its contribution. VI produces spare stock outside
              these goals.
            </p>
            {roster.slice(0, 4).map((p) => (
              <div key={p.name} className={line + ' border-b border-line py-2'}>
                <label className="flex min-h-9 items-center gap-2">
                  <Checkbox
                    checked={!s.excluded.includes(p.name)}
                    onChange={(e) =>
                      s.exclude(
                        e.target.checked
                          ? s.excluded.filter((n) => n !== p.name)
                          : [...s.excluded, p.name]
                      )
                    }
                  />
                  {p.name} · {p.output}
                </label>
                <NativeSelect
                  size="sm"
                  aria-label={p.name + ' customs'}
                  value={s.overrides[p.name] ?? ''}
                  onChange={(e) => {
                    const next = { ...s.overrides };
                    if (e.target.value === '') delete next[p.name];
                    else next[p.name] = Number(e.target.value);
                    s.override(next);
                  }}
                >
                  <option value="">System · {s.customs}%</option>
                  {[0, 2, 5, 10, 15].map((n) => (
                    <option key={n} value={n}>
                      {n}%
                    </option>
                  ))}
                </NativeSelect>
              </div>
            ))}
            <div className={line + ' py-2'}>
              <span>Default across Akiainavas</span>
              <NativeSelect
                aria-label="System customs"
                value={s.customs}
                onChange={(e) => s.setCustoms(Number(e.target.value))}
              >
                {[0, 5, 10, 15].map((n) => (
                  <option value={n} key={n}>
                    {n}%
                  </option>
                ))}
              </NativeSelect>
            </div>
            <p>Proposed customs · {isk(s.duty)} / day</p>
          </Extra>
          <Extra title="Hauling & market assumptions">
            <Haul s={s} />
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
              Robotics {isk(s.price)} · Coolant 7,200 ISK · P1 inputs 460 ISK each. Excludes fuel
              and the value of self-produced inputs.
            </p>
          </Extra>
        </div>
        <div className={stack}>
          <Panel title="Daily comparison" meta="Estimate">
            <div className="space-y-3">
              <Eyebrow>After fees, customs and purchased inputs</Eyebrow>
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
              <div className="border-t border-line pt-2 text-xs text-text-dim">
                Alternative · sell P1 independently
                <br />
                <strong>{isk(s.p1)} / day</strong> at estimated extraction rates
              </div>
            </div>
          </Panel>
          {mode !== 'Improve' && (
            <Panel
              title={
                !s.roboticsEnabled
                  ? 'Robotics paused'
                  : s.missing
                    ? 'Bottleneck · IV'
                    : 'Input supply · IV'
              }
            >
              <div className="space-y-3">
                <p>
                  {s.missing ? (
                    <>
                      <strong className="text-warning">
                        {s.missing} more Consumer Electronics
                      </strong>{' '}
                      needed per day to run III for {s.required / 10} cycles.
                    </>
                  ) : s.roboticsEnabled ? (
                    'Both input lines cover the planned cycles.'
                  ) : null}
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
              <Button
                variant="accent"
                onClick={() => {
                  jump('colonies', roster[2]);
                  requestAnimationFrame(() =>
                    document.getElementById('pi-haul')?.scrollIntoView({ block: 'center' })
                  );
                }}
              >
                Supply run
              </Button>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
function ResetAlerts({ s }: { s: Scenario }) {
  return (
    <SlideOver
      open
      title="Reset alerts"
      subtitle="Preview only · no notifications will be sent"
      onClose={() => s.showAlerts(false)}
    >
      <div className="space-y-4 text-sm">
        <p>
          Choose how early each pilot should hear about an extractor ending. Expired programs stay
          in Do now until the next sync confirms a restart.
        </p>
        {['Main pilot', 'Mira'].map((pilot) => {
          const lead = s.lead[pilot];
          const time = 14 * 60 + 15 - lead;
          return (
            <Panel key={pilot} title={pilot} meta={pilot === 'Mira' ? '1 colony' : '5 colonies'}>
              <div className={line}>
                <span>Remind me</span>
                <NativeSelect
                  aria-label={pilot + ' reminder'}
                  value={lead}
                  onChange={(e) => s.setLead({ ...s.lead, [pilot]: Number(e.target.value) })}
                >
                  {[0, 15, 30, 60, 120].map((n) => (
                    <option key={n} value={n}>
                      {n ? n + ' min before' : 'Off'}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <p className="mt-3 text-text-dim">
                {!lead
                  ? 'Reminders off'
                  : pilot === 'Mira'
                    ? 'Jita IV has already stopped. The next reminder follows a restart.'
                    : 'Next reminder · ' +
                      String(Math.floor(time / 60)).padStart(2, '0') +
                      ':' +
                      String(time % 60).padStart(2, '0') +
                      ' EVE for Akiainavas IV'}
              </p>
            </Panel>
          );
        })}
        <Button variant="primary" onClick={() => s.showAlerts(false)}>
          Done
        </Button>
      </div>
    </SlideOver>
  );
}
function Haul({ s }: { s: Scenario }) {
  const [dist, setDist] = useState<ReadonlyMap<number, number>>();
  useEffect(() => {
    void loadJumpGraph()
      .then((graph) => {
        if (graph) setDist(jumpDistancesFrom(graph, 30011407));
      })
      .catch(() => {});
  }, []);
  const jumps = dist?.get(s.hub === 'Jita' ? 30000142 : 30002187);
  const legs = [
    [s.hub + ' → IV', s.extra * 16 * 0.19],
    ['II + IV → III', (s.made / 3) * 20 * 0.75],
    ['III + V → ' + s.hub, s.made * 3 + s.cool * 0.75],
  ] as const;
  return (
    <div className="space-y-2 text-xs">
      <div className={line}>
        <Eyebrow>Load by leg · {s.days === 1 ? 'daily' : s.days + ' days'}</Eyebrow>
        <span>
          Akiainavas → {s.hub}
          {jumps !== undefined ? ' · ' + jumps + ' jumps one way' : ''}
        </span>
      </div>
      {legs.map(
        ([route, volume]) =>
          volume > 0 && (
            <div key={route} className={line}>
              <span>{route}</span>
              <strong>{formatNumber(Math.ceil(volume * s.days))} m³</strong>
            </div>
          )
      )}
      <p className="text-text-dim">
        Unload between legs. Volumes round up. Shortest gate distance ignores security.
      </p>
    </div>
  );
}
function Desk({ start }: { start: string }) {
  const { t } = useTranslation();
  const tabsId = useTabsId();
  const [tab, setTab] = useState(start);
  const [planet, setPlanet] = useState<Colony>(roster[0]);
  const [revision, resetMap] = useState(0);
  const [mapProduct, setMapProduct] = useState('Robotics');
  const s = useScenario();
  const [help, setHelp] = useState(false);
  const [settings, setSettings] = useState(false);
  const [fresh, setFresh] = useState(false);
  const jump: Jump = (next, p) => {
    if (p && next === 'colonies') {
      if (p !== altPlanet && s.mira) s.setPilot('Main pilot');
      setPlanet(p);
    }
    if (p && next === 'map') setMapProduct(p.output);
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
        meta={
          <span className="text-xs text-text-dim">
            Sample · 12:00 EVE · {fresh ? 'just refreshed' : 'updated 4m ago'}
          </span>
        }
        actions={
          <>
            <NativeSelect
              size="sm"
              aria-label="Sell at"
              value={s.hub}
              onChange={(e) => s.setHub(e.target.value)}
            >
              <option>Jita</option>
              <option>Amarr</option>
            </NativeSelect>
            <Button size="sm" onClick={() => setHelp(true)}>
              New to PI?
            </Button>
            <IconButton
              icon={<Settings />}
              label="PI settings"
              pressed={settings}
              onClick={() => setSettings(!settings)}
            />
            <IconButton icon={<Refresh />} label="Refresh sample" onClick={() => setFresh(true)} />
          </>
        }
      />
      {s.testing && (
        <PiProductTrial
          value={s.trial}
          change={s.setTrial}
          close={() => s.test(false)}
          trace={(name) => {
            s.test(false);
            setMapProduct(name);
            resetMap(revision + 1);
            jump('map');
          }}
        />
      )}
      {s.alerts && <ResetAlerts s={s} />}
      <PiExplainer open={help} onClose={() => setHelp(false)} />
      {settings && (
        <Panel title="PI settings" meta="This scenario only">
          <div className={line}>
            <span>Haul interval</span>
            <Cadence s={s} />
            <span>Sales fees</span>
            <NativeSelect
              aria-label="Sales fees"
              value={s.tax}
              onChange={(e) => s.setTax(Number(e.target.value))}
            >
              {[0, 5, 10].map((n) => (
                <option value={n} key={n}>
                  {n}%
                </option>
              ))}
            </NativeSelect>
            <Button size="sm" onClick={() => setSettings(false)}>
              Done
            </Button>
          </div>
        </Panel>
      )}
      <Tabs
        tabsId={tabsId}
        label={t('piPlan.tabsLabel')}
        tabs={['colonies', 'plan', 'map'].map((id) => ({
          id,
          label: t('piPlan.' + id + 'Tab'),
          count: id === 'colonies' ? (s.mira ? 1 : s.alts ? 3 : 2) : undefined,
          countTone: 'warning' as const,
        }))}
        value={tab}
        onChange={setTab}
      />
      <TabPanel tabsId={tabsId} tabId={tab} className="space-y-3">
        {tab === 'colonies' ? (
          <ColoniesView s={s} jump={jump} selected={planet} />
        ) : tab === 'map' ? (
          <PiRecipeBrowser
            key={revision}
            initial={mapProduct}
            remember={setMapProduct}
            robotics={s.goal}
            coolant={s.coolant}
            made={s.made}
            cool={s.cool}
            electronics={s.excluded.includes(roster[1].name) ? 0 : 180 + s.extra}
            mechanical={s.excluded.includes(roster[0].name) ? 0 : 240}
            tryProduct={(id) => {
              if (s.trial.id !== id) s.setTrial({ id, units: 24 });
              s.test(true);
            }}
            plan={() => jump('plan')}
            improve={<Improve s={s} />}
            inspect={(name) =>
              jump(
                'colonies',
                roster.find((p) => p.output === name)
              )
            }
          />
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
