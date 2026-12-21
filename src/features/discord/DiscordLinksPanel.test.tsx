import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import en from '@/i18n/locales/en.json';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { DiscordLinksPanel } from './DiscordLinksPanel';
import { setDiscordLinkBackend, type DiscordLinkBackend } from './discordLinkClient';

const sync = vi.hoisted(() => ({ configured: true }));
vi.mock('@/app/syncStatus', () => ({ isSyncConfigured: () => sync.configured }));

const t = en.discord.links;
const LINK = {
  guildId: '900000000000000001',
  guildName: 'Mining Co',
  role: 'corpMember' as const,
  linkedAt: 1,
};

function backend(): DiscordLinkBackend {
  return {
    preview: vi.fn(),
    link: vi.fn(),
    listMine: vi.fn(async () => [LINK]),
    unlink: vi.fn(async () => undefined),
  };
}

beforeEach(() => {
  sync.configured = true;
  useActiveCharacter.setState({ activeCharacterId: 90000001 });
});
afterEach(() => setDiscordLinkBackend(null));

describe('DiscordLinksPanel', () => {
  it("lists the active Character's Discord servers and unlinks one", async () => {
    const api = backend();
    setDiscordLinkBackend(api);
    render(<DiscordLinksPanel />);
    expect(await screen.findByText('Mining Co')).toBeInTheDocument();
    expect(screen.getByText(t.role.corpMember)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Unlink Mining Co' }));
    expect(api.unlink).toHaveBeenCalledWith(90000001, LINK.guildId);
    expect(await screen.findByText(t.empty)).toBeInTheDocument();
  });

  it('shows nothing when sync is not set up', () => {
    sync.configured = false;
    const { container } = render(<DiscordLinksPanel />);
    expect(container).toBeEmptyDOMElement();
  });
});
