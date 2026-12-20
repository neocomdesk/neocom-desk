import { cleanName } from './discordOfficerFeed.js';

const MAX_ORES = 8;

export const popKey = (extractionId: string): string => `pop-${extractionId}`;
export const fleetOpKey = (opId: string): string => `fleetop-${opId}`;

export interface PopFacts {
  moon: string;
  autoFractureAt: number;
  ore: readonly string[] | null;
}

const stamp = (ms: number, style: 'F' | 'R'): string => `<t:${Math.floor(ms / 1000)}:${style}>`;

export function popMessage(pop: PopFacts, appUrl: string): string {
  const lines = [
    `Moon pop: ${cleanName(pop.moon) || 'a moon'} is ready to fracture.${Number.isFinite(pop.autoFractureAt) ? ` It breaks up by itself ${stamp(pop.autoFractureAt, 'R')}.` : ''}`,
  ];
  const ore = (pop.ore ?? []).map(cleanName).filter(Boolean).slice(0, MAX_ORES);
  if (ore.length > 0) lines.push(`Ore: ${ore.join(', ')}`);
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
