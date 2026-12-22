import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { Button, Panel, TypeIcon } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { NativeSelect } from '@/components/ui/NativeSelect';
import { NewComponent } from './NewComponent';

const ROBOTICS = 9848;
const MECHANICAL_PARTS = 3689;
const CONSUMER_ELECTRONICS = 9836;
const REACTIVE_METALS = 2398;

const meta = {
  title: 'mockups/PiForecast',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-page space-y-3 p-4 text-sm">{children}</div>;
}

function Line({ typeId, name, children }: { typeId: number; name: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-1.5 text-xs last:border-b-0">
      <TypeIcon typeId={typeId} size={32} width={20} height={20} />
      <span className="min-w-0 flex-1">{name}</span>
      {children}
    </div>
  );
}

export const Forecast: Story = {
  render: () => (
    <Page>
      <Panel title="Rens II · Barren" meta={<Pill tone="warning">Needs a look</Pill>}>
        <NewComponent name="ColonyForecast">
          <p className="mb-2 text-xs text-text-dim">
            Forecast from the colony as you last opened it, 2d 4h ago. It holds only if nothing was
            moved since.
          </p>
          <Line typeId={MECHANICAL_PARTS} name="Launchpad">
            <span className="text-warning">Full in 9h 20m</span>
            <span className="text-text-dim">Sun 22 Dec 23:40 EVE</span>
          </Line>
          <Line typeId={CONSUMER_ELECTRONICS} name="2 factories: Consumer Electronics">
            <span className="text-warning">Run dry in 1d 3h</span>
            <span className="text-text-dim">out of Toxic Metals</span>
          </Line>
          <Line typeId={REACTIVE_METALS} name="4 factories: Reactive Metals">
            <span className="text-text-dim">Fed for the whole extractor program</span>
          </Line>
        </NewComponent>
      </Panel>
      <Panel title="Rens IV · Gas">
        <NewComponent name="ColonyForecast (nothing to report)">
          <p className="text-xs text-text-dim">
            Nothing fills or runs dry before the extractors stop (3d 11h). From the colony as you
            last opened it, 4h ago.
          </p>
        </NewComponent>
      </Panel>
    </Page>
  ),
};

export const PlanetRows: Story = {
  render: () => (
    <Page>
      <Panel title="Rens · 0.9 · Heimatar">
        <NewComponent name="PlanetList">
          {[
            ['Rens I', 'Lava', '4,960 km', 'Base Metals, Felsic Magma, Heavy Metals'],
            ['Rens II', 'Barren', '6,300 km', 'Aqueous Liquids, Base Metals, Noble Metals'],
            ['Rens III', 'Storm', '9,840 km', 'Aqueous Liquids, Ionic Solutions, Noble Gas'],
            ['Rens IV', 'Gas', '41,200 km', 'Noble Gas, Reactive Gas, Ionic Solutions'],
          ].map(([planet, type, diameter, raws]) => (
            <div
              key={planet}
              className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line py-1.5 text-xs last:border-b-0"
            >
              <span className="w-20 font-semibold text-text">{planet}</span>
              <Pill>{type}</Pill>
              <span className="w-20 text-right tabular-nums">{diameter}</span>
              <span className="min-w-0 flex-1 text-text-dim max-md:basis-full">{raws}</span>
            </div>
          ))}
        </NewComponent>
      </Panel>
    </Page>
  ),
};

export const LinkCustomsOffice: Story = {
  render: () => (
    <Page>
      <Panel title="Assets">
        <Line typeId={ROBOTICS} name="Structure #1090000000103 · 1,200 Robotics">
          <NewComponent name="LinkAction">
            <Button variant="ghost" size="sm">
              Link to planet
            </Button>
          </NewComponent>
        </Line>
      </Panel>
      <NewComponent name="LinkCustomsOfficeDialog">
        <Panel title="Link to a planet" className="max-w-md">
          <p className="pb-2 text-xs text-text-dim">
            Holds 1,200 Robotics. ESI does not say which planet a customs office belongs to.
          </p>
          <NativeSelect aria-label="Planet" defaultValue="2">
            <option value="2">Rens II · Barren</option>
            <option value="4">Rens IV · Gas</option>
          </NativeSelect>
          <div className="flex justify-end gap-2 pt-3">
            <Button variant="ghost" size="sm">
              Cancel
            </Button>
            <Button size="sm">Link</Button>
          </div>
        </Panel>
      </NewComponent>
      <Panel title="Rens II · Barren, after linking">
        <NewComponent name="CustomsOfficeStock">
          <p className="pb-1 text-xs font-semibold text-text">In the customs office</p>
          <Line typeId={ROBOTICS} name="Robotics">
            <span className="tabular-nums">1,200 units</span>
            <span className="text-text-dim tabular-nums">3,600 m³</span>
          </Line>
        </NewComponent>
      </Panel>
    </Page>
  ),
};
