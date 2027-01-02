import type { BuybackGroup, BuybackHubId, RateBasis } from './buybackTerms.js';
import type { DiscordCommunityOptions } from './discordCommunityModel.js';
import { cleanName, discordEmbed, EMBED_COLORS, type DiscordMessage } from './discordFormat.js';
import { fleetOpEmbed, type FleetOpFacts } from './discordPostMessages.js';

const MAX_LINES = 20;
const FOOTER = 'Neocom Desk';
const GROUPS: Record<BuybackGroup, string> = {
  ore: 'Ore',
  ice: 'Ice',
  minerals: 'Minerals',
  gas: 'Gas',
  pi: 'Planetary materials',
  salvage: 'Salvage',
};
const HUBS: Record<BuybackHubId, string> = {
  jita: 'Jita',
  amarr: 'Amarr',
  dodixie: 'Dodixie',
  rens: 'Rens',
  hek: 'Hek',
};

export interface RequestFacts {
  communityId: string;
  communityName: string;
  requestId: string;
  ownerName: string;
  location: string;
  lines: readonly { name: string; quantity: number; kind: string }[];
  standing: {
    rate: number;
    rateBasis: RateBasis;
    hubId: BuybackHubId;
    buyLines: readonly ({ kind: 'type'; name: string } | { kind: 'group'; group: BuybackGroup })[];
  } | null;
  pledged: ReadonlyMap<number, number>;
  pledgers: readonly string[];
}

const count = (n: number): string => n.toLocaleString('en-US');
const communityName = (name: string): string => cleanName(name) || 'your Community';

const communityLink = (appUrl: string, communityId: string, rest: string): string =>
  `${appUrl}/communities?community=${encodeURIComponent(communityId)}${rest}`;

function capped(lines: string[]): string {
  const more = lines.length - MAX_LINES;
  return [...lines.slice(0, MAX_LINES), ...(more > 0 ? [`+${more} more`] : [])].join('\n');
}

function itemLine(line: RequestFacts['lines'][number], pledged: number): string {
  const kind = line.kind === 'item' ? '' : ` (${line.kind.toUpperCase()})`;
  const progress = pledged > 0 ? ` \u00b7 ${count(pledged)} pledged` : '';
  return `${count(line.quantity)} \u00d7 ${cleanName(line.name)}${kind}${progress}`;
}

function requestTitle(facts: RequestFacts): string {
  if (facts.standing) return 'Standing buyback';
  const [first, ...others] = facts.lines;
  const name = cleanName(first?.name ?? '') || 'Items';
  return others.length > 0 ? `${name} +${others.length} more` : name;
}

function requestBody(facts: RequestFacts): string {
  const { standing } = facts;
  if (!standing) {
    return capped(facts.lines.map((line, i) => itemLine(line, facts.pledged.get(i) ?? 0)));
  }
  const terms = `**Buying at ${standing.rate}% of ${HUBS[standing.hubId]} ${standing.rateBasis}**`;
  const bought = standing.buyLines.map((line) =>
    line.kind === 'group' ? GROUPS[line.group] : cleanName(line.name)
  );
  return `${terms}\n${capped(bought)}`;
}

export function communityRequestMessage(
  facts: RequestFacts,
  options: DiscordCommunityOptions,
  appUrl: string
): DiscordMessage {
  return {
    content: `New Request in ${communityName(facts.communityName)}`,
    embeds: [
      discordEmbed({
        title: requestTitle(facts),
        url: communityLink(
          appUrl,
          facts.communityId,
          `&tab=requests&request=${encodeURIComponent(facts.requestId)}`
        ),
        color: EMBED_COLORS.fleetOp,
        description: requestBody(facts),
        fields: [
          ['Posted by', options.names ? cleanName(facts.ownerName) : ''],
          ['Deliver to', options.locations ? cleanName(facts.location) : ''],
          ['Pledged by', options.names ? facts.pledgers.map(cleanName).join(', ') : '', false],
        ],
        footer: FOOTER,
      }),
    ],
  };
}

export function communityJoinMessage(
  facts: { communityId: string; communityName: string; characterName: string },
  options: DiscordCommunityOptions,
  appUrl: string
): DiscordMessage {
  const name = options.names ? cleanName(facts.characterName) : '';
  return {
    content: `Join request for ${communityName(facts.communityName)}`,
    embeds: [
      discordEmbed({
        title: 'Review in Neocom Desk',
        url: communityLink(appUrl, facts.communityId, '&tab=invites'),
        color: EMBED_COLORS.srp,
        description: `${name ? `**${name}**` : 'Someone'} asked to join.`,
        fields: [],
        footer: FOOTER,
      }),
    ],
  };
}

export function communityFleetOpMessage(
  op: FleetOpFacts,
  options: DiscordCommunityOptions,
  appUrl: string
): DiscordMessage {
  const shown = {
    ...op,
    bossName: options.names ? op.bossName : '',
    formUp: options.locations ? op.formUp : '',
  };
  return {
    content: `New Fleet Op: ${cleanName(op.name) || 'Fleet Op'}`,
    embeds: [fleetOpEmbed(shown, appUrl, FOOTER)],
  };
}
