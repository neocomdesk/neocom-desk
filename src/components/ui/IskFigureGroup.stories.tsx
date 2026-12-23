import type { Meta, StoryObj } from '@storybook/react-vite';
import { IskAmount } from './IskAmount';
import { IskFigureGroup } from './IskFigureGroup';

const meta = {
  title: 'ui/IskFigureGroup',
  component: IskFigureGroup,
  tags: ['autodocs'],
  args: {
    className: 'flex gap-4',
    children: (
      <>
        <IskAmount value={1_200_000_000} />
        <IskAmount value={340_000_000} />
        <IskAmount value={56_000_000} />
      </>
    ),
  },
} satisfies Meta<typeof IskFigureGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary Three figures, one Tab stop: arrows, Home and End move between them. */
export const Row: Story = {};
