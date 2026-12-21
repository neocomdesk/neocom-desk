import { DISCORD_ROLE_KEYS, type DiscordRoleKey } from './discordInstallModel.js';

export const DISCORD_NICK_MAX = 32;

export function decideDiscordRole(facts: {
  inCorporation: boolean;
  minedHere: boolean;
}): DiscordRoleKey {
  if (facts.inCorporation) return 'corpMember';
  return facts.minedHere ? 'guestMiner' : 'public';
}

export function cutToCharacters(text: string, max: number): string {
  return [...text].slice(0, max).join('');
}

export function discordNick(name: string): string {
  return cutToCharacters(name, DISCORD_NICK_MAX);
}

export function roleChanges(
  mapped: Partial<Record<DiscordRoleKey, string>>,
  chosen: DiscordRoleKey | null
): { add: string[]; remove: string[] } {
  const add: string[] = [];
  const remove: string[] = [];
  for (const key of DISCORD_ROLE_KEYS) {
    const id = mapped[key];
    if (id === undefined) continue;
    (key === chosen ? add : remove).push(id);
  }
  return { add, remove: remove.filter((id) => !add.includes(id)) };
}

export const MISSED_RUNS_LIMIT = 3;

export type LinkStep =
  | { kind: 'skip' }
  | { kind: 'clear' }
  | { kind: 'count'; missedRuns: number }
  | { kind: 'change'; role: DiscordRoleKey; missedRuns: number; why: 'left' | 'gone' | null };

export function nextLinkStep(
  link: { role: DiscordRoleKey; missedRuns?: number },
  found: DiscordRoleKey | null
): LinkStep {
  const wasMember = link.role === 'corpMember';
  if (found !== null) {
    if (found !== link.role) {
      return { kind: 'change', role: found, missedRuns: 0, why: wasMember ? 'left' : null };
    }
    return link.missedRuns ? { kind: 'clear' } : { kind: 'skip' };
  }
  if (link.role === 'public') return { kind: 'skip' };
  const missedRuns = (link.missedRuns ?? 0) + 1;
  if (missedRuns < MISSED_RUNS_LIMIT) return { kind: 'count', missedRuns };
  return { kind: 'change', role: 'public', missedRuns, why: wasMember ? 'gone' : null };
}
