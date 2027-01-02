import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '@/i18n';
import { eventLabelKey } from '@/features/notifications/events';
import en from '@/i18n/locales/en.json';
import { useActiveCharacter } from '@/stores/activeCharacter';
import type { DiscordAlertsState, MyDiscordLink } from '../../../functions/src/discordInstallModel';
import { DiscordCharacterPanel, DiscordPanel } from './DiscordPanel';
import { setDiscordAlertsBackend, type DiscordAlertsBackend } from './discordAlertsClient';
import { setDiscordLinkBackend, type DiscordLinkBackend } from './discordLinkClient';

const sync = vi.hoisted(() => ({ configured: true }));
vi.mock('@/app/syncStatus', () => ({ isSyncConfigured: () => sync.configured }));

const t = en.discord.alerts;
const panel = en.discord.panel;
const links = en.discord.links;

const SERVER: MyDiscordLink = {
  guildId: '900000000000000001',
  guildName: 'Mining Co',
  role: 'corpMember',
  linkedAt: 1,
  dmOff: { lateNotice: false, srp: true },
};

const NONE: DiscordAlertsState = {
  recipient: null,
  accounts: [],
  events: [],
  refused: false,
  stored: false,
};
const PERSONAL: DiscordAlertsState = { ...NONE, recipient: { name: 'kesh', personal: true } };
const VIA_SERVER: DiscordAlertsState = {
  ...NONE,
  recipient: { name: 'kesh', personal: false },
  accounts: [{ guildId: SERVER.guildId, name: 'kesh', receives: true }],
  events: ['industryJobComplete'],
};

function backends(state: DiscordAlertsState, servers: MyDiscordLink[] = []) {
  const alerts: DiscordAlertsBackend = {
    read: vi.fn(async () => state),
    save: vi.fn(async () => undefined),
    test: vi.fn(async () => ({ delivered: true })),
    unlink: vi.fn(async () => undefined),
  };
  const link: DiscordLinkBackend = {
    preview: vi.fn(),
    link: vi.fn(),
    listMine: vi.fn(async () => servers),
    unlink: vi.fn(async () => undefined),
    setDmOff: vi.fn(async () => undefined),
  };
  setDiscordAlertsBackend(alerts);
  setDiscordLinkBackend(link);
  return { alerts, link };
}

const show = () => render(<DiscordCharacterPanel characterId={10} />);

async function openUnlink() {
  await userEvent.click(await screen.findByRole('button', { name: t.unlink }));
  return within(screen.getByRole('dialog'));
}

beforeEach(() => {
  sync.configured = true;
  useActiveCharacter.setState({ activeCharacterId: 10 });
});
afterEach(() => {
  setDiscordAlertsBackend(null);
  setDiscordLinkBackend(null);
});

describe('DiscordPanel', () => {
  it('says how to link when nothing is linked', async () => {
    backends(NONE);
    show();
    expect(await screen.findByText('/link')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.linkedAlready }));
    expect(await screen.findByText(t.notLinkedYet)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.unlink })).not.toBeInTheDocument();
  });

  it('offers alerts through a server link without asking for /link', async () => {
    const api = backends({ ...VIA_SERVER, events: [] }, [SERVER]);
    show();
    expect(await screen.findByText('Alerts go to kesh, through Mining Co.')).toBeInTheDocument();
    expect(screen.queryByText('/link')).not.toBeInTheDocument();
    const box = screen.getByRole('checkbox', { name: i18n.t(eventLabelKey('priceZoneEntered')) });
    expect(box).not.toBeChecked();
    await userEvent.click(box);
    expect(api.alerts.save).toHaveBeenCalledWith(10, new Set(['priceZoneEntered']));
  });

  it('asks for /link when servers name different accounts', async () => {
    backends(
      {
        ...NONE,
        accounts: [
          { guildId: SERVER.guildId, name: 'kesh', receives: false },
          { guildId: '2', name: 'alt', receives: false },
        ],
      },
      [SERVER, { ...SERVER, guildId: '2', guildName: 'Other Co' }]
    );
    show();
    expect(await screen.findByText('Account: alt')).toBeInTheDocument();
    expect(screen.getByText('/link')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.test })).not.toBeInTheDocument();
  });

  it('removes only the alerts unless a server is ticked', async () => {
    const api = backends(VIA_SERVER, [SERVER]);
    api.alerts.read = vi
      .fn<DiscordAlertsBackend['read']>()
      .mockResolvedValueOnce(VIA_SERVER)
      .mockResolvedValue({ ...VIA_SERVER, events: [] });
    show();
    const dialog = await openUnlink();
    expect(dialog.getByRole('checkbox', { name: panel.removeChoices })).toBeChecked();
    await userEvent.click(dialog.getByRole('button', { name: t.unlink }));
    expect(api.alerts.unlink).toHaveBeenCalledWith(10);
    expect(api.link.unlink).not.toHaveBeenCalled();
    const name = i18n.t(eventLabelKey('priceZoneEntered'));
    await userEvent.click(await screen.findByRole('checkbox', { name }));
    expect(api.alerts.save).toHaveBeenCalledWith(10, new Set(['priceZoneEntered']));
  });

  it('removes a server only when ticked, and refuses an empty choice', async () => {
    const api = backends(PERSONAL, [SERVER]);
    show();
    const dialog = await openUnlink();
    const own = dialog.getByRole('checkbox', { name: panel.removeLink });
    await userEvent.click(own);
    await userEvent.click(dialog.getByRole('button', { name: t.unlink }));
    expect(await dialog.findByRole('alert')).toHaveTextContent(panel.nothingChosen);
    await userEvent.click(dialog.getByRole('checkbox', { name: /Mining Co/ }));
    await userEvent.click(dialog.getByRole('button', { name: t.unlink }));
    expect(api.link.unlink).toHaveBeenCalledWith(10, SERVER.guildId);
    expect(api.alerts.unlink).not.toHaveBeenCalled();
  });

  it('shows server DM kinds as on unless turned off, and puts a failed change back', async () => {
    const api = backends(VIA_SERVER, [SERVER]);
    api.link.setDmOff = vi.fn(async () => {
      throw new Error('offline');
    });
    show();
    expect(await screen.findByRole('checkbox', { name: links.dm.lateNotice })).toBeChecked();
    const srp = screen.getByRole('checkbox', { name: links.dm.srp });
    await userEvent.click(srp);
    expect(await screen.findByText(links.dmFailed)).toBeInTheDocument();
    expect(srp).not.toBeChecked();
  });

  it('shows how to fix a refused message and clears it once a test arrives', async () => {
    backends({ ...PERSONAL, refused: true });
    show();
    expect(await screen.findByText(t.refused)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.test }));
    expect(await screen.findByText(t.testSent)).toBeInTheDocument();
    expect(screen.queryByText(t.refused)).not.toBeInTheDocument();
  });

  it('shows nothing when sync is not set up', () => {
    sync.configured = false;
    const { container } = render(<DiscordPanel />);
    expect(container).toBeEmptyDOMElement();
  });
});
