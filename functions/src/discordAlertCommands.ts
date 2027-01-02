import { randomUUID } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import {
  MAX_ALERTS,
  addAlert,
  removeAlert,
  serverAlerts,
  type ChannelAlert,
  type ServerKey,
} from './discordAlertStore.js';
import { MANAGE_GUILD, canManageGuild } from './discordInstallStore.js';
import {
  choicesReply,
  ephemeralReply,
  subcommandHandler,
  type Interaction,
  type InteractionHandler,
} from './discordInteractions.js';
import {
  CHOICE_NAME_MAX,
  hubName,
  hubOf,
  hubOption,
  isk,
  itemAutocomplete,
  itemCommand,
  itemOption,
  optionOf,
  optionValue,
  type PublicMarket,
} from './discordMarketCommands.js';

export const ALERT_COMMAND = 'alert';

const VIEW_CHANNEL = 1n << 10n;
const SEND_MESSAGES = 1n << 11n;
const SEND_MESSAGES_IN_THREADS = 1n << 38n;
const THREAD_TYPES: ReadonlySet<number> = new Set([10, 11, 12]);

export const ALERT_COMMANDS = [
  {
    name: ALERT_COMMAND,
    description: 'Price alerts and a daily market report in this channel',
    type: 1,
    dm_permission: false,
    default_member_permissions: String(MANAGE_GUILD),
    options: [
      {
        type: 1,
        name: 'price',
        description: 'Post here when the lowest sell crosses a price',
        options: [
          itemOption,
          {
            type: 3,
            name: 'when',
            description: 'Which way it has to cross',
            required: true,
            choices: [
              { name: 'at or above', value: 'above' },
              { name: 'at or below', value: 'below' },
            ],
          },
          { type: 10, name: 'isk', description: 'Price in ISK', required: true, min_value: 0.01 },
          hubOption,
        ],
      },
      {
        type: 1,
        name: 'daily',
        description: 'Add an item to the daily report in this channel',
        options: [itemOption, hubOption],
      },
      { type: 1, name: 'list', description: 'List the alerts of this server' },
      {
        type: 1,
        name: 'remove',
        description: 'Remove an alert',
        options: [
          {
            type: 3,
            name: 'alert',
            description: 'The alert to remove',
            required: true,
            autocomplete: true,
          },
        ],
      },
    ],
  },
] as const;

const NEEDS_MANAGE = 'You need the Manage Server permission to change channel alerts.';
const FULL = `This server already has ${MAX_ALERTS} alerts. Remove one with /alert remove.`;

const serverKey = (interaction: Interaction): ServerKey => ({
  applicationId: interaction.application_id,
  guildId: interaction.guild_id!,
});

const mayManage = (interaction: Interaction): boolean =>
  interaction.guild_id !== undefined && canManageGuild(interaction.member?.permissions);

const describeAlert = (alert: ChannelAlert): string =>
  `${alert.name} (${hubName(alert.hub)}): ` +
  (alert.kind === 'daily' ? 'daily report' : `at or ${alert.direction} ${isk(alert.targetPrice)}`);

function postingWarning(interaction: Interaction): string {
  const granted = interaction.app_permissions;
  const send = THREAD_TYPES.has(interaction.channel?.type ?? 0)
    ? SEND_MESSAGES_IN_THREADS
    : SEND_MESSAGES;
  const needed = VIEW_CHANNEL | send;
  if (granted === undefined || (BigInt(granted) & needed) === needed) return '';
  return '\nI cannot post here yet. Give the bot View Channel and Send Messages in this channel.';
}

async function addAndReply(
  db: Firestore,
  interaction: Interaction,
  alert: ChannelAlert,
  done: string
): Promise<string> {
  const outcome = await addAlert(db, serverKey(interaction), alert);
  if (outcome === 'full') return FULL;
  if (outcome === 'duplicate') return 'This channel already has that alert.';
  return `${done}${postingWarning(interaction)}`;
}

const alertBase = (interaction: Interaction, item: { typeId: number; name: string }) => ({
  id: randomUUID(),
  channelId: interaction.channel_id!,
  typeId: item.typeId,
  name: item.name,
  hub: hubOf(optionValue(interaction, 'hub')).id,
});

function priceSubcommand(db: Firestore, market: PublicMarket): InteractionHandler {
  return itemCommand(market.items, async (item, interaction) => {
    const direction = optionValue(interaction, 'when') === 'above' ? 'above' : 'below';
    const targetPrice = Number(optionOf(interaction, 'isk'));
    if (!(targetPrice > 0)) return 'Give a price above 0 ISK.';
    const alert: ChannelAlert = {
      ...alertBase(interaction, item),
      kind: 'price',
      direction,
      targetPrice,
      met: false,
    };
    return addAndReply(
      db,
      interaction,
      alert,
      `Alert set. I post here when ${describeAlert(alert)} is reached. It is checked every 15 minutes.`
    );
  });
}

function dailySubcommand(db: Firestore, market: PublicMarket): InteractionHandler {
  return itemCommand(market.items, async (item, interaction) => {
    const alert: ChannelAlert = { ...alertBase(interaction, item), kind: 'daily' };
    return addAndReply(
      db,
      interaction,
      alert,
      `Added ${item.name} to the daily report here. It posts once a day after 12:00 UTC.`
    );
  });
}

function listSubcommand(db: Firestore): InteractionHandler {
  return async (interaction) => {
    const alerts = await serverAlerts(db, serverKey(interaction));
    if (alerts.length === 0) return ephemeralReply('This server has no alerts.');
    const lines = alerts.map(
      (alert, i) => `${i + 1}. <#${alert.channelId}> ${describeAlert(alert)}`
    );
    return ephemeralReply('', {
      embeds: [
        {
          title: `Channel alerts (${alerts.length} of ${MAX_ALERTS})`,
          description: lines.join('\n'),
        },
      ],
    });
  };
}

function removeSubcommand(db: Firestore): InteractionHandler {
  return async (interaction) => {
    const removed = await removeAlert(
      db,
      serverKey(interaction),
      optionValue(interaction, 'alert')
    );
    return ephemeralReply(removed ? 'Alert removed.' : 'No such alert. Pick one from the list.');
  };
}

function removeChoices(db: Firestore): InteractionHandler {
  return async (interaction) => {
    if (!mayManage(interaction)) return choicesReply([]);
    const typed = optionValue(interaction, 'alert').toLowerCase();
    const alerts = await serverAlerts(db, serverKey(interaction));
    return choicesReply(
      alerts
        .map((alert, i) => ({
          name: `${i + 1}. ${describeAlert(alert)}${
            alert.channelId === interaction.channel_id ? ' · this channel' : ''
          }`.slice(0, CHOICE_NAME_MAX),
          value: alert.id,
        }))
        .filter(({ name }) => name.toLowerCase().includes(typed))
    );
  };
}

export function channelAlertHandlers({ db, market }: { db: Firestore; market: PublicMarket }): {
  command: InteractionHandler;
  autocomplete: InteractionHandler;
} {
  const items = itemAutocomplete(market.items);
  const command = subcommandHandler({
    price: priceSubcommand(db, market),
    daily: dailySubcommand(db, market),
    list: listSubcommand(db),
    remove: removeSubcommand(db),
  });
  return {
    command: async (interaction, app) =>
      mayManage(interaction) ? command(interaction, app) : ephemeralReply(NEEDS_MANAGE),
    autocomplete: subcommandHandler({ price: items, daily: items, remove: removeChoices(db) }),
  };
}
