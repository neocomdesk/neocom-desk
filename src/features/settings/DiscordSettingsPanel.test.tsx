import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@/i18n';
import { NO_CORP_CAPABILITIES } from '@/engine/corpRoles';
import { setDiscordBackendOverride } from '@/features/corp/discord/discordBackend';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { DiscordSettingsPanel } from './DiscordSettingsPanel';

const access = vi.hoisted(() => ({ director: false }));

vi.mock('@/features/corp/useCorpAccess', () => ({
  useCorpAccess: () => ({
    state: 'ready',
    capabilities: { ...NO_CORP_CAPABILITIES, canConfigureDiscord: access.director },
    readFailed: false,
    retry: () => {},
  }),
}));

vi.mock('@/features/corp/owner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/corp/owner')>()),
  useActiveCorporationId: () => 98000001,
}));

beforeEach(() => {
  useActiveCharacter.setState({ activeCharacterId: 7, hydrated: true });
  setDiscordBackendOverride({
    get: vi.fn().mockResolvedValue({ install: null, pending: null }),
    start: vi.fn(),
    guild: vi.fn(),
    save: vi.fn(),
    remove: vi.fn(),
  });
});

afterEach(() => {
  setDiscordBackendOverride(null);
});

describe('DiscordSettingsPanel', () => {
  it('tells a character without Director that only Directors connect Discord', () => {
    access.director = false;
    render(<DiscordSettingsPanel />);
    expect(screen.getByText('Only Directors connect Discord')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /start connecting/i })).toBeNull();
  });

  it('offers a Director the connection', async () => {
    access.director = true;
    render(<DiscordSettingsPanel />);
    expect(await screen.findByRole('button', { name: /start connecting/i })).toBeInTheDocument();
    expect(screen.queryByText('Only Directors connect Discord')).toBeNull();
  });
});
