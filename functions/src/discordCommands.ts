import { ALERT_COMMAND, ALERT_COMMANDS, channelAlertHandlers } from './discordAlertCommands.js';
import { communityOfGuild } from './discordCommunityRecords.js';
import {
  connectCommunityGuild,
  disconnectCommunityGuild,
  type CommunityConnectStatus,
} from './discordCommunityStore.js';
import {
  ephemeralReply,
  subcommandHandler,
  type Interaction,
  type InteractionHandler,
  type InteractionHandlers,
  type InteractionResponse,
} from './discordInteractions.js';
import {
  MANAGE_GUILD,
  canManageGuild,
  connectDiscordGuild,
  corporationOfGuild,
  disconnectDiscordGuild,
  type ConnectResult,
} from './discordInstallStore.js';
import {
  LINK_BUTTON_ID,
  linkButtonHandler,
  personalLinkHandler,
  postLinkButtonHandler,
} from './discordLinkInteractions.js';
import { MARKET_COMMANDS, marketHandlers, type PublicMarket } from './discordMarketCommands.js';
import {
  OPS_COMMAND,
  POPS_COMMAND,
  SRP_COMMAND,
  TAX_COMMAND,
  memberCommandHandlers,
} from './discordMemberCommands.js';
import { rsvpHandler } from './discordCommunityRsvp.js';
import { RSVP_BUTTON_ID } from './discordPostMessages.js';
import type { DiscordBot } from './discordRest.js';
import type { Firestore } from 'firebase-admin/firestore';

export const COMMAND_NAME = 'neocomdesk';
export const CONNECT = 'connect';
export const POST_LINK_BUTTON = 'post-link-button';
export const DISCONNECT = 'disconnect';
export const LINK_COMMAND = 'link';
export const DISCONNECT_BUTTON_ID = 'disconnect';

const memberCommand = (name: string, description: string) =>
  ({ name, description, type: 1, dm_permission: false }) as const;

const GUILD_INSTALL = 0;
const USER_INSTALL = 1;
const inServersOnly = <Command extends object>(command: Command) => ({
  ...command,
  integration_types: [GUILD_INSTALL],
});

const SERVER_COMMANDS = [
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
        description: 'Connect this server to your corporation or Community',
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
        description: 'Disconnect this server from its corporation or Community',
      },
    ],
  },
  memberCommand(TAX_COMMAND, 'What you owe in moon tax'),
  memberCommand(SRP_COMMAND, 'Your open SRP claims'),
  memberCommand(POPS_COMMAND, 'Moon pops in the next 7 days'),
  memberCommand(OPS_COMMAND, 'Upcoming Fleet Ops'),
  ...MARKET_COMMANDS,
  ...ALERT_COMMANDS,
] as const;

interface RegisteredCommand {
  name: string;
  description: string;
  type: number;
  dm_permission?: boolean;
  default_member_permissions?: string;
  options?: readonly { type: number; name: string; description: string; options?: unknown }[];
  integration_types: number[];
  contexts?: number[];
}

export const DISCORD_COMMANDS: readonly RegisteredCommand[] = [
  ...SERVER_COMMANDS.map(inServersOnly),
  {
    name: LINK_COMMAND,
    description: 'Get your own Neocom Desk alerts by DM',
    type: 1,
    integration_types: [GUILD_INSTALL, USER_INSTALL],
    contexts: [0, 1, 2],
  },
];

const reply = (content: string): InteractionResponse => ephemeralReply(content);

const NEEDS_MANAGE = 'You need the Manage Server permission to disconnect this server.';
const NOT_CONNECTED = 'This server is not connected.';

const disconnectButton = (label: string, target: string) => ({
  type: 2,
  style: 4,
  label,
  custom_id: `${DISCONNECT_BUTTON_ID}:${target}`,
});

async function offerDisconnect(
  db: Firestore,
  guildId: string,
  question: string,
  only?: 'corporation' | 'community'
): Promise<InteractionResponse> {
  const [corporationId, communityId] = await Promise.all([
    only === 'community' ? null : corporationOfGuild(db, guildId),
    only === 'corporation' ? null : communityOfGuild(db, guildId),
  ]);
  const buttons = [
    ...(corporationId === null
      ? []
      : [disconnectButton('Disconnect corporation', String(corporationId))]),
    ...(communityId === null
      ? []
      : [disconnectButton('Disconnect Community', `community:${communityId}`)]),
  ];
  if (buttons.length === 0) return reply(NOT_CONNECTED);
  const unlinks =
    corporationId === null
      ? ''
      : ' Disconnecting the corporation unlinks every member from this server. Roles the bot gave stay.';
  return ephemeralReply(`${question}${unlinks}`, {
    components: [{ type: 1, components: buttons }],
  });
}

const COMMUNITY_REPLIES: Record<
  Exclude<CommunityConnectStatus, 'connected' | 'bad-code'>,
  string
> = {
  expired: 'That code has expired. Start again in Neocom Desk for a new one.',
  'wrong-app': 'That code was made for a different bot. Start again in Neocom Desk.',
  'guild-taken': 'This server is already connected to a Community.',
  'community-taken': 'That Community already has a Discord server connected.',
  'not-admin': 'Only the current Community admin can connect it. Start again in Neocom Desk.',
};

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
    const input = { code, guildId, applicationId: app.id, discordUserId: userId };
    const result = await connectDiscordGuild({ db, now }, input);
    if (result.status === 'connected') {
      return reply('Connected. Finish setting up channels and roles in Neocom Desk.');
    }
    if (result.status === 'bad-code') {
      const community = await connectCommunity(db, now, input);
      if (community) return community;
    }
    const refusal = CONNECT_REPLIES[result.status];
    return result.status === 'guild-taken'
      ? offerDisconnect(
          db,
          guildId,
          `${refusal} Disconnect it, then run connect again.`,
          'corporation'
        )
      : reply(refusal);
  };
}

async function connectCommunity(
  db: Firestore,
  now: () => number,
  input: Parameters<typeof connectCommunityGuild>[1]
): Promise<InteractionResponse | null> {
  const status = await connectCommunityGuild({ db, now }, input);
  if (status === 'bad-code') return null;
  if (status === 'connected') return reply('Connected. Choose what to post in Neocom Desk.');
  const refusal = COMMUNITY_REPLIES[status];
  return status === 'guild-taken'
    ? offerDisconnect(
        db,
        input.guildId,
        `${refusal} Disconnect it, then run connect again.`,
        'community'
      )
    : reply(refusal);
}

export function disconnectCommandHandler(db: Firestore): InteractionHandler {
  return async (interaction) => {
    if (!canManageGuild(interaction.member?.permissions)) return reply(NEEDS_MANAGE);
    if (interaction.guild_id === undefined) return reply(NOT_CONNECTED);
    return offerDisconnect(db, interaction.guild_id, 'Disconnect this server from Neocom Desk?');
  };
}

export function disconnectButtonHandler(db: Firestore): InteractionHandler {
  return async (interaction) => {
    if (!canManageGuild(interaction.member?.permissions)) return reply(NEEDS_MANAGE);
    const [, target, communityId] = interaction.data?.custom_id?.split(':') ?? [];
    const guildId = interaction.guild_id;
    const done =
      guildId !== undefined &&
      (target === 'community'
        ? await disconnectCommunityGuild(db, guildId, communityId ?? '')
        : await disconnectDiscordGuild(db, guildId, Number(target)));
    return reply(
      done
        ? 'Disconnected. Start connecting in Neocom Desk to connect again.'
        : 'That connection is already gone. Run disconnect again to see the current one.'
    );
  };
}

export interface DiscordInteractionDeps extends Pick<DiscordBot, 'rest' | 'log'> {
  db: Firestore;
  now: () => number;
  linkKey: () => Buffer;
  market: PublicMarket;
}

export function discordInteractionHandlers(deps: DiscordInteractionDeps): InteractionHandlers {
  const market = marketHandlers(deps.market);
  const alerts = channelAlertHandlers(deps);
  return {
    autocomplete: { ...market.autocomplete, [ALERT_COMMAND]: alerts.autocomplete },
    commands: {
      [COMMAND_NAME]: subcommandHandler({
        [CONNECT]: connectCommandHandler(deps.db, deps.now),
        [POST_LINK_BUTTON]: postLinkButtonHandler(deps),
        [DISCONNECT]: disconnectCommandHandler(deps.db),
      }),
      ...memberCommandHandlers(deps),
      ...market.commands,
      [ALERT_COMMAND]: alerts.command,
      [LINK_COMMAND]: personalLinkHandler(deps),
    },
    components: {
      [LINK_BUTTON_ID]: linkButtonHandler(deps),
      [RSVP_BUTTON_ID]: rsvpHandler(deps),
      [DISCONNECT_BUTTON_ID]: disconnectButtonHandler(deps.db),
    },
  };
}
