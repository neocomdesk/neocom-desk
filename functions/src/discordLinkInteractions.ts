import type { Firestore } from 'firebase-admin/firestore';
import { readDiscordLink } from './discordLinkStore.js';
import { appUrlOf, type DiscordApp } from './discordApps.js';
import { canManageGuild, installOfGuild } from './discordInstallStore.js';
import { deferReply, ephemeralReply, type InteractionHandler } from './discordInteractions.js';
import { cutToCharacters, discordNick } from './discordLinkRoles.js';
import {
  DISCORD_LINK_TTL_MS,
  signDiscordLinkToken,
  type DiscordLinkPayload,
} from './discordLinkToken.js';
import { sendMessage, type DiscordBot } from './discordRest.js';

export const LINK_BUTTON_ID = 'discordLink';
const GUILD_NAME_MAX = 100;
export const NOT_CONNECTED = 'This server is not connected to Neocom Desk yet.';
export const BUTTON_LABEL = 'Link your character';

const linkUrl = (app: DiscordApp, token: string): string =>
  `${appUrlOf(app)}/discord/link/${token}`;

export function linkButtonHandler(deps: {
  db: Firestore;
  now: () => number;
  linkKey: () => Buffer;
}): InteractionHandler {
  return async (interaction, app) => {
    const guildId = interaction.guild_id;
    const user = interaction.member?.user;
    if (!guildId || !user?.id) return ephemeralReply('Use this button in the server.');
    const install = await installOfGuild(deps.db, guildId, app.id);
    if (!install) return ephemeralReply(NOT_CONNECTED);
    const payload: DiscordLinkPayload = {
      applicationId: app.id,
      guildId,
      discordUserId: user.id,
      discordName: discordNick(user.global_name || user.username || 'you'),
      guildName: cutToCharacters(install.guildName ?? '', GUILD_NAME_MAX),
      expiresAt: deps.now() + DISCORD_LINK_TTL_MS,
    };
    const url = linkUrl(app, signDiscordLinkToken(deps.linkKey(), payload));
    const linked = await readDiscordLink(deps.db, guildId, user.id);
    return ephemeralReply(
      linked
        ? `You are linked. To change your Character, open this link and log in with EVE. It works for 15 minutes. To unlink, open ${appUrlOf(app)}/settings/discord`
        : 'Open this link and log in with EVE to pick your Character. It works for 15 minutes.',
      { components: [{ type: 1, components: [{ type: 2, style: 5, label: BUTTON_LABEL, url }] }] }
    );
  };
}

const ALERTS_LINK_PROMPT = 'Open this link and log in with EVE to get your own alerts here.';

export function personalLinkHandler(
  deps: { now: () => number; linkKey: () => Buffer },
  prompt = ALERTS_LINK_PROMPT
): InteractionHandler {
  return async (interaction, app) => {
    const user = interaction.member?.user ?? interaction.user;
    if (!user?.id) return ephemeralReply('Use this command in Discord.');
    const url = linkUrl(
      app,
      signDiscordLinkToken(deps.linkKey(), {
        applicationId: app.id,
        guildId: '',
        discordUserId: user.id,
        discordName: discordNick(user.username || user.global_name || 'you'),
        guildName: '',
        expiresAt: deps.now() + DISCORD_LINK_TTL_MS,
      })
    );
    return ephemeralReply(`${prompt} It works once, for 15 minutes. Do not share it.`, {
      components: [{ type: 1, components: [{ type: 2, style: 5, label: BUTTON_LABEL, url }] }],
    });
  };
}

export function postLinkButtonHandler(
  deps: Pick<DiscordBot, 'rest' | 'log'> & { db: Firestore }
): InteractionHandler {
  return async (interaction, app) => {
    const guildId = interaction.guild_id;
    const channelId = interaction.channel_id;
    if (!guildId || !channelId) return ephemeralReply('Run this in a server channel.');
    if (!canManageGuild(interaction.member?.permissions)) {
      return ephemeralReply('You need the Manage Server permission to post the Link button.');
    }
    if (!(await installOfGuild(deps.db, guildId, app.id))) return ephemeralReply(NOT_CONNECTED);
    return deferReply(async () => {
      const sent = await sendMessage(
        deps,
        app,
        channelId,
        'Link, manage or unlink your EVE Character.',
        {
          components: [
            {
              type: 1,
              components: [{ type: 2, style: 1, label: BUTTON_LABEL, custom_id: LINK_BUTTON_ID }],
            },
          ],
        }
      );
      if (sent === 'channel-gone') {
        return ephemeralReply(
          'I cannot post in this channel. Let me send messages here and try again.'
        );
      }
      if (sent === 'failed') throw new Error('Discord did not take the Link button post');
      return ephemeralReply('Posted. Pin it so new members find it.');
    });
  };
}
