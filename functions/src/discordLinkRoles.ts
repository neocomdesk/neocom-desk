import { DISCORD_ROLE_KEYS, type DiscordRoleKey } from './discordInstallTypes.js';

export const DISCORD_NICK_MAX = 32;

export function decideDiscordRole(facts: {
  inCorporation: boolean;
  minedHere: boolean;
}): DiscordRoleKey {
  if (facts.inCorporation) return 'corpMember';
  return facts.minedHere ? 'guestMiner' : 'public';
}

export function discordNick(name: string): string {
  return [...name].slice(0, DISCORD_NICK_MAX).join('');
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
  return { add, remove };
}
