import { Descending } from '@/components/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  CaretToggle,
  CollapsiblePanel,
  Eyebrow,
  NativeSelect,
  PageHeader,
  Panel,
  ProgressBar,
  Tabs,
  TabPanel,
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

function More({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <CollapsiblePanel title={title} expanded={open} onToggle={() => setOpen(!open)}>
      {children}
    </CollapsiblePanel>
  );
}

const planets = [
  {
    name: 'Akiainavas II',
    type: 'barren',
    time: 'Expired 48m ago',
    action: 'Restart extraction',
    detail:
      'Base Metals stopped flowing. Restart the extractor in EVE before the factory runs through its buffer.',
  },
  {
    name: 'Akiainavas IV',
    type: 'lava',
    time: 'Ends in 2h 15m',
    action: 'Reset soon',
    detail:
      'The Heavy Metals program ends next. Reset both extractors together in EVE to keep them on the same schedule.',
  },
  {
    name: 'Akiainavas V',
    type: 'storm',
    time: '1d 6h left',
    action: 'Running',
    detail: 'The Aqueous Liquids extractor is still running.',
  },
  {
    name: 'Akiainavas VI',
    type: 'gas',
    time: '2d 4h left',
    action: 'Running',
    detail: 'The Noble Gas extractor is still running.',
  },
  {
    name: 'Akiainavas III',
    type: 'barren',
    time: 'No extractor',
    action: 'Factory only',
    detail:
      'Produces Robotics from Mechanical Parts and Consumer Electronics. Check the inputs on your next supply run.',
  },
] as const;
function ColonyList({ rest = false }: { rest?: boolean }) {
  const [active, setActive] = useState('');
  return (
    <div className="divide-y divide-line">
      {(rest ? planets.slice(2) : planets.slice(0, 2)).map((p) => (
        <div key={p.name}>
          <div className="flex flex-wrap items-center gap-2 py-3 md:gap-3">
            <PlanetImage type={p.type} size={40} />
            <div className="min-w-0 flex-1">
              <strong>{p.name}</strong>
              <p className="text-xs text-text-dim capitalize">{p.type}</p>
            </div>
            <div className="text-right">
              <div
                className={
                  rest ? 'text-text-dim' : p === planets[0] ? 'text-danger' : 'text-warning'
                }
              >
                {p.time}
              </div>
              <div className="text-xs text-text-dim">{p.action}</div>
            </div>
            <CaretToggle
              expanded={active === p.name}
              label={'Details for ' + p.name}
              onClick={() => setActive(active === p.name ? '' : p.name)}
            />
          </div>
          {active === p.name && <p className="mb-3 bg-panel-2 p-3">{p.detail}</p>}
        </div>
      ))}
    </div>
  );
}

function Worklist({ goal }: { goal: number }) {
  return (
    <>
      <Panel title="Needs attention" meta="2 of 5 colonies">
        <ColonyList />
      </Panel>
      <More title="Other colonies (3)">
        <ColonyList rest />
      </More>
      {goal > 54 && (
        <More title="Supply run · 1 delivery">
          <p>
            Take 60 Consumer Electronics to Akiainavas III to cover the daily shortfall. Check the
            launchpad in EVE before hauling.
          </p>
        </More>
      )}
    </>
  );
}
const parts = [
  {
    name: 'Mechanical Parts',
    id: 3689,
    available: 240,
    inputs: 'Reactive Metals + Precious Metals',
  },
  {
    name: 'Consumer Electronics',
    id: 9836,
    available: 180,
    inputs: 'Toxic Metals + Chiral Structures',
  },
];
function Product({ id, name }: { id: number; name: string }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <TypeIcon typeId={id} size={32} width={32} height={32} />
      {name}
    </span>
  );
}
function Goal({ goal, change }: { goal: number; change: (v: number) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Product id={9848} name="Robotics" />
      <NativeSelect
        aria-label="Daily Robotics goal"
        value={goal}
        onChange={(e) => change(Number(e.target.value))}
      >
        {[36, 54, 72].map((n) => (
          <option key={n} value={n}>
            {n} units / day
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
function Flow({ goal }: { goal: number }) {
  const need = (goal / 3) * 10;
  return (
    <NewComponent name="Product flow">
      <div className="mt-3 flex flex-col items-stretch md:flex-row md:items-center">
        <div className="flex-1 space-y-3">
          {parts.map((p) => {
            const short = need - p.available;
            return (
              <div key={p.id} className="space-y-2 rounded-xs border border-line bg-panel-2 p-3">
                <Product {...p} />
                <ProgressBar
                  label={p.name}
                  surface="panel-2"
                  value={Math.min(need, p.available)}
                  max={need}
                  tone={short > 0 ? 'warning' : 'success'}
                />
                <div className="flex flex-wrap justify-between gap-1 text-xs">
                  <span>
                    {p.available} available · {need} needed
                  </span>
                  <strong className={short > 0 ? 'text-warning' : 'text-success'}>
                    {short > 0 ? short + ' short' : 'Covered'}
                  </strong>
                </div>
              </div>
            );
          })}
        </div>
        <div aria-hidden className="hidden w-10 flex-col md:flex">
          <div className="h-28 border-y border-r border-line-bright" />
        </div>
        <div aria-hidden className="hidden w-10 border-t border-line-bright md:block" />
        <span aria-hidden className="self-center py-1 text-accent md:hidden">
          <Descending size={16} />
        </span>
        <div className="rounded-xs border border-accent/50 bg-accent/5 p-4 md:w-2/5">
          <Product id={9848} name="Robotics" />
          <p className="mt-2 text-xl font-semibold">
            {Math.min(54, goal)} of {goal} / day
          </p>
          <p className="text-text-dim">
            {goal > 54 ? 'Limited by Consumer Electronics' : 'Both inputs covered'}
          </p>
        </div>
      </div>
    </NewComponent>
  );
}
function Desk({ start }: { start: string }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState(start);
  const [goal, change] = useState(72);
  const [mode, choose] = useState('goal');
  const tabsId = useTabsId();
  const output = Math.min(goal, 54);
  return (
    <div className="mx-auto max-w-4xl space-y-4 px-2 py-4 text-sm md:px-4">
      <PageHeader title={t('pi.title')} />
      <Tabs
        tabsId={tabsId}
        label={t('piPlan.tabsLabel')}
        tabs={['plan', 'map', 'colonies'].map((id) => ({ id, label: t('piPlan.' + id + 'Tab') }))}
        value={tab}
        onChange={setTab}
      />
      <TabPanel tabsId={tabsId} tabId={tab} className="space-y-3">
        {tab === 'colonies' ? (
          <Worklist goal={goal} />
        ) : tab === 'map' ? (
          <>
            <Panel title="Production chain" meta="Per day">
              <div className="mb-3">
                <Goal goal={goal} change={change} />
              </div>
              <Flow goal={goal} />
              <div className="mt-3 flex justify-end">
                <Button
                  variant="primary"
                  onClick={() => {
                    choose('goal');
                    setTab('plan');
                  }}
                >
                  Review plan
                </Button>
              </div>
            </Panel>
            <More title="Earlier stages · P1 inputs">
              {parts.map((p) => (
                <div className="mb-2" key={p.id}>
                  <strong>{p.name}</strong>
                  <p className="text-text-dim">{p.inputs}</p>
                </div>
              ))}
            </More>
            <More title="Explore by planet type">
              <p className="mb-2 text-text-dim">One-planet options for your colony types</p>
              {[
                ['Barren', 'Mechanical Parts'],
                ['Lava', 'Consumer Electronics'],
                ['Storm', 'Coolant'],
                ['Gas', 'Coolant'],
              ].map(([type, product]) => (
                <p className="flex justify-between py-1" key={type}>
                  <strong>{type}</strong>
                  {product}
                </p>
              ))}
            </More>
          </>
        ) : (
          <>
            <NativeSelect
              aria-label="What do you want to do?"
              value={mode}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="goal">Make a specific product</option>
              <option value="improve">Make more from my planets</option>
              <option value="find">Find the best thing to build</option>
            </NativeSelect>
            {mode === 'goal' ? (
              <>
                <Panel title="Daily goal">
                  <Goal goal={goal} change={change} />
                  <div className="mt-4 space-y-3 border-t border-line pt-4" aria-live="polite">
                    <Eyebrow>Estimated output</Eyebrow>
                    <p className="text-2xl font-semibold tabular-nums">
                      {output}{' '}
                      <span className="text-base text-text-dim">of {goal} units / day</span>
                    </p>
                    <ProgressBar
                      label="Goal coverage"
                      value={output}
                      max={goal}
                      tone={goal > 54 ? 'warning' : 'success'}
                    />
                    {goal > 54 ? (
                      <p>
                        Supply{' '}
                        <strong className="text-warning">60 more Consumer Electronics</strong> each
                        day to make the last 18 Robotics.
                      </p>
                    ) : (
                      <p className="text-success">
                        Your colonies can cover both inputs for this goal.
                      </p>
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button variant="primary" onClick={() => setTab('map')}>
                      View chain
                    </Button>
                    {goal > 54 && <Button onClick={() => change(54)}>Set goal to 54</Button>}
                  </div>
                </Panel>
                <More title="Colony assignments">
                  <p>
                    Akiainavas III assembles Robotics. Supply {(goal / 3) * 10} units each of
                    Mechanical Parts and Consumer Electronics per day.
                  </p>
                </More>
                <More title="Assumptions & costs">
                  One factory makes 3 Robotics per hour. This estimate assumes steady supply and
                  excludes purchases, customs and hauling costs.
                </More>
              </>
            ) : mode === 'improve' ? (
              <Panel title="Quick win">
                <p className="mb-3">
                  Restart Base Metals extraction on Akiainavas II to keep Reactive Metals flowing.
                </p>
                <Button onClick={() => setTab('colonies')}>Review colonies</Button>
              </Panel>
            ) : (
              <Panel title="One-planet setups" meta="Estimated at Jita">
                {[
                  'Coolant · Storm',
                  'Mechanical Parts · Barren',
                  'Consumer Electronics · Lava',
                ].map((label, i) => (
                  <p key={label} className="flex flex-wrap justify-between gap-2 py-2">
                    <strong>{label}</strong>
                    {[840, 765, 690][i]}k ISK / day
                  </p>
                ))}
              </Panel>
            )}
          </>
        )}
      </TabPanel>
    </div>
  );
}
export const Plan: Story = {
  render: () => <Desk start="plan" />,
  parameters: {
    docs: { description: { story: 'Check a daily goal and adjust it to available inputs.' } },
  },
};
export const PlanPhone: Story = {
  ...Plan,
  globals: phone,
  parameters: { docs: { description: { story: 'Plan on a phone.' } } },
};
export const Map: Story = {
  render: () => <Desk start="map" />,
  parameters: {
    docs: {
      description: {
        story:
          'Trace a product to the limiting input. New components in this mockup include Product flow.',
      },
    },
  },
};
export const MapPhone: Story = {
  ...Map,
  globals: phone,
  parameters: { docs: { description: { story: 'Map on a phone.' } } },
};
export const Colonies: Story = {
  render: () => <Desk start="colonies" />,
  parameters: {
    docs: {
      description: { story: 'Find the next extractor reset and expand a colony for instructions.' },
    },
  },
};
export const ColoniesPhone: Story = {
  ...Colonies,
  globals: phone,
  parameters: { docs: { description: { story: 'Colonies on a phone.' } } },
};
