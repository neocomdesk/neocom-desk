import type { Meta, StoryObj } from '@storybook/react-vite';
import { userEvent, within } from 'storybook/test';
import { AlertsBell } from './AlertsBell';
import { AlertsPanelContext, type AlertsPanelState } from './alertsPanelContext';
import { UnreadAlertsContext, type AlertBadge } from './unreadAlertsContext';
import { useState } from 'react';

function Demo({ badge }: { badge: AlertBadge }) {
  const [open, setOpen] = useState(false);
  const panel: AlertsPanelState = {
    open,
    setOpen,
    renderPanel: () => <p className="p-3 text-sm">Skill queue ends in 2h</p>,
  };
  return (
    <UnreadAlertsContext.Provider value={badge}>
      <AlertsPanelContext.Provider value={panel}>
        <AlertsBell showWhenEmpty />
      </AlertsPanelContext.Provider>
    </UnreadAlertsContext.Provider>
  );
}

const meta = {
  title: 'ui/AlertsBell',
  component: AlertsBell,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
} satisfies Meta<typeof AlertsBell>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary Nothing unread: the bell is dimmed, and a phone hides it unless `showWhenEmpty`. */
export const Empty: Story = { render: () => <Demo badge={{ count: 0, danger: false }} /> };

/** @summary Unread alerts: the count in accent. */
export const Unread: Story = { render: () => <Demo badge={{ count: 3, danger: false }} /> };

/** @summary Something urgent is unread: the count turns red, and stops at 99+. */
export const Urgent: Story = { render: () => <Demo badge={{ count: 120, danger: true }} /> };

/** @summary Open: a popover on a desktop, a full-height sheet on a phone. */
export const Open: Story = {
  ...Unread,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button'));
  },
};
