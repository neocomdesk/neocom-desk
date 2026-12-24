import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Disclosure } from './Disclosure';
import { InfoTooltip } from './Tooltip';

const meta = {
  title: 'ui/Disclosure',
  component: Disclosure,
  tags: ['autodocs'],
  args: {
    label: 'Fees',
    expanded: false,
    onToggle: () => {},
    children: <p className="px-2.5 py-2 text-sm">Broker fee and sales tax.</p>,
    className: 'w-80 border border-line',
  },
  render: function Render(args) {
    const [expanded, setExpanded] = useState(args.expanded);
    return <Disclosure {...args} expanded={expanded} onToggle={() => setExpanded((e) => !e)} />;
  },
} satisfies Meta<typeof Disclosure>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary Folded: the whole row toggles, and the caret points right. */
export const Folded: Story = {};

/** @summary Open: the body slides in under the row. */
export const Open: Story = { args: { expanded: true } };

/** @summary `trailing`: the section's figure at the right edge, readable while it is folded. */
export const WithTrailing: Story = { args: { trailing: '1.2M' } };

/** @summary `labelAccessory`: a control beside the label that does not toggle the row. */
export const WithLabelAccessory: Story = {
  args: {
    trailing: '1.2M',
    labelAccessory: <InfoTooltip label="About fees" content="Paid when the order is placed." />,
  },
};
