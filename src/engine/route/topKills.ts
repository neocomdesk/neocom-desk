import type { RecentKill } from './recentKills';

export interface TopCount {
  id: number;
  kills: number;
}

export interface TopKills {
  ships: TopCount[];
  corporations: TopCount[];
  locations: TopCount[];
}

function ranked(groups: readonly (readonly (number | null | undefined)[])[]): TopCount[] {
  const counts = new Map<number, number>();
  for (const ids of groups) {
    for (const id of new Set(ids)) {
      if (id !== null && id !== undefined) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([id, kills]) => ({ id, kills }))
    .sort((a, b) => b.kills - a.kills || a.id - b.id);
}

export function countTopKills(
  kills: readonly RecentKill[],
  now: number,
  windowMs: number
): TopKills {
  const inWindow = kills.filter((kill) => now - kill.time < windowMs);
  const players = inWindow.map((kill) =>
    kill.attackers.filter((attacker) => attacker.characterId !== undefined)
  );
  return {
    ships: ranked(players.map((attackers) => attackers.map((a) => a.shipTypeId))),
    corporations: ranked(players.map((attackers) => attackers.map((a) => a.corporationId))),
    locations: ranked(inWindow.map((kill) => [kill.locationId])),
  };
}
