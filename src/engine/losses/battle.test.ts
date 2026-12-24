import { describe, expect, it } from 'vitest';
import type { RecentKill } from '@/engine/route/recentKills';
import { MINUTE_MS } from '@/lib/age';
import {
  battleHulls,
  battlePilots,
  buildBattle,
  findBattle,
  findSides,
  mainFightKill,
} from './battle';

const START = Date.UTC(2026, 11, 22, 21, 4);
const [RED, RED_ALLY, BLUE, BLUE_ALLY, GREEN, STRANGER] = [1, 2, 3, 4, 5, 6].map(
  (n) => 99000000 + n
) as [number, number, number, number, number, number];
const POD = 670;
const EAGLE = 12011;

let nextId = 1;
const pilot = (group: number, n = 1) => group * 100 + n;
function kill(
  victim: number,
  attackers: readonly (number | [group: number, pilots: number])[],
  { at = 0, value = 100, ship = EAGLE, victimPilot = 1 } = {}
): RecentKill {
  return {
    killmailId: nextId++,
    time: START + at * MINUTE_MS,
    locationId: null,
    value,
    victim: {
      characterId: pilot(victim, victimPilot),
      corporationId: victim + 500,
      allianceId: victim,
      shipTypeId: ship,
    },
    attackers: attackers.flatMap((entry) => {
      const [group, pilots] = typeof entry === 'number' ? [entry, 1] : entry;
      return Array.from({ length: pilots }, (_, i) => ({
        characterId: pilot(group, i + 1),
        corporationId: group + 500,
        allianceId: group,
      }));
    }),
  };
}
const asSets = (sides: number[][]) => sides.map((side) => [...side].sort());

describe('findBattle', () => {
  it('follows kills that share a group until the fighting stops', () => {
    const fight = [kill(BLUE, [RED]), kill(RED, [BLUE], { at: 15 }), kill(BLUE, [RED], { at: 30 })];
    const later = kill(BLUE, [RED], { at: 80 });
    expect(findBattle([later, ...fight], START)).toEqual(fight);
  });

  it('leaves out kills nearby in time that nobody in the fight took part in', () => {
    const fight = kill(BLUE, [RED]);
    expect(findBattle([fight, kill(STRANGER, [GREEN], { at: 1 })], START)).toEqual([fight]);
  });

  it('does not chain fights through a shared NPC corporation, only through its pilots', () => {
    const rookie = (victim: number, characterId: number, at: number): RecentKill => ({
      ...kill(victim, [], { at }),
      attackers: [{ characterId, corporationId: 1000167 }],
    });
    const gank = rookie(BLUE, 1, 0);
    const samePilot = rookie(GREEN, 1, 5);
    expect(findBattle([gank, rookie(RED, 2, 3), samePilot], START)).toEqual([gank, samePilot]);
  });

  it('skips a kill made by NPCs alone', () => {
    const rat = { ...kill(BLUE, []), attackers: [{ corporationId: 1000125 }] };
    expect(findBattle([rat], START)).toEqual([]);
  });

  it('opens the kill within the linked minute, not one just before it', () => {
    const before = { ...kill(STRANGER, [GREEN]), time: START - 5_000 };
    const inside = { ...kill(BLUE, [RED]), time: START + 40_000 };
    expect(findBattle([before, inside], START)).toEqual([inside]);
  });

  it('finds nothing when the nearest kill is over an hour away', () => {
    expect(findBattle([kill(BLUE, [RED], { at: 90 })], START)).toEqual([]);
    expect(findBattle([], START)).toEqual([]);
  });
});

describe('mainFightKill', () => {
  const HOUR = 60 * MINUTE_MS;
  const at = (from: number, kills: RecentKill[]) => mainFightKill(kills, from, HOUR);

  it('is in the fight with the most kills that hour, not the nearest or costliest', () => {
    const gank = kill(STRANGER, [GREEN], { value: 9000 });
    const brawl = [20, 25, 31].map((minute) => kill(BLUE, [RED], { at: minute }));
    expect(at(START, [gank, ...brawl])).toBe(brawl[0]);
  });

  it('counts only kills inside the hour', () => {
    const inside = [20, 25].map((minute) => kill(STRANGER, [GREEN], { at: minute }));
    const spill = [59, 61, 62, 63].map((minute) => kill(BLUE, [RED], { at: minute }));
    expect(at(START, [...spill, ...inside])).toBe(inside[0]);
  });

  it('skips a minute it shares with a costlier fight, so its link opens the right one', () => {
    const gank = kill(STRANGER, [GREEN], { at: 20, value: 9000 });
    const brawl = [20, 25, 31].map((minute) => kill(BLUE, [RED], { at: minute }));
    const kills = [gank, ...brawl];
    const main = at(START, kills)!;
    expect(findBattle(kills, main.time)).toEqual(brawl);
  });

  it('is null when no player killed anyone', () => {
    expect(at(START, [kill(BLUE, [])])).toBeNull();
  });
});

describe('findSides', () => {
  it('puts groups that shoot together on one side', () => {
    const sides = findSides([
      kill(BLUE, [[RED, 3], RED_ALLY]),
      kill(BLUE_ALLY, [RED, RED_ALLY]),
      kill(RED, [BLUE, BLUE_ALLY]),
    ]);
    expect(asSets(sides)).toEqual([
      [RED, RED_ALLY],
      [BLUE, BLUE_ALLY],
    ]);
  });

  it('keeps friends together through one friendly-fire kill', () => {
    const joint = Array.from({ length: 6 }, () => kill(BLUE, [[RED, 2], RED_ALLY]));
    expect(asSets(findSides([...joint, kill(RED_ALLY, [RED])]))).toEqual([[RED, RED_ALLY], [BLUE]]);
  });

  it('places a group that only lost ships against whoever shot it', () => {
    const sides = findSides([kill(BLUE, [[RED, 4]]), kill(RED, [BLUE]), kill(BLUE_ALLY, [RED])]);
    expect(asSets(sides)).toEqual([[RED], [BLUE, BLUE_ALLY]]);
  });

  it('places a group through an ally that was itself placed by who shot it', () => {
    const sides = findSides([
      kill(BLUE, [[RED, 4]]),
      kill(RED, [BLUE]),
      kill(BLUE_ALLY, [RED]),
      kill(STRANGER, [BLUE_ALLY]),
    ]);
    expect(asSets(sides)).toEqual([
      [RED, STRANGER],
      [BLUE, BLUE_ALLY],
    ]);
  });

  it('works out a fight of 1,500 kills and 120 groups', () => {
    const kills = Array.from({ length: 1500 }, (_, i) =>
      kill(
        500 + (i % 120),
        Array.from({ length: 60 }, (_, n) => 500 + ((i + 1 + n * 2) % 120)),
        { at: i / 20 }
      )
    );
    const found = findBattle(kills, START);
    expect(found).toHaveLength(1500);
    expect(asSets(findSides(found)).map((side) => side.length)).toEqual([60, 60]);
  });

  it('gives a group that fought both others its own side', () => {
    const sides = findSides([
      kill(BLUE, [[RED, 6]]),
      kill(RED, [[BLUE, 5]]),
      kill(BLUE, [[GREEN, 4]]),
      kill(RED, [[GREEN, 4]]),
    ]);
    expect(asSets(sides)).toEqual([[RED], [BLUE], [GREEN]]);
  });

  it('leaves a few pilots shooting at everyone off the sides', () => {
    const kills = [
      kill(BLUE, [[RED, 21]]),
      kill(RED, [[BLUE, 20]]),
      kill(BLUE, [STRANGER]),
      kill(RED, [STRANGER]),
    ];
    expect(asSets(findSides(kills))).toEqual([[RED], [BLUE]]);
    expect(buildBattle(kills)!.others.groups.map(({ id }) => id)).toEqual([STRANGER]);
  });

  it('keeps the three biggest when four groups all fight each other', () => {
    const sizes: [number, number][] = [
      [RED, 9],
      [BLUE, 8],
      [GREEN, 7],
      [STRANGER, 6],
    ];
    const kills = sizes.flatMap(([victim]) =>
      sizes.filter(([group]) => group !== victim).map((attacker) => kill(victim, [attacker]))
    );
    const battle = buildBattle(kills)!;
    expect(battle.sides.map(({ groups }) => groups[0]!.id)).toEqual([RED, BLUE, GREEN]);
    expect(battle.others).toMatchObject({ pilots: 6, ships: 3, isk: 300 });
  });

  it('gives columns to the biggest of four, not to the two who killed each other most', () => {
    const sizes = new Map([
      [RED, 10],
      [BLUE, 9],
      [GREEN, 40],
      [STRANGER, 30],
    ]);
    const on = (victim: number, attacker: number) =>
      kill(victim, [[attacker, sizes.get(attacker)!]]);
    const kills = [...sizes.keys()].flatMap((victim) =>
      [...sizes.keys()].filter((id) => id !== victim).map((attacker) => on(victim, attacker))
    );
    const feud = Array.from({ length: 9 }, () => on(RED, BLUE));
    expect(asSets(findSides([...kills, ...feud]))).toEqual([[GREEN], [STRANGER], [RED]]);
  });

  it('has one side when a group only shot its own', () => {
    expect(findSides([kill(RED, [RED])])).toEqual([[RED]]);
  });
});

describe('buildBattle', () => {
  const kills = [
    kill(BLUE, [[RED, 2]], { value: 300 }),
    kill(BLUE, [RED], { at: 1, value: 20, ship: POD }),
    kill(BLUE, [RED], { at: 3, value: 200, victimPilot: 2 }),
    kill(RED, [BLUE], { at: 5, value: 50 }),
  ];

  it('totals each side, and the sides add up to the headline', () => {
    const battle = buildBattle(kills)!;
    expect(battle).toMatchObject({ from: START, to: START + 5 * MINUTE_MS, isk: 570 });
    const blue = battle.sides[battle.sideOf.get(BLUE)!]!;
    expect(blue).toMatchObject({ pilots: 2, ships: 2, pods: 1, isk: 520 });
    const parts = [...battle.sides, battle.others].reduce((total, side) => total + side.isk, 0);
    expect(parts).toBe(battle.isk);
  });

  it('uses the sides it is given, and puts anyone unnamed in Others', () => {
    const battle = buildBattle(kills, [[BLUE]])!;
    expect(battle.sides.map(({ groups }) => groups[0]!.id)).toEqual([BLUE]);
    expect(battle.others.groups.map(({ id }) => id)).toEqual([RED]);
  });

  it('ignores given sides nobody in the fight belongs to', () => {
    expect(buildBattle(kills, [[STRANGER], [RED]])!.sides).toHaveLength(1);
  });

  it('names a corporation outside an alliance, and skips NPC attackers', () => {
    const base = kill(BLUE, []);
    const battle = buildBattle([
      {
        ...base,
        victim: { ...base.victim!, allianceId: null },
        attackers: [{ corporationId: 1000125 }, { characterId: 7, corporationId: 98000007 }],
      },
    ])!;
    expect(battle.sides.flatMap(({ groups }) => groups.map(({ id, kind }) => [id, kind]))).toEqual(
      expect.arrayContaining([
        [BLUE + 500, 'corporation'],
        [98000007, 'corporation'],
      ])
    );
    expect(battle.sideOf.has(1000125)).toBe(false);
  });

  it('is null without kills', () => {
    expect(buildBattle([])).toBeNull();
  });
});

describe('battlePilots', () => {
  const SABRE = 22456;
  const shot = (
    victim: number,
    attackers: RecentKill['attackers'],
    options?: Parameters<typeof kill>[2]
  ): RecentKill => ({
    ...kill(victim, [], options),
    attackers: attackers.map((attacker) => ({ allianceId: RED, ...attacker })),
  });

  it('counts kills and final blows, and lists every ship a pilot was seen in', () => {
    const [ace, wing] = [pilot(RED, 1), pilot(RED, 2)];
    const kills = [
      shot(BLUE, [
        { characterId: ace, shipTypeId: EAGLE, finalBlow: true },
        { characterId: wing, shipTypeId: EAGLE },
      ]),
      shot(BLUE, [{ characterId: ace, shipTypeId: SABRE }]),
    ];
    expect(battlePilots(kills, RED)).toEqual([
      {
        characterId: ace,
        kills: 2,
        finalBlows: 1,
        ships: [
          { shipTypeId: EAGLE, loss: null },
          { shipTypeId: SABRE, loss: null },
        ],
      },
      {
        characterId: wing,
        kills: 1,
        finalBlows: 0,
        ships: [{ shipTypeId: EAGLE, loss: null }],
      },
    ]);
  });

  it('ties each lost ship to its killmail, with the pod last', () => {
    const pod = kill(BLUE, [RED], { at: 1, ship: POD });
    const first = kill(BLUE, [RED], { at: 2 });
    const second = kill(BLUE, [RED], { at: 5 });
    const flown = shot(RED, [{ characterId: pilot(BLUE), allianceId: BLUE, shipTypeId: EAGLE }]);
    const [victim] = battlePilots([pod, first, second, flown], BLUE);
    expect(victim!.ships).toEqual([
      { shipTypeId: EAGLE, loss: first },
      { shipTypeId: EAGLE, loss: second },
      { shipTypeId: POD, loss: pod },
    ]);
  });

  it('puts the most active pilots first, then the costliest losses', () => {
    const kills = [
      kill(BLUE, [RED], { victimPilot: 1, value: 10 }),
      kill(BLUE, [RED], { victimPilot: 2, value: 900 }),
      kill(RED, [[GREEN, 1]], { victimPilot: 9 }),
      shot(RED, [{ characterId: pilot(BLUE, 3), allianceId: BLUE }]),
    ];
    expect(battlePilots(kills, BLUE).map(({ characterId }) => characterId)).toEqual([
      pilot(BLUE, 3),
      pilot(BLUE, 2),
      pilot(BLUE, 1),
    ]);
  });

  it('lists as many pilots as the group counts, leaving out structures', () => {
    const structure: RecentKill = {
      ...kill(BLUE, [[RED, 4]]),
      victim: { characterId: null, corporationId: null, allianceId: BLUE, shipTypeId: 35832 },
    };
    const kills = [structure, kill(BLUE, [[RED, 6]]), kill(RED, [[BLUE, 3]])];
    const { sides } = buildBattle(kills)!;
    for (const { id, pilots } of sides.flatMap(({ groups }) => groups))
      expect(battlePilots(kills, id)).toHaveLength(pilots);
  });
});

describe('battleHulls', () => {
  const SABRE = 22456;

  it('lists every hull the groups were seen in, those lost first and by ISK', () => {
    const [ace, wing] = [pilot(RED, 1), pilot(RED, 2)];
    const loss = kill(RED, [BLUE], { value: 500, ship: EAGLE, victimPilot: 2 });
    const shot: RecentKill = {
      ...kill(BLUE, []),
      attackers: [
        { characterId: ace, allianceId: RED, shipTypeId: SABRE, finalBlow: true },
        { characterId: wing, allianceId: RED, shipTypeId: EAGLE },
      ],
    };
    expect(battleHulls([shot, loss], new Set([RED]))).toEqual([
      {
        shipTypeId: EAGLE,
        lost: 1,
        isk: 500,
        pilots: [{ characterId: wing, finalBlows: 0, losses: [loss] }],
      },
      {
        shipTypeId: SABRE,
        lost: 0,
        isk: 0,
        pilots: [{ characterId: ace, finalBlows: 1, losses: [] }],
      },
    ]);
  });

  it('counts a structure as lost with no pilot, and keeps pilots whose ship is unknown', () => {
    const structure = kill(BLUE, []);
    const azbel: RecentKill = {
      ...structure,
      victim: { ...structure.victim!, characterId: null },
      attackers: [{ characterId: 7, allianceId: BLUE }],
    };
    expect(battleHulls([azbel], new Set([BLUE]))).toEqual([
      { shipTypeId: EAGLE, lost: 1, isk: 100, pilots: [] },
      {
        shipTypeId: null,
        lost: 0,
        isk: 0,
        pilots: [{ characterId: 7, finalBlows: 0, losses: [] }],
      },
    ]);
  });

  it('keeps a final blow made on a kill that names no ship for the pilot', () => {
    const ace = pilot(RED);
    const shot = (attacker: object): RecentKill => ({
      ...kill(BLUE, []),
      attackers: [{ characterId: ace, allianceId: RED, ...attacker }],
    });
    const [hull] = battleHulls(
      [shot({ shipTypeId: EAGLE }), shot({ finalBlow: true })],
      new Set([RED])
    );
    expect(hull!.pilots).toEqual([{ characterId: ace, finalBlows: 1, losses: [] }]);
  });
});
