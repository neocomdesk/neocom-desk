import { cleanName, formatIsk, stamp } from './discordFormat.js';

const MAX_ORES = 8;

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
  ore: { names: readonly string[]; valueIsk: number | null } | null;
}

export function popMessage(pop: PopFacts, appUrl: string): string {
  const lines = [
    `Moon pop: ${cleanName(pop.moon) || 'a moon'} is ready to fracture.${Number.isFinite(pop.autoFractureAt) ? ` It breaks up by itself ${stamp(pop.autoFractureAt, 'R')}.` : ''}`,
  ];
  const ore = (pop.ore?.names ?? []).map(cleanName).filter(Boolean).slice(0, MAX_ORES);
  if (ore.length > 0) {
    lines.push(`Ore: ${ore.join(', ')}`);
    const value = pop.ore?.valueIsk ?? null;
    if (value !== null) lines.push(`Estimated ore value: ${formatIsk(value)} (Jita sell)`);
  }
  lines.push(`Schedule: ${appUrl}/corp/moons`);
  return lines.join('\n');
}

export interface FleetOpFacts {
  opId: string;
  name: string;
  type: string;
  startsAt: number;
  formUp: string;
}

export function fleetOpMessage(op: FleetOpFacts, appUrl: string): string {
  const formUp = cleanName(op.formUp);
  return [
    `**${cleanName(op.name) || 'Fleet Op'}** · ${cleanName(op.type)}`,
    `Starts ${stamp(op.startsAt, 'F')} (${stamp(op.startsAt, 'R')})`,
    ...(formUp ? [`Form up: ${formUp}`] : []),
    `Details and sign-up: ${appUrl}/fleets/${op.opId}`,
  ].join('\n');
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

export function fleetOpStartMessage(op: FleetOpFacts, appUrl: string): string {
  const formUp = cleanName(op.formUp);
  return [
    `**${cleanName(op.name) || 'Fleet Op'}** starts ${stamp(op.startsAt, 'R')}.`,
    ...(formUp ? [`Form up: ${formUp}`] : []),
    `Details: ${appUrl}/fleets/${op.opId}`,
  ].join('\n');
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
