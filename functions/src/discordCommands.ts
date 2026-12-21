import {
  ephemeralReply,
  type Interaction,
  type InteractionHandler,
  type InteractionHandlers,
  type InteractionResponse,
} from './discordInteractions.js';
import {
  MANAGE_GUILD,
  canManageGuild,
  connectDiscordGuild,
  disconnectDiscordGuild,
  type ConnectResult,
} from './discordInstallStore.js';
import {
  LINK_BUTTON_ID,
  linkButtonHandler,
  postLinkButtonHandler,
} from './discordLinkInteractions.js';
import {
  OPS_COMMAND,
  POPS_COMMAND,
  SRP_COMMAND,
  TAX_COMMAND,
  memberCommandHandlers,
  rsvpButtonHandler,
} from './discordMemberCommands.js';
import { RSVP_BUTTON_ID } from './discordPostMessages.js';
import type { DiscordBot } from './discordRest.js';
import type { Firestore } from 'firebase-admin/firestore';

export const COMMAND_NAME = 'neocomdesk';
export const CONNECT = 'connect';
export const POST_LINK_BUTTON = 'post-link-button';
export const DISCONNECT = 'disconnect';
export const DISCONNECT_BUTTON_ID = 'disconnect';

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
      {
        type: 1,
        name: DISCONNECT,
        description: 'Disconnect this server from its corporation',
      },
    ],
  },
  memberCommand(TAX_COMMAND, 'What you owe in moon tax'),
  memberCommand(SRP_COMMAND, 'Your open SRP claims'),
  memberCommand(POPS_COMMAND, 'Moon pops in the next 7 days'),
  memberCommand(OPS_COMMAND, 'Upcoming Fleet Ops'),
] as const;

const reply = (content: string): InteractionResponse => ephemeralReply(content);

const NEEDS_MANAGE = 'You need the Manage Server permission to disconnect this server.';

const offerDisconnect = (content: string): InteractionResponse =>
  ephemeralReply(`${content} Disconnecting unlinks every member from this server.`, {
    components: [
      {
        type: 1,
        components: [{ type: 2, style: 4, label: 'Disconnect', custom_id: DISCONNECT_BUTTON_ID }],
      },
    ],
  });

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
    const refusal = CONNECT_REPLIES[result.status];
    return result.status === 'guild-taken'
      ? offerDisconnect(`${refusal} Disconnect it, then run connect again.`)
      : reply(refusal);
  };
}

export function disconnectCommandHandler(): InteractionHandler {
  return async (interaction) =>
    canManageGuild(interaction.member?.permissions)
      ? offerDisconnect('Disconnect this server from its corporation?')
      : reply(NEEDS_MANAGE);
}

export function disconnectButtonHandler(db: Firestore): InteractionHandler {
  return async (interaction, app) => {
    if (!canManageGuild(interaction.member?.permissions)) return reply(NEEDS_MANAGE);
    const done =
      interaction.guild_id !== undefined &&
      (await disconnectDiscordGuild(db, interaction.guild_id, app.id));
    return reply(
      done
        ? 'Disconnected. Start connecting in Neocom Desk to connect a corporation.'
        : 'This server is not connected.'
    );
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

export interface DiscordInteractionDeps extends Pick<DiscordBot, 'rest' | 'log'> {
  db: Firestore;
  now: () => number;
  linkKey: () => Buffer;
}

export function discordInteractionHandlers(deps: DiscordInteractionDeps): InteractionHandlers {
  return {
    commands: {
      [COMMAND_NAME]: neocomdeskCommandHandler({
        [CONNECT]: connectCommandHandler(deps.db, deps.now),
        [POST_LINK_BUTTON]: postLinkButtonHandler(deps),
        [DISCONNECT]: disconnectCommandHandler(),
      }),
      ...memberCommandHandlers(deps),
    },
    components: {
      [LINK_BUTTON_ID]: linkButtonHandler(deps),
      [RSVP_BUTTON_ID]: rsvpButtonHandler(deps),
      [DISCONNECT_BUTTON_ID]: disconnectButtonHandler(deps.db),
    },
  };
}
