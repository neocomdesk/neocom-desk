import type { CharacterPlanet, CharacterPlanetDetail } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { DEFAULT_CUSTOMS_TAX_RATE } from '@/engine/pi/chain';
import { committedSupply } from '@/engine/pi/committedSupply';
import { importedInputs } from '@/engine/pi/importedInputs';
import { HOURS_PER_DAY, quickWin, type QuickWin, type SellBooks } from '@/engine/pi/planAdvice';
import { planNetwork, type NetworkColony, type NetworkOpportunity } from '@/engine/pi/network';
import { networkColonies } from '../networkModel';
import { dropOtherSystemSurplus, dropSharedSurplus } from '../factoryRoomDedupe';
import { colonyPlan } from '../colonyPlan';
import { withWorkingFactories, workingPins } from '../feedableColony';
import type { PlanetAdvice } from '../systemPlanetModel';
import type { BuiltRow } from './base';

export type ColonyDetails = ReadonlyMap<number, CharacterPlanetDetail>;

export function importDrawPerHour(
  planetIds: readonly number[],
  details: ColonyDetails,
  pi: PiData
): Map<number, Map<number, number>> {
  return new Map(
    planetIds.map((planetId) => [
      planetId,
      new Map(
        importedInputs(workingPins(details.get(planetId)?.pins ?? [], pi), pi).map((line) => [
          line.typeId,
          line.unitsPerDay / HOURS_PER_DAY,
        ])
      ),
    ])
  );
}

function hostTaxRate(built: readonly BuiltRow[]): number {
  return built.length > 0 ? built[0].taxRate : DEFAULT_CUSTOMS_TAX_RATE;
}

export function uncommittedColonies(
  built: readonly BuiltRow[],
  details: ColonyDetails,
  books: SellBooks,
  pi: PiData
): NetworkColony[] {
  const advice: PlanetAdvice[] = built.map((row) => ({
    kind: 'built',
    planetId: row.planetId,
    name: null,
    planetType: row.planetType as CharacterPlanet['planet_type'],
    colony: withWorkingFactories(row.advice, details.get(row.planetId)?.pins ?? [], pi),
  }));
  const colonies = networkColonies({
    advice,
    pi,
    prices: books.prices,
    revenuePrices: books.revenuePrices,
    taxRateByPlanet: new Map(built.map((row) => [row.planetId, row.taxRate])),
    taxRate: hostTaxRate(built),
    salesTaxPct: books.salesTaxPct,
  });
  const { left } = committedSupply({
    exportablePerHour: new Map(
      colonies.map((colony) => [colony.planetId, colony.exportablePerHour])
    ),
    drawPerHour: importDrawPerHour(
      built.map((row) => row.planetId),
      details,
      pi
    ),
    systemOf: new Map(built.map((row) => [row.planetId, row.systemId])),
  });
  return colonies.map((colony) => ({
    ...colony,
    exportablePerHour: left.get(colony.planetId) ?? new Map(),
  }));
}

export function roomOpportunities(
  built: readonly BuiltRow[],
  details: ColonyDetails,
  books: SellBooks,
  pi: PiData
): Map<number, NetworkOpportunity[]> {
  const out = new Map<number, NetworkOpportunity[]>();
  const colonies = uncommittedColonies(built, details, books, pi);
  if (colonies.length < 2) return out;
  const { opportunities } = planNetwork(
    {
      colonies,
      infrastructure: pi.infrastructure,
      prices: books.prices,
      revenuePrices: books.revenuePrices,
      allowMarketSourcing: false,
      taxRate: hostTaxRate(built),
      salesTaxPct: books.salesTaxPct,
    },
    pi
  );
  const byHost = new Map<number, NetworkOpportunity[]>();
  for (const opportunity of opportunities) {
    const group = byHost.get(opportunity.hostPlanetId) ?? [];
    group.push(opportunity);
    byHost.set(opportunity.hostPlanetId, group);
  }
  const systemOf = new Map(built.map((row) => [row.planetId, row.systemId]));
  for (const [host, group] of byHost) {
    const kept = dropSharedSurplus(dropOtherSystemSurplus(group, systemOf)).filter(
      (opportunity) => opportunity.marginPerHour > 0
    );
    if (kept.length > 0) out.set(host, kept);
  }
  return out;
}

export function factoryRoom(
  built: readonly BuiltRow[],
  details: ColonyDetails,
  books: SellBooks,
  pi: PiData
): Map<number, QuickWin[]> {
  const rowOf = new Map(built.map((row) => [row.planetId, row]));
  return new Map(
    [...roomOpportunities(built, details, books, pi)].map(([hostId, opportunities]) => {
      const needsRemoval = colonyPlan(rowOf.get(hostId)!.advice, pi).idle !== null;
      return [
        hostId,
        opportunities.map((opportunity) =>
          quickWin(
            hostId,
            {
              kind: 'spare-room',
              what: 'factories',
              productTypeId: opportunity.typeId,
              factories: opportunity.factories,
              source: 'network',
              routedFrom: [
                ...new Set(
                  opportunity.inputs.flatMap((input) =>
                    input.source === 'routed' && input.fromPlanetId !== null
                      ? [input.fromPlanetId]
                      : []
                  )
                ),
              ].sort((a, b) => a - b),
              needsRemoval,
            },
            opportunity.marginPerHour * HOURS_PER_DAY
          )
        ),
      ];
    })
  );
}
