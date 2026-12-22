import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '@/i18n';
import { DEFAULT_NOTIFICATION_PREFERENCES, useNotificationPreferences } from './preferencesStore';
import { ReachRows } from './ReachRows';

const answer = vi.hoisted(() => ({ value: 'granted' as NotificationPermission }));
vi.mock('./webPush', () => ({
  enableWebPush: vi.fn(async () => {
    vi.stubGlobal('Notification', { permission: answer.value });
    return { permission: answer.value };
  }),
}));

const TIMED = 'Closed: things with a known time';
const SERVER = 'Closed: prices, communities, claims';
const toggle = (name: string) => screen.getByRole('switch', { name });
const pathsOff = () => useNotificationPreferences.getState().value.pathsOff ?? [];

beforeEach(async () => {
  await i18n.changeLanguage('en');
  vi.stubGlobal('Notification', { permission: 'default' });
  useNotificationPreferences.setState({ value: DEFAULT_NOTIFICATION_PREFERENCES, hydrated: true });
  render(<ReachRows loggedIn={0} total={1} waiting={[]} onLogIn={vi.fn()} />);
});

describe('turning rows on before permission is granted', () => {
  it('turns on the clicked row, then adds the next one beside it', async () => {
    answer.value = 'granted';
    await userEvent.click(toggle(TIMED));
    await waitFor(() => expect(toggle(TIMED)).toBeChecked());
    await waitFor(() => expect(toggle(SERVER)).not.toBeChecked());
    await userEvent.click(toggle(SERVER));
    await waitFor(() => expect(toggle(SERVER)).toBeChecked());
    expect(toggle(TIMED)).toBeChecked();
  });

  it('switches no other row off when the prompt is dismissed', async () => {
    answer.value = 'default';
    await userEvent.click(toggle(TIMED));
    expect(toggle(TIMED)).not.toBeChecked();
    expect(pathsOff()).toEqual([]);
  });
});
