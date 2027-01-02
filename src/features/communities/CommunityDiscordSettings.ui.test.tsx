import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import '@/i18n';
import {
  setCommunityDiscordBackendOverride,
  type CommunityDiscordBackend,
} from './communityDiscordBackend';
import { CommunityDiscordSettings } from './CommunityDiscordSettings';

const install = {
  guildId: '900000000000000001',
  applicationId: '1584309525375094886',
  guildName: 'Haulers',
  channels: {},
  options: { pledges: false, names: false, locations: false },
  connectedByName: 'Ada Admin',
  connectedAt: 0,
  updatedAt: 1,
  paused: false,
};

const unused = () => Promise.reject(new Error('unused'));

afterEach(() => setCommunityDiscordBackendOverride(null));

it('warns who can read the channels and saves only what changed', async () => {
  const save = vi.fn<CommunityDiscordBackend['save']>(async () => ({ ...install, updatedAt: 2 }));
  setCommunityDiscordBackendOverride({
    get: async () => ({ install, pending: null }),
    guild: async () => ({ channels: [], roles: [] }),
    save,
    start: unused,
    remove: unused,
  });
  const user = userEvent.setup();
  render(<CommunityDiscordSettings characterId={1} communityId="c1" onDirty={() => undefined} />);
  expect(await screen.findByText(/Member or not/)).toBeInTheDocument();
  await user.click(await screen.findByRole('checkbox', { name: 'Pilot names' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(save).toHaveBeenCalledWith(1, 'c1', { options: { names: true } });
});
