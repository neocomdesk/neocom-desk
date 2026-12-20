import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { configureClipboard } from '@/lib/clipboard';
import type { DiscordInstall } from '../../../../functions/src/discordInstallModel';
import { MINUTE_MS } from '@/lib/age';
import { DISCORD_POLL_MS } from './useDiscordInstall';
import { setDiscordBackendOverride, type DiscordBackend } from './discordBackend';

import { DiscordPage as Page } from './DiscordPage';

const DiscordPage = () => <Page characterId={7} corporationId={98000001} />;

const INSTALL: DiscordInstall = {
  guildId: '100000000000000001',
  applicationId: '200000000000000002',
  corporationId: 98000001,
  channels: { officer: '300000000000000003' },
  roles: {},
  features: { vettingInvite: true, popOre: false },
  startedBy: { characterId: 7, name: 'Aria Director' },
  guildName: 'Holding Corp',
  connectedByDiscordUserId: '500000000000000006',
  connectedAt: Date.UTC(2026, 11, 1),
  updatedAt: 1,
};

const GUILD = {
  channels: [
    { id: '300000000000000003', name: 'officers' },
    { id: '300000000000000004', name: 'kills' },
  ],
  roles: [{ id: '400000000000000005', name: 'Member' }],
};

type FakeBackend = { [K in keyof DiscordBackend]: Mock<DiscordBackend[K]> };

function backend(overrides: Partial<FakeBackend> = {}) {
  const fake: FakeBackend = {
    get: vi.fn<DiscordBackend['get']>().mockResolvedValue({ install: null, pending: null }),
    start: vi.fn<DiscordBackend['start']>().mockResolvedValue({
      code: 'ABCD2345',
      expiresAt: Date.now() + 15 * MINUTE_MS,
      installUrl: 'https://discord.com/oauth2/authorize?client_id=200000000000000002',
    }),
    guild: vi.fn<DiscordBackend['guild']>().mockResolvedValue(GUILD),
    save: vi.fn<DiscordBackend['save']>().mockResolvedValue(INSTALL),
    remove: vi.fn<DiscordBackend['remove']>().mockResolvedValue(undefined),
    ...overrides,
  };
  setDiscordBackendOverride(fake);
  return fake;
}

const removedError = Object.assign(new Error('gone'), {
  code: 'functions/failed-precondition',
  details: { reason: 'bot-removed' },
});

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  setDiscordBackendOverride(null);
  configureClipboard(null);
  vi.useRealTimers();
});

describe('DiscordPage', () => {
  it('starts a connection: code, copyable command and the bot link', async () => {
    const fake = backend();
    const copied: string[] = [];
    configureClipboard(async (text) => void copied.push(text));
    render(<DiscordPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Start connecting' }));
    expect(fake.start).toHaveBeenCalledWith(7, 98000001);
    expect(screen.getByText('/neocomdesk connect code:ABCD2345')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Add the bot/ })).toHaveAttribute(
      'href',
      'https://discord.com/oauth2/authorize?client_id=200000000000000002'
    );
    expect(screen.getByText(/Code expires in 1[45]m/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Copy command' }));
    expect(copied).toEqual(['/neocomdesk connect code:ABCD2345']);
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('polls a pending code until the server is connected', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fake = backend({
      get: vi.fn<DiscordBackend['get']>().mockResolvedValue({
        install: null,
        pending: { code: 'WXYZ7890', expiresAt: Date.now() + 10 * MINUTE_MS },
      }),
    });
    render(<DiscordPage />);
    expect(await screen.findByText('/neocomdesk connect code:WXYZ7890')).toBeInTheDocument();
    expect(screen.getByText('The bot link shows with a new code.')).toBeInTheDocument();
    fake.get.mockResolvedValue({ install: INSTALL, pending: null });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DISCORD_POLL_MS * 2);
    });
    expect(await screen.findByRole('heading', { name: 'Holding Corp' })).toBeInTheDocument();
  });

  it('offers a new code once the code expires', async () => {
    backend({
      get: vi.fn<DiscordBackend['get']>().mockResolvedValue({
        install: null,
        pending: { code: 'WXYZ7890', expiresAt: Date.now() - 1 },
      }),
    });
    render(<DiscordPage />);
    expect(
      await screen.findByText('This code expired before the server was connected.')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New code' })).toBeInTheDocument();
  });

  it('saves only what changed', async () => {
    const fake = backend({
      get: vi.fn<DiscordBackend['get']>().mockResolvedValue({ install: INSTALL, pending: null }),
    });
    render(<DiscordPage />);
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Ore in moon pop posts' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(fake.save).toHaveBeenCalledWith(7, 98000001, { features: { popOre: true } });
    expect(await screen.findByText('Discord settings saved')).toBeInTheDocument();
  });

  it('shows the saved channel in its picker and the server facts', async () => {
    backend({
      get: vi.fn<DiscordBackend['get']>().mockResolvedValue({ install: INSTALL, pending: null }),
    });
    render(<DiscordPage />);
    const officer = await screen.findByRole('combobox', { name: 'Officer channel' });
    expect(within(officer).getByText('#officers')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Corp member' })).toHaveTextContent('None');
    expect(screen.getByText(/by Aria Director/)).toBeInTheDocument();
  });

  it('falls back to connect when the bot has left the server', async () => {
    backend({
      get: vi
        .fn<DiscordBackend['get']>()
        .mockResolvedValueOnce({ install: INSTALL, pending: null })
        .mockResolvedValue({ install: null, pending: null }),
      guild: vi.fn<DiscordBackend['guild']>().mockRejectedValue(removedError),
    });
    render(<DiscordPage />);
    expect(await screen.findByText(/The bot is no longer in Holding Corp/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start connecting' })).toBeInTheDocument();
  });

  it('shows the bot-left notice after a connection made in this visit', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fake = backend({
      guild: vi.fn<DiscordBackend['guild']>().mockRejectedValue(removedError),
    });
    render(<DiscordPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Start connecting' }));
    fake.get
      .mockResolvedValueOnce({ install: INSTALL, pending: null })
      .mockResolvedValue({ install: null, pending: null });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DISCORD_POLL_MS * 2);
    });
    expect(await screen.findByText(/The bot is no longer in Holding Corp/)).toBeInTheDocument();
    expect(screen.queryByText(/This code expired/)).not.toBeInTheDocument();
  });

  it('keeps the code on screen when one poll fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fake = backend();
    render(<DiscordPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Start connecting' }));
    fake.get.mockRejectedValue(new Error('offline'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DISCORD_POLL_MS * 2);
    });
    expect(fake.get.mock.calls.length).toBeGreaterThan(1);
    expect(screen.getByText('/neocomdesk connect code:ABCD2345')).toBeInTheDocument();
  });

  it('keeps the saved values while the page reloads', async () => {
    const fake = backend({
      get: vi.fn<DiscordBackend['get']>().mockResolvedValue({ install: INSTALL, pending: null }),
      save: vi.fn<DiscordBackend['save']>().mockResolvedValue({
        ...INSTALL,
        features: { vettingInvite: true, popOre: true },
        updatedAt: 2,
      }),
    });
    render(<DiscordPage />);
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Ore in moon pop posts' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(fake.save).toHaveBeenCalled();
    expect(await screen.findByRole('checkbox', { name: 'Ore in moon pop posts' })).toBeChecked();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  it('disconnects after the confirm', async () => {
    const fake = backend({
      get: vi.fn<DiscordBackend['get']>().mockResolvedValue({ install: INSTALL, pending: null }),
    });
    render(<DiscordPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect' }));
    fake.get.mockResolvedValue({ install: null, pending: null });
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Disconnect' }));
    expect(fake.remove).toHaveBeenCalledWith(7, 98000001);
    expect(await screen.findByRole('button', { name: 'Start connecting' })).toBeInTheDocument();
  });
});
