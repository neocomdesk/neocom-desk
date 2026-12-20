import {
  EPHEMERAL,
  ResponseType,
  type Interaction,
  type InteractionHandler,
  type InteractionResponse,
} from './discordInteractions.js';
import { canManageGuild, connectDiscordGuild, type ConnectResult } from './discordInstallStore.js';
import type { Firestore } from 'firebase-admin/firestore';

export const COMMAND_NAME = 'neocomdesk';
export const MANAGE_GUILD_PERMISSION = '32';

export const DISCORD_COMMANDS = [
  {
    name: COMMAND_NAME,
    description: 'Neocom Desk',
    type: 1,
    dm_permission: false,
    default_member_permissions: MANAGE_GUILD_PERMISSION,
    options: [
      {
        type: 1,
        name: 'connect',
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
    ],
  },
] as const;

const reply = (content: string): InteractionResponse => ({
  type: ResponseType.Message,
  data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] } },
});

const CONNECT_REPLIES: Record<Exclude<ConnectResult['status'], 'connected'>, string> = {
  'bad-code': 'That code is not right. Copy it again from Neocom Desk.',
  expired: 'That code has expired. Start again in Neocom Desk for a new one.',
  'wrong-app': 'That code was made for a different bot. Start again in Neocom Desk.',
  'guild-taken': 'This server is already connected to a corporation.',
  'corporation-taken': 'That corporation already has a Discord server connected.',
};

function codeOf(interaction: Interaction): string | undefined {
  const sub = interaction.data?.options?.find((o) => o.name === 'connect');
  const value = sub?.options?.find((o) => o.name === 'code')?.value;
  return typeof value === 'string' ? value : undefined;
}

export function connectCommandHandler(db: Firestore, now: () => number): InteractionHandler {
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
      return reply('Connected. Finish setting up channels and roles in Neocom Desk.');
    }
    return reply(CONNECT_REPLIES[result.status]);
  };
}
