import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { userEvent, within } from 'storybook/test';
import { ColumnPickerMenu } from './ColumnPickerMenu';

type ColumnId = 'price' | 'volume' | 'location';

const AVAILABLE: readonly ColumnId[] = ['price', 'volume', 'location'];
const COLUMNS = {
  price: { header: 'Price' },
  volume: { header: 'Volume' },
  location: { header: 'Location' },
};

function Demo({ withReset }: { withReset: boolean }) {
  const [visible, setVisible] = useState<readonly ColumnId[]>(['price', 'volume']);
  return (
    <ColumnPickerMenu
      available={AVAILABLE}
      visible={visible}
      columnsById={COLUMNS}
      onToggle={(id) =>
        setVisible((now) => (now.includes(id) ? now.filter((c) => c !== id) : [...now, id]))
      }
      buttonLabel="Columns"
      menuTitle="Columns"
      onReset={withReset ? () => setVisible(AVAILABLE) : undefined}
      resetLabel="Reset columns"
    />
  );
}

const open: Story['play'] = async ({ canvasElement }) => {
  await userEvent.click(within(canvasElement).getByRole('button', { name: 'Columns' }));
};

const meta = {
  title: 'ui/ColumnPickerMenu',
  component: ColumnPickerMenu,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
} satisfies Meta;

export default meta;
type Story = StoryObj;

/** @summary Closed: one icon button in the table's toolbar. */
export const Closed: Story = { render: () => <Demo withReset={false} /> };

/** @summary Open: the menu stays open while columns are ticked. */
export const Open: Story = { ...Closed, play: open };

/** @summary `onReset`: a last item that puts the default columns back. */
export const WithReset: Story = { render: () => <Demo withReset />, play: open };
