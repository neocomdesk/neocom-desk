import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';

const hook = vi.hoisted(() => ({ value: {} as Record<string, unknown>, show: vi.fn() }));
vi.mock('./useDetectedLosses', () => ({ useDetectedLosses: () => hook.value }));
vi.mock('./killmailGrant', () => ({ turnOffCorpKillmails: async () => {} }));
vi.mock('@/stores/activeCharacter', () => ({
  useActiveCharacter: (select: (s: { activeCharacterId: number }) => unknown) =>
    select({ activeCharacterId: 1 }),
}));
vi.mock('../owner', () => ({ useActiveCorporationId: () => 98000001 }));
vi.mock('./useSrpClaimNames', () => ({
  useSrpClaimNames: () => ({ hull: () => 'Velator', system: () => 'Ahbazon' }),
}));
vi.mock('@/features/character/usePartyNames', () => ({
  usePartyNames: () => new Map([[7, 'Krish Annages']]),
}));
vi.mock('@/stores/killmailInfoModal', () => ({
  useKillmailInfoModalStore: (select: (s: { show: typeof hook.show }) => unknown) =>
    select({ show: hook.show }),
}));

import { DetectedLossesView } from './DetectedLossesView';

const ROW = {
  killmailId: 99,
  hash: 'a'.repeat(40),
  victimCharacterId: 7,
  hullTypeId: 1,
  solarSystemId: 2,
  killedAt: Date.UTC(2026, 11, 21, 22, 0),
  value: 6_400,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('DetectedLossesView', () => {
  it('lists a loss with pilot, hull, system and value, and opens its killmail on click', async () => {
    hook.value = { status: 'ready', data: { losses: [ROW], capped: false }, retry: vi.fn() };
    render(<DetectedLossesView />);
    expect(screen.getByText('Krish Annages')).toBeInTheDocument();
    expect(screen.getByText('Velator')).toBeInTheDocument();
    expect(screen.getByText('Ahbazon')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Krish Annages' }));
    expect(hook.show).toHaveBeenCalledWith({ killmailId: 99, hash: ROW.hash });
  });

  it('says so when no loss was detected, and offers Retry when the read failed', () => {
    hook.value = { status: 'ready', data: { losses: [], capped: false }, retry: vi.fn() };
    const { unmount } = render(<DetectedLossesView />);
    expect(screen.getByText('No losses detected')).toBeInTheDocument();
    unmount();
    hook.value = { status: 'failed', data: undefined, retry: vi.fn() };
    render(<DetectedLossesView />);
    expect(screen.getByText('Could not load detected losses')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });

  it.each([
    [{ status: 'off', canManage: false }, /reaching zKillboard.*A Director can turn on/],
    [{ status: 'on', canManage: false }, /^New losses are added every 15 minutes\.$/],
    [{ status: 'on', canManage: false, late: true }, /reaching zKillboard/],
  ])('words the empty list for %o', (killmailSource, hint) => {
    const data = { losses: [], capped: false, killmailSource };
    hook.value = { status: 'ready', data, retry: vi.fn() };
    render(
      <MemoryRouter>
        <DetectedLossesView />
      </MemoryRouter>
    );
    expect(screen.getByText(hint)).toBeInTheDocument();
  });

  it('shows how old the last corporation read is, and no login name', () => {
    const killmailSource = {
      status: 'on',
      canManage: false,
      characterId: 2,
      characterName: 'Dax',
      lastReadAt: Date.now() - 6 * 60_000,
    };
    hook.value = {
      status: 'ready',
      data: { losses: [ROW], capped: false, killmailSource },
      retry: vi.fn(),
    };
    render(
      <MemoryRouter>
        <DetectedLossesView />
      </MemoryRouter>
    );
    expect(screen.getByText('6m ago')).toBeInTheDocument();
    expect(screen.queryByText(/Dax/)).toBeNull();
  });

  it.each([
    [{ status: 'on', canManage: true }, 'Turn off corporation killmails'],
    [{ status: 'stopped', canManage: false, characterId: 1 }, 'Disable'],
  ])('moves focus to the heading when the pressed button goes away: %o', async (source, name) => {
    const retry = vi.fn();
    hook.value = {
      status: 'ready',
      data: { losses: [ROW], capped: false, killmailSource: source },
      retry,
    };
    render(
      <MemoryRouter>
        <DetectedLossesView />
      </MemoryRouter>
    );
    await userEvent.click(screen.getByRole('button', { name }));
    const dialog = screen.queryByRole('dialog');
    if (dialog) await userEvent.click(within(dialog).getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(retry).toHaveBeenCalled());
    expect(screen.getByRole('heading', { name: 'Detected losses' })).toHaveFocus();
  });

  it('shows a dash for an unknown value, an unknown pilot, and a note when the list is capped', () => {
    hook.value = {
      status: 'ready',
      data: { losses: [{ ...ROW, victimCharacterId: null, value: null }], capped: true },
      retry: vi.fn(),
    };
    render(<DetectedLossesView />);
    expect(screen.getByText('Unknown pilot')).toBeInTheDocument();
    expect(screen.getByText('-')).toBeInTheDocument();
    expect(screen.getByText('Showing the newest 1 losses.')).toBeInTheDocument();
  });
});
