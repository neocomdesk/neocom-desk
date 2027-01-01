import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@/i18n';
import { NO_CORP_CAPABILITIES } from '@/engine/corpRoles';
import { setDiscordBackendOverride } from '@/features/corp/discord/discordBackend';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { DiscordSettingsPanel } from './DiscordSettingsPanel';

const access = vi.hoisted(() => ({
  director: false,
  state: 'ready' as 'ready' | 'unknown',
  readFailed: false,
}));

vi.mock('@/features/corp/useCorpAccess', () => ({
  useCorpAccess: () => ({
    state: access.state,
    capabilities: { ...NO_CORP_CAPABILITIES, canConfigureDiscord: access.director },
    readFailed: access.readFailed,
    retry: () => {},
  }),
}));

vi.mock('@/features/corp/owner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/corp/owner')>()),
  useActiveCorporationId: () => 98000001,
}));

beforeEach(() => {
  access.state = 'ready';
  access.readFailed = false;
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
  it('renders nothing for a character without Director', () => {
    access.director = false;
    const { container } = render(<DiscordSettingsPanel />);
    expect(container).toBeEmptyDOMElement();
  });

  it('offers a Director the connection', async () => {
    access.director = true;
    render(<DiscordSettingsPanel />);
    expect(await screen.findByRole('button', { name: /start connecting/i })).toBeInTheDocument();
  });

  it('offers a retry when the corp role read failed', () => {
    access.state = 'unknown';
    access.readFailed = true;
    render(<DiscordSettingsPanel />);
    expect(screen.getByRole('button', { name: /retry|try again/i })).toBeInTheDocument();
  });
});
