import type { Meta, StoryObj } from '@storybook/react-vite';
import { VettingPublicFrame } from '@/features/corp/vetting/VettingPublicFrame';
import { Panel } from '@/components/ui';
import { DiscordLinkPage, LinkedPanel } from './DiscordLinkPage';
import { DiscordCharacterPanel } from './DiscordPanel';
import { setDiscordAlertsBackend } from './discordAlertsClient';
import type {
  DiscordLinkResult,
  DiscordServerLinkResult,
} from '../../../functions/src/discordInstallModel';
import { setDiscordLinkBackend, type DiscordLinkBackend } from './discordLinkClient';

const PREVIEW = { discordName: 'Ripley', guildName: 'Halcyon Forge', expiresAt: 0 };
const CHARACTERS = [
  { characterId: 90000001, name: 'Arden Kessil' },
  { characterId: 90000011, name: 'Mira Voskane' },
  { characterId: 90000012, name: 'Tobin Raske' },
];
const dead = (reason: string) => Object.assign(new Error(reason), { details: { reason } });

function sample(preview: () => Promise<typeof PREVIEW>): DiscordLinkBackend {
  return {
    preview,
    link: () => new Promise(() => undefined),
    listMine: async () => [
      {
        guildId: '900000000000000001',
        guildName: 'Halcyon Forge',
        role: 'corpMember',
        linkedAt: 1,
        dmOff: { lateNotice: false, srp: false },
      },
      {
        guildId: '900000000000000002',
        guildName: 'Lonetrek Miners',
        role: 'guestMiner',
        linkedAt: 2,
        dmOff: { lateNotice: true, srp: false },
      },
    ],
    unlink: async () => undefined,
    setDmOff: async () => undefined,
  };
}

interface StoryProps {
  view:
    | 'confirm'
    | 'oneCharacter'
    | 'signedOut'
    | 'expired'
    | 'linked'
    | 'linkedOutsider'
    | 'renameFailed'
    | 'settings';
}

const CORP: DiscordServerLinkResult = {
  guildName: 'Halcyon Forge',
  role: 'corpMember',
  renamed: true,
  roleSet: true,
  apply: null,
};
const OUTSIDER: DiscordServerLinkResult = {
  guildName: 'Halcyon Forge',
  role: 'public',
  renamed: false,
  roleSet: true,
  apply: { corporationId: 98000001, invite: 'ABCDEFGHJKLM' },
};

const LINKED: Partial<Record<StoryProps['view'], DiscordLinkResult>> = {
  linked: CORP,
  linkedOutsider: OUTSIDER,
  renameFailed: { ...CORP, renamed: false },
};

function DiscordLinkStory({ view }: StoryProps) {
  setDiscordLinkBackend(
    sample(view === 'expired' ? () => Promise.reject(dead('link-expired')) : async () => PREVIEW)
  );
  setDiscordAlertsBackend({
    read: async () => ({
      recipient: { name: 'Ripley', personal: false },
      accounts: [
        { guildId: '900000000000000001', name: 'Ripley', receives: true },
        { guildId: '900000000000000002', name: 'Ripley', receives: true },
      ],
      events: ['industryJobComplete'],
      refused: false,
      stored: false,
    }),
    save: async () => undefined,
    test: async () => ({ delivered: true }),
    unlink: async () => undefined,
  });
  if (view === 'settings') {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <Panel title="Characters">
          <p className="text-sm text-text-dim">Other Character settings sit above.</p>
        </Panel>
        <DiscordCharacterPanel characterId={90000001} />
      </div>
    );
  }
  const linked = LINKED[view];
  return (
    <VettingPublicFrame>
      {linked ? (
        <>
          <h1 className="text-sm font-semibold tracking-widest uppercase">Link Discord</h1>
          <LinkedPanel discordName="Ripley" name="Arden Kessil" result={linked} />
        </>
      ) : (
        <DiscordLinkPage
          token={`story-${view}`}
          characters={
            view === 'signedOut'
              ? []
              : view === 'oneCharacter'
                ? CHARACTERS.slice(0, 1)
                : CHARACTERS
          }
          signingIn={false}
          onSignIn={() => undefined}
        />
      )}
    </VettingPublicFrame>
  );
}

const meta = {
  title: 'pages/DiscordLink',
  component: DiscordLinkStory,
  parameters: { layout: 'fullscreen' },
  args: { view: 'confirm' },
} satisfies Meta<typeof DiscordLinkStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Confirm: Story = {};
export const OneCharacter: Story = { args: { view: 'oneCharacter' } };
export const SignedOut: Story = { args: { view: 'signedOut' } };
export const Expired: Story = { args: { view: 'expired' } };
export const Linked: Story = { args: { view: 'linked' } };
export const LinkedOutsider: Story = { args: { view: 'linkedOutsider' } };
export const LinkedRenameFailed: Story = { args: { view: 'renameFailed' } };
export const SettingsList: Story = { args: { view: 'settings' } };
