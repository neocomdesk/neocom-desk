import {
  cleanName,
  discordEmbed,
  EMBED_COLORS,
  FLEET_TYPE_COLORS,
  formatIsk,
  stamp,
  typeImage,
  type DiscordEmbed,
  type DiscordMessage,
} from './discordFormat.js';

const MAX_ORES = 8;
const MAX_HULLS = 10;

const fullTime = (ms: number, style: 'F' | 'f'): string =>
  `${stamp(ms, style)} (${stamp(ms, 'R')})`;

export const popKey = (extractionId: string): string => `pop-${extractionId}`;
export const fleetOpKey = (opId: string): string => `fleetop-${opId}`;
export const fleetOpStartKey = (opId: string): string => `fleetop-start-${opId}`;
export const digestKey = (weekStart: string): string => `digest-${weekStart}`;

export const RSVP_BUTTON_ID = 'rsvp';
export const RSVP_ANSWERS = ['coming', 'maybe', 'no'] as const;
export type RsvpAnswer = (typeof RSVP_ANSWERS)[number];
const RSVP_LABELS: Record<RsvpAnswer, { label: string; style: number }> = {
  coming: { label: 'Coming', style: 3 },
  maybe: { label: 'Maybe', style: 2 },
  no: { label: 'Not coming', style: 4 },
};
const OP_ID = /^[A-Za-z0-9-]{1,64}$/;

export interface PopFacts {
  moon: string;
  autoFractureAt: number;
  ore: { names: readonly string[]; valueIsk: number | null; typeId: number | null } | null;
}

export function popMessage(pop: PopFacts, appUrl: string): DiscordMessage {
  const moon = cleanName(pop.moon) || 'a moon';
  const ore = (pop.ore?.names ?? []).map(cleanName).filter(Boolean).slice(0, MAX_ORES);
  const listed = ore.length > 0 ? pop.ore : null;
  const value = listed?.valueIsk ?? null;
  const typeId = listed?.typeId ?? null;
  const at = pop.autoFractureAt;
  return {
    content: `Moon pop: ${moon} ready to fracture`,
    embeds: [
      discordEmbed({
        title: moon,
        url: `${appUrl}/corp/moons`,
        color: EMBED_COLORS.pop,
        description: Number.isFinite(at)
          ? `**Ready to fracture** \u00b7 breaks up by itself ${fullTime(at, 'f')}`
          : '**Ready to fracture**',
        fields: [
          ['Ore', ore.join(', '), false],
          ['Estimated value', value === null ? '' : `${formatIsk(value)} (Jita sell)`],
        ],
        thumbnail: typeId === null ? null : typeImage(typeId, 'icon'),
      }),
    ],
  };
}

export interface FleetOpFacts {
  opId: string;
  name: string;
  type: string;
  startsAt: number;
  formUp: string;
  bossName: string;
  hulls: readonly string[];
  hullTypeId: number | null;
  srp: boolean | null;
}

function hullList(hulls: readonly string[]): string {
  const names = hulls.map(cleanName).filter(Boolean);
  const more = names.length - MAX_HULLS;
  return `${names.slice(0, MAX_HULLS).join(', ')}${more > 0 ? ` +${more} more` : ''}`;
}

const opName = (op: FleetOpFacts): string => cleanName(op.name) || 'Fleet Op';

const SIGN_UP_FOOTER = 'Neocom Desk \u00b7 sign up with the buttons below';

export function fleetOpEmbed(
  op: FleetOpFacts,
  appUrl: string,
  footer = SIGN_UP_FOOTER
): DiscordEmbed {
  const type = cleanName(op.type);
  const kind = type.charAt(0).toUpperCase() + type.slice(1);
  return discordEmbed({
    title: opName(op),
    url: `${appUrl}/fleets/${op.opId}`,
    color: Object.hasOwn(FLEET_TYPE_COLORS, type) ? FLEET_TYPE_COLORS[type] : EMBED_COLORS.fleetOp,
    description: `${kind ? `**${kind} fleet** \u00b7 ` : ''}${fullTime(op.startsAt, 'F')}`,
    fields: [
      ['Form up', cleanName(op.formUp)],
      ['FC', cleanName(op.bossName)],
      ['SRP', op.srp === true ? 'Offered' : ''],
      ['Fits', hullList(op.hulls), false],
    ],
    footer,
    thumbnail: op.hullTypeId === null ? null : typeImage(op.hullTypeId, 'render'),
  });
}

export function fleetOpMessage(op: FleetOpFacts, appUrl: string): DiscordMessage {
  return { content: `New Fleet Op: ${opName(op)}`, embeds: [fleetOpEmbed(op, appUrl)] };
}

export function rsvpComponents(opId: string): unknown[] {
  return [
    {
      type: 1,
      components: RSVP_ANSWERS.map((answer) => ({
        type: 2,
        style: RSVP_LABELS[answer].style,
        label: RSVP_LABELS[answer].label,
        custom_id: `${RSVP_BUTTON_ID}:${opId}:${answer}`,
      })),
    },
  ];
}

export function parseRsvpId(
  customId: string | undefined
): { opId: string; answer: RsvpAnswer } | null {
  const [prefix, opId, answer] = (customId ?? '').split(':');
  if (prefix !== RSVP_BUTTON_ID || !opId || !OP_ID.test(opId)) return null;
  return (RSVP_ANSWERS as readonly string[]).includes(answer ?? '')
    ? { opId, answer: answer as RsvpAnswer }
    : null;
}

export function fleetOpStartMessage(op: FleetOpFacts, appUrl: string): DiscordMessage {
  return {
    content: `${opName(op)} starts ${stamp(op.startsAt, 'R')}`,
    embeds: [fleetOpEmbed(op, appUrl)],
  };
}

export interface DigestFacts {
  linkedMembers: number;
  memberCount: number | null;
  lateTax: { members: number; days: number } | null;
  srp: { pending: number; approved: number } | null;
  fuelStructures: number | null;
  ops: { count: number; pilots: number };
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export function digestMessage(facts: DigestFacts, appUrl: string): string {
  const { linkedMembers, memberCount, lateTax, srp, fuelStructures, ops } = facts;
  const unlinked = memberCount === null ? null : Math.max(0, memberCount - linkedMembers);
  return [
    '**Weekly officer digest**',
    unlinked === null
      ? `Discord: ${plural(linkedMembers, 'corp member has', 'corp members have')} linked a Character.`
      : `Discord: ${plural(unlinked, 'corp member has', 'corp members have')} not linked a Character (${linkedMembers} of ${memberCount} linked).`,
    ...(lateTax === null
      ? []
      : [
          `Moon tax: ${plural(lateTax.members, 'corp member owes', 'corp members owe')} tax older than ${lateTax.days} days. ${appUrl}/corp/moons`,
        ]),
    ...(srp === null
      ? []
      : [
          `Open SRP claims: ${srp.pending} to review, ${srp.approved} approved and unpaid. ${appUrl}/corp/srp/queue`,
        ]),
    fuelStructures === null
      ? `Fuel: not tracked. Pick a structures channel to track it. ${appUrl}/settings/discord`
      : `Fuel: ${plural(fuelStructures, 'structure', 'structures')} reported low or out this week. ${appUrl}/corp/structures`,
    `Fleet Ops this week: ${plural(ops.count, 'op', 'ops')}, ${plural(ops.pilots, 'pilot', 'pilots')}. ${appUrl}/fleets/stats`,
  ].join('\n');
}
