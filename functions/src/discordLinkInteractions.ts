import type { Firestore } from 'firebase-admin/firestore';
import type { DiscordApp } from './discordApps.js';
import { canManageGuild, installForGuild, type DiscordInstallDeps } from './discordInstallStore.js';
import { deferReply, ephemeralReply, type InteractionHandler } from './discordInteractions.js';
import { cutToCharacters, discordNick } from './discordLinkRoles.js';
import {
  DISCORD_LINK_TTL_MS,
  signDiscordLinkToken,
  type DiscordLinkPayload,
} from './discordLinkToken.js';
import { DiscordApiError } from './discordRest.js';

export const LINK_BUTTON_ID = 'discordLink';
export const DEFAULT_APP_URL = 'https://neocomdesk.com';
const GUILD_NAME_MAX = 100;
export const NOT_CONNECTED = 'This server is not connected to Neocom Desk yet.';
export const BUTTON_LABEL = 'Link your character';

export const appUrlOf = (app: DiscordApp): string => app.appUrl ?? DEFAULT_APP_URL;

const linkUrl = (app: DiscordApp, token: string): string =>
  `${appUrlOf(app)}/discord/link/${token}`;

export async function connected(db: Firestore, guildId: string, app: DiscordApp) {
  const install = await installForGuild(db, guildId);
  return install && install.applicationId === app.id ? install : null;
}

export function linkButtonHandler(deps: {
  db: Firestore;
  now: () => number;
  linkKey: () => Buffer;
}): InteractionHandler {
  return async (interaction, app) => {
    const guildId = interaction.guild_id;
    const user = interaction.member?.user;
    if (!guildId || !user?.id) return ephemeralReply('Use this button in the server.');
    const install = await connected(deps.db, guildId, app);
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
    return ephemeralReply(
      'Open this link and log in with EVE to pick your Character. It works for 15 minutes.',
      { components: [{ type: 1, components: [{ type: 2, style: 5, label: BUTTON_LABEL, url }] }] }
    );
  };
}

export function postLinkButtonHandler(deps: {
  db: Firestore;
  rest: DiscordInstallDeps['rest'];
}): InteractionHandler {
  return async (interaction, app) => {
    const guildId = interaction.guild_id;
    const channelId = interaction.channel_id;
    if (!guildId || !channelId) return ephemeralReply('Run this in a server channel.');
    if (!canManageGuild(interaction.member?.permissions)) {
      return ephemeralReply('You need the Manage Server permission to post the Link button.');
    }
    if (!(await connected(deps.db, guildId, app))) return ephemeralReply(NOT_CONNECTED);
    return deferReply(async () => {
      try {
        await deps.rest(app, 'POST', `/channels/${channelId}/messages`, {
          content:
            'Link your EVE Character to get your corporation role and your Character name here.',
          allowed_mentions: { parse: [] },
          components: [
            {
              type: 1,
              components: [{ type: 2, style: 1, label: BUTTON_LABEL, custom_id: LINK_BUTTON_ID }],
            },
          ],
        });
      } catch (err) {
        if (err instanceof DiscordApiError && (err.status === 403 || err.status === 404)) {
          return ephemeralReply(
            'I cannot post in this channel. Let me send messages here and try again.'
          );
        }
        throw err;
      }
      return ephemeralReply('Posted. Pin it so new members find it.');
    });
  };
}
