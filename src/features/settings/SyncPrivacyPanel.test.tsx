import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { useNeedsLogin } from '@/stores/authFailure';
import { readSyncChoice, writeSyncChoice } from '@/sync/syncChoiceStore';
import { SyncPrivacyPanel } from './SyncPrivacyPanel';

const sync = vi.hoisted(() => ({ syncAllCharacters: vi.fn(async () => {}) }));
vi.mock('@/sync', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/sync')>()),
  ...sync,
}));

beforeEach(async () => {
  vi.clearAllMocks();
  await Promise.all([db.settings.clear(), db.characters.clear()]);
  await db.characters.put({ characterId: 1, name: 'Alpha', ownerHash: 'h1', addedAt: 1 });
  useNeedsLogin.setState({ value: [], hydrated: true });
});

async function open() {
  render(
    <MemoryRouter>
      <SyncPrivacyPanel />
    </MemoryRouter>
  );
  await screen.findByRole('checkbox', { name: 'Sync my data between devices' });
  return userEvent.setup();
}
const box = (name: string) => screen.getByRole('checkbox', { name });

describe('SyncPrivacyPanel', () => {
  it('asks before it turns a group off, and does nothing on cancel', async () => {
    const user = await open();
    await user.click(box('Fittings'));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('This deletes the server copy now.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(await readSyncChoice()).toEqual({});
    expect(sync.syncAllCharacters).not.toHaveBeenCalled();
  });

  it('turns a group off and starts the deletion, and turns it on again without asking', async () => {
    const user = await open();
    await user.click(box('Fittings'));
    await user.click(await screen.findByRole('button', { name: 'Turn off and delete' }));
    await waitFor(() => expect(box('Fittings')).not.toBeChecked());
    expect((await readSyncChoice()).fittings?.off).toBe(true);
    expect(sync.syncAllCharacters).toHaveBeenCalledTimes(1);
    await user.click(box('Fittings'));
    await waitFor(() => expect(box('Fittings')).toBeChecked());
    expect(sync.syncAllCharacters).toHaveBeenCalledTimes(2);
  });

  it('greys the groups but keeps their values while all sync is off', async () => {
    await writeSyncChoice('fittings', true);
    await writeSyncChoice('all', true);
    await open();
    expect(box('Skill Plans')).toBeDisabled();
    expect(box('Skill Plans')).toBeChecked();
    expect(box('Fittings')).not.toBeChecked();
  });

  it('offers a login to a Character whose deletion waits for one', async () => {
    await db.settings.put({ key: 'auth.needsLogin', value: [1] });
    useNeedsLogin.setState({ value: [], hydrated: false });
    await writeSyncChoice('fittings', true);
    await open();
    expect(await screen.findByRole('button', { name: 'Log in to delete: Alpha' })).toBeVisible();
  });

  it('opens the exceptions from the page and from the warning', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Exceptions' }));
    expect(await screen.findByText('Corp Tax Book')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(box('Fittings'));
    await user.click(await screen.findByRole('button', { name: 'See exceptions' }));
    expect(await screen.findByText('Corp Tax Book')).toBeInTheDocument();
  });

  it('closes open exceptions when a switch asks', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Exceptions' }));
    await screen.findByText('Corp Tax Book');
    await user.click(box('Fittings'));
    await screen.findByRole('button', { name: 'Turn off and delete' });
    expect(screen.queryByText('Corp Tax Book')).not.toBeInTheDocument();
  });
});
