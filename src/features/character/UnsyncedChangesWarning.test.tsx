import { afterEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import '@/i18n';
import { db } from '@/db';
import { useNeedsLogin } from '@/stores/authFailure';
import { writeSyncChoice } from '@/sync/syncChoiceStore';
import { setStatus, setSyncScheduled } from '@/sync/status';
import { UnsyncedChangesWarning } from './UnsyncedChangesWarning';

function go(online: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'));
  });
}

afterEach(async () => {
  await db.settings.clear();
  Reflect.deleteProperty(navigator, 'onLine');
  setStatus(7, { state: 'idle', lastSyncedAt: null, error: null });
  setSyncScheduled(7, false);
});

describe('UnsyncedChangesWarning', () => {
  it('renders nothing when online and the last sync was clean', async () => {
    setStatus(7, { state: 'idle', lastSyncedAt: 5, error: null });
    render(<UnsyncedChangesWarning characterIds={[7]} syncConfigured />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('warns once the browser goes offline, and drops the warning on reconnect', async () => {
    setStatus(7, { state: 'idle', lastSyncedAt: 5, error: null });
    render(<UnsyncedChangesWarning characterIds={[7]} syncConfigured />);
    go(false);
    expect(await screen.findByRole('alert')).toHaveTextContent(/offline/i);
    go(true);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('warns online when the Character has not synced cleanly', async () => {
    render(<UnsyncedChangesWarning characterIds={[7]} syncConfigured />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/may not have synced/i);
  });

  it('follows the sync status while the dialog is open', async () => {
    setStatus(7, { state: 'idle', lastSyncedAt: 5, error: null });
    render(<UnsyncedChangesWarning characterIds={[7]} syncConfigured />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    act(() => setSyncScheduled(7, true));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    act(() => setSyncScheduled(7, false));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    act(() => setStatus(7, { state: 'error', error: 'boom' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('renders nothing without sync, even offline', async () => {
    go(false);
    render(<UnsyncedChangesWarning characterIds={[7]} syncConfigured={false} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says the data is lost for good when sync is off, not that changes are unsynced', async () => {
    await writeSyncChoice('all', true);
    render(<UnsyncedChangesWarning characterIds={[7]} syncConfigured />);
    expect(await screen.findByText('Sync is off')).toBeInTheDocument();
    expect(screen.queryByText(/may not have synced/i)).not.toBeInTheDocument();
  });

  it('names the groups that are off', async () => {
    await writeSyncChoice('fittings', true);
    render(<UnsyncedChangesWarning characterIds={[7]} syncConfigured />);
    expect(await screen.findByText(/Sync is off for: Fittings$/)).toBeInTheDocument();
  });

  it('does not call settings lost, because removal keeps them', async () => {
    setStatus(7, { state: 'idle', lastSyncedAt: 5, error: null });
    await writeSyncChoice('settings', true);
    await writeSyncChoice('quickbar', true);
    render(<UnsyncedChangesWarning characterIds={[7]} syncConfigured />);
    expect(await screen.findByText(/Sync is off for: Market Quickbar$/)).toBeInTheDocument();
  });

  it('names the old server copy only when logout cannot delete it', async () => {
    await db.characters.put({ characterId: 7, name: 'Pilot', ownerHash: 'h', addedAt: 1 });
    await writeSyncChoice('all', true);
    render(<UnsyncedChangesWarning characterIds={[7]} syncConfigured />);
    expect(await screen.findByText(/deleted for good/)).toBeInTheDocument();
    expect(screen.queryByText(/old copy/)).not.toBeInTheDocument();
    act(() => useNeedsLogin.setState({ value: [7] }));
    expect(await screen.findByText(/old copy is deleted within 90 days/)).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    act(() => useNeedsLogin.setState({ value: [] }));
    await db.characters.clear();
  });

  it('keeps the offline line about shared items when sync is off', async () => {
    await writeSyncChoice('all', true);
    render(<UnsyncedChangesWarning characterIds={[7]} syncConfigured />);
    go(false);
    expect(await screen.findByText(/shared items and background alerts/)).toBeInTheDocument();
    expect(screen.queryByText(/Edits made since/)).not.toBeInTheDocument();
  });
});
