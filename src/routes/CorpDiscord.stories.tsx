import { useLayoutEffect, type ReactNode } from 'react';
import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { userEvent, within } from 'storybook/test';
import { db } from '@/db';
import { MINUTE_MS } from '@/lib/age';
import { CORP_SCOPES_FOR_CAPABILITY } from '@/features/corp/corpScopes';
import {
  setDiscordBackendOverride,
  type DiscordBackend,
  type DiscordGuild,
  type DiscordInstallView,
} from '@/features/corp/discord/discordBackend';
import type { FixtureRoute } from '@/storybook/fixtureFetch';
import { SAMPLE_CHARACTERS } from '@/storybook/sampleData';
import { SRP_FIXTURE_CORPORATION_ID, srpPublicInfoRoutes } from '@/storybook/srpMemberFixture';
import type { DiscordInstall } from '../../functions/src/discordInstallModel';
import { CorpDiscord } from './CorpDiscord';

type Start = 'none' | 'resumed' | 'expired' | 'connected' | 'loading-guild' | 'bot-left';

const INSTALL: DiscordInstall = {
  guildId: '100000000000000001',
  applicationId: '200000000000000002',
  corporationId: SRP_FIXTURE_CORPORATION_ID,
  channels: {
    officer: '300000000000000001',
    structures: '300000000000000002',
    kills: '300000000000000005',
  },
  roles: { corpMember: '400000000000000001', public: '400000000000000003' },
  features: { vettingInvite: true, popOre: false },
  startedBy: { characterId: SAMPLE_CHARACTERS[0]?.characterId ?? 1, name: 'Aria Vex' },
  guildName: 'Sample Corp',
  connectedByDiscordUserId: '500000000000000001',
  connectedAt: Date.UTC(2026, 11, 14, 12),
  updatedAt: 1,
};

const GUILD: DiscordGuild = {
  channels: [
    { id: '300000000000000001', name: 'officers' },
    { id: '300000000000000002', name: 'structure-alerts' },
    { id: '300000000000000003', name: 'moon-pops' },
    { id: '300000000000000004', name: 'fleet-ops' },
    { id: '300000000000000005', name: 'killboard' },
    { id: '300000000000000006', name: 'general' },
  ],
  roles: [
    { id: '400000000000000001', name: 'Member' },
    { id: '400000000000000002', name: 'Guest Miner' },
    { id: '400000000000000003', name: 'Public' },
    { id: '400000000000000004', name: 'Officer' },
  ],
};

const INSTALL_URL =
  'https://discord.com/oauth2/authorize?client_id=200000000000000002&scope=bot+applications.commands';

const never = () => new Promise<never>(() => undefined);

function fixture(start: Start): DiscordBackend {
  const minutes = (n: number) => Date.now() + n * MINUTE_MS;
  let view: DiscordInstallView =
    start === 'connected' || start === 'loading-guild' || start === 'bot-left'
      ? { install: INSTALL, pending: null }
      : start === 'resumed'
        ? { install: null, pending: { code: 'K7QM2XPA', expiresAt: minutes(11) } }
        : start === 'expired'
          ? { install: null, pending: { code: 'K7QM2XPA', expiresAt: minutes(-1) } }
          : { install: null, pending: null };
  return {
    get: async () => {
      const current = view;
      if (start === 'bot-left') view = { install: null, pending: null };
      return current;
    },
    start: async () => ({ code: 'K7QM2XPA', expiresAt: minutes(15), installUrl: INSTALL_URL }),
    guild: async () => {
      if (start === 'loading-guild') return never();
      if (start === 'bot-left') {
        throw Object.assign(new Error('gone'), { details: { reason: 'bot-removed' } });
      }
      return GUILD;
    },
    save: async (_c, _corp, patch) => {
      const install = view.install ?? INSTALL;
      const next = { ...install, updatedAt: install.updatedAt + 1 };
      if (patch.features) next.features = { ...install.features, ...patch.features };
      view = { install: next, pending: null };
      return next;
    },
    remove: async () => {
      view = { install: null, pending: null };
    },
  };
}

function SampleDiscord({ children, start }: { children: ReactNode; start: Start }) {
  useLayoutEffect(() => {
    setDiscordBackendOverride(fixture(start));
    return () => setDiscordBackendOverride(null);
  }, [start]);
  return children;
}

const withSampleDiscord: Decorator = (Story, context) => (
  <SampleDiscord start={context.parameters.discord ?? 'connected'}>
    <Story />
  </SampleDiscord>
);

const routes = (): FixtureRoute[] => [
  ...srpPublicInfoRoutes(),
  { path: /^\/characters\/\d+\/roles$/, respond: () => ({ body: { roles: ['Director'] } }) },
];

const seed = async () => {
  await Promise.all(
    SAMPLE_CHARACTERS.map((c) =>
      db.characters.update(c.characterId, { corporationId: SRP_FIXTURE_CORPORATION_ID })
    )
  );
};

const SCOPES = [...new Set(Object.values(CORP_SCOPES_FOR_CAPABILITY).flat())];
const shell = { path: '/corp/discord', routes, scopes: SCOPES, seed };

const meta = {
  title: 'pages/CorpDiscord',
  component: CorpDiscord,
  decorators: [withSampleDiscord],
  parameters: { layout: 'fullscreen', discord: 'connected', shell },
} satisfies Meta<typeof CorpDiscord>;

export default meta;
type Story = StoryObj<typeof meta>;

const phone = { viewport: { value: 'phone390', isRotated: false } } as const;

export const NotConnected: Story = { parameters: { discord: 'none' } };
export const NotConnectedPhone: Story = { ...NotConnected, globals: phone };

export const Pending: Story = {
  parameters: { discord: 'none' },
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole('button', { name: 'Start connecting' })
    );
  },
};
export const PendingPhone: Story = { ...Pending, globals: phone };

export const Resumed: Story = { parameters: { discord: 'resumed' } };

export const Expired: Story = { parameters: { discord: 'expired' } };

export const Connected: Story = { parameters: { discord: 'connected' } };
export const ConnectedPhone: Story = { ...Connected, globals: phone };

export const BotLeft: Story = { parameters: { discord: 'bot-left' } };

export const LoadingGuild: Story = { parameters: { discord: 'loading-guild' } };
