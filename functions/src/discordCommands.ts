import {
  ephemeralReply,
  type Interaction,
  type InteractionHandler,
  type InteractionResponse,
} from './discordInteractions.js';
import {
  MANAGE_GUILD,
  canManageGuild,
  connectDiscordGuild,
  recordGuildName,
  type ConnectResult,
} from './discordInstallStore.js';
import type { DiscordApp } from './discordApps.js';
import type { Firestore } from 'firebase-admin/firestore';

export const COMMAND_NAME = 'neocomdesk';
export const CONNECT = 'connect';
export const POST_LINK_BUTTON = 'post-link-button';

export const TAX_COMMAND = 'tax';
export const SRP_COMMAND = 'srp';
export const POPS_COMMAND = 'pops';
export const OPS_COMMAND = 'ops';

const memberCommand = (name: string, description: string) =>
  ({ name, description, type: 1, dm_permission: false }) as const;

export const DISCORD_COMMANDS = [
  {
    name: COMMAND_NAME,
    description: 'Neocom Desk',
    type: 1,
    dm_permission: false,
    default_member_permissions: String(MANAGE_GUILD),
    options: [
      {
        type: 1,
        name: CONNECT,
        description: 'Connect this server to your corporation',
        options: [
          {
            type: 3,
            name: 'code',
            description: 'The code shown in Neocom Desk',
            required: true,
            max_length: 16,
          },
        ],
      },
      {
        type: 1,
        name: POST_LINK_BUTTON,
        description: 'Post the Link your character button in this channel',
      },
    ],
  },
  memberCommand(TAX_COMMAND, 'What you owe in moon tax'),
  memberCommand(SRP_COMMAND, 'Your open SRP claims'),
  memberCommand(POPS_COMMAND, 'Moon pops in the next 7 days'),
  memberCommand(OPS_COMMAND, 'Upcoming Fleet Ops'),
] as const;

const reply = (content: string): InteractionResponse => ephemeralReply(content);

const CONNECT_REPLIES: Record<Exclude<ConnectResult['status'], 'connected'>, string> = {
  'bad-code': 'That code is not right. Copy it again from Neocom Desk.',
  expired: 'That code has expired. Start again in Neocom Desk for a new one.',
  'wrong-app': 'That code was made for a different bot. Start again in Neocom Desk.',
  'guild-taken': 'This server is already connected to a corporation.',
  'corporation-taken': 'That corporation already has a Discord server connected.',
};

function codeOf(interaction: Interaction): string | undefined {
  const sub = interaction.data?.options?.find((o) => o.name === CONNECT);
  const value = sub?.options?.find((o) => o.name === 'code')?.value;
  return typeof value === 'string' ? value : undefined;
}

type Rest = (app: DiscordApp, method: string, path: string) => Promise<unknown>;

export function connectCommandHandler(
  db: Firestore,
  now: () => number,
  rest: Rest,
  log: (message: string, detail?: Record<string, unknown>) => void
): InteractionHandler {
  return async (interaction, app) => {
    const code = codeOf(interaction);
    const guildId = interaction.guild_id;
    const userId = interaction.member?.user?.id;
    if (!code || !guildId || !userId) return reply('Run this in a server, with the code.');
    if (!canManageGuild(interaction.member?.permissions)) {
      return reply('You need the Manage Server permission to connect this server.');
    }
    const result = await connectDiscordGuild(
      { db, now },
      { code, guildId, applicationId: app.id, discordUserId: userId }
    );
    if (result.status === 'connected') {
      await rest(app, 'GET', `/guilds/${guildId}`)
        .then((guild) => {
          const name = (guild as { name?: unknown } | null)?.name;
          return typeof name === 'string'
            ? recordGuildName({ db }, result.corporationId, name)
            : undefined;
        })
        .catch(() => log('Discord server name could not be read', { guildId }));
      return reply('Connected. Finish setting up channels and roles in Neocom Desk.');
    }
    return reply(CONNECT_REPLIES[result.status]);
  };
}

export function neocomdeskCommandHandler(
  subcommands: Record<string, InteractionHandler>
): InteractionHandler {
  return async (interaction, app) => {
    const name = interaction.data?.options?.[0]?.name ?? '';
    const handler = Object.hasOwn(subcommands, name) ? subcommands[name] : undefined;
    return handler ? handler(interaction, app) : reply('That is not available yet.');
  };
}
