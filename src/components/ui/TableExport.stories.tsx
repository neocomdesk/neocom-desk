import type { Meta, StoryObj } from '@storybook/react-vite';
import { userEvent, within } from 'storybook/test';
import { MenuItem } from './RowActions';
import { TableActionsMenu } from './TableExport';
import type { TableExport } from './useTableExport';

interface Row {
  name: string;
  quantity: number;
}

const tableExport: TableExport<Row> = {
  surface: 'skills',
  columns: [
    { header: 'Item', value: (row) => row.name },
    { header: 'Quantity', value: (row) => row.quantity },
  ],
  getRows: () => [{ name: 'Tritanium', quantity: 1200 }],
};

const open: Story['play'] = async ({ canvasElement }) => {
  await userEvent.click(within(canvasElement).getByRole('button'));
};

const meta = {
  title: 'ui/TableActionsMenu',
  component: TableActionsMenu,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
} satisfies Meta;

export default meta;
type Story = StoryObj;

/** @summary Export only: a download icon that opens the three formats. */
export const ExportOnly: Story = {
  render: () => <TableActionsMenu name="Assets" tableExport={tableExport} />,
  play: open,
};

/** @summary With the table's own actions first: a ⋮, and the formats fold into a submenu. */
export const WithActions: Story = {
  render: () => (
    <TableActionsMenu name="Assets" tableExport={tableExport}>
      <MenuItem>Copy as multibuy</MenuItem>
    </TableActionsMenu>
  ),
  play: open,
};
