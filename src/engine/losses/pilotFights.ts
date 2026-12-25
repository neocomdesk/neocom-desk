import type { KillIndexEntry } from '../../../functions/src/killIndexKeys';
import { BATTLE_GAP_MS } from '../../../functions/src/fights';
import { MINUTE_MS } from '@/lib/age';

export interface PilotFight {
  systemId: number;
  at: number;
  kills: number;
  losses: number;
  lostShips: number[];
}

interface Event {
  id: number;
  time: number;
  systemId: number;
  lostShip: number | null;
}

export function pilotFights(entries: readonly KillIndexEntry[]): PilotFight[] {
  const events = new Map<number, Event>();
  for (const { kills, losses } of entries) {
    for (const [id, minute, systemId] of kills) {
      if (!events.has(id)) {
        events.set(id, { id, time: minute * MINUTE_MS, systemId, lostShip: null });
      }
    }
    for (const [id, minute, systemId, shipTypeId, pilotAttackers] of losses) {
      if (pilotAttackers === 0) continue;
      events.set(id, { id, time: minute * MINUTE_MS, systemId, lostShip: shipTypeId });
    }
  }
  const fights: PilotFight[] = [];
  const open = new Map<number, { fight: PilotFight; last: number }>();
  for (const event of [...events.values()].sort((a, b) => a.time - b.time || a.id - b.id)) {
    let current = open.get(event.systemId);
    if (current === undefined || event.time - current.last > BATTLE_GAP_MS) {
      const fight = {
        systemId: event.systemId,
        at: event.time,
        kills: 0,
        losses: 0,
        lostShips: [],
      };
      current = { fight, last: event.time };
      open.set(event.systemId, current);
      fights.push(fight);
    }
    current.last = event.time;
    if (event.lostShip === null) current.fight.kills += 1;
    else {
      current.fight.losses += 1;
      current.fight.lostShips.push(event.lostShip);
    }
  }
  return fights.sort((a, b) => b.at - a.at);
}
