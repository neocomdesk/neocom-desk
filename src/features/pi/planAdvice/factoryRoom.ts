import type { CharacterPlanet } from '@/esi/endpoints';
import { DEFAULT_CUSTOMS_TAX_RATE } from '@/engine/pi/chain';
import { HOURS_PER_DAY, quickWin, type QuickWin } from '@/engine/pi/planAdvice';
import { planNetwork, type NetworkColony, type NetworkOpportunity } from '@/engine/pi/network';
import { networkColonies } from '../networkModel';
import { dropOtherSystemSurplus, dropSharedSurplus } from '../factoryRoomDedupe';
import { colonyPlan } from '../colonyPlan';
import type { PlanetAdvice } from '../systemPlanetModel';
import { adviceBase, oncePerInput, type AdviceBase } from './base';
import type { PlanAdviceInput } from './types';

export interface FactoryRoom {
  colonies: NetworkColony[];
  opportunities: Map<number, NetworkOpportunity[]>;
  wins: Map<number, QuickWin[]>;
}

export const factoryRoom = oncePerInput((input): FactoryRoom => {
  const base = adviceBase(input);
  const colonies = uncommittedColonies(input, base);
  const opportunities = roomOpportunities(input, base, colonies);
  return { colonies, opportunities, wins: factoryWins(input, base, opportunities) };
});

function uncommittedColonies(input: PlanAdviceInput, base: AdviceBase): NetworkColony[] {
  const adviceOf = new Map(base.supply.map((colony) => [colony.planetId, colony.advice]));
  const colonies = networkColonies({
    advice: base.built.map((row): PlanetAdvice => ({
      kind: 'built',
      planetId: row.planetId,
      name: null,
      planetType: row.planetType as CharacterPlanet['planet_type'],
      colony: adviceOf.get(row.planetId)!,
    })),
    pi: input.snapshot.pi,
    taxRateByPlanet: new Map(base.built.map((row) => [row.planetId, row.taxRate])),
  });
  return colonies.map((colony) => ({
    ...colony,
    exportablePerHour: base.restartedSupply.left.get(colony.planetId) ?? new Map(),
  }));
}

function roomOpportunities(
  input: PlanAdviceInput,
  { built, books }: AdviceBase,
  colonies: readonly NetworkColony[]
): Map<number, NetworkOpportunity[]> {
  const out = new Map<number, NetworkOpportunity[]>();
  if (colonies.length < 2) return out;
  const { pi } = input.snapshot;
  const byHost = new Map<number, NetworkOpportunity[]>();
  for (const opportunity of planNetwork(
    {
      colonies,
      infrastructure: pi.infrastructure,
      prices: books.prices,
      revenuePrices: books.revenuePrices,
      taxRate: DEFAULT_CUSTOMS_TAX_RATE,
      salesTaxPct: books.salesTaxPct,
    },
    pi
  )) {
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

function factoryWins(
  input: PlanAdviceInput,
  { built }: AdviceBase,
  opportunities: ReadonlyMap<number, NetworkOpportunity[]>
): Map<number, QuickWin[]> {
  const rowOf = new Map(built.map((row) => [row.planetId, row]));
  return new Map(
    [...opportunities].map(([hostId, group]) => {
      const needsRemoval = colonyPlan(rowOf.get(hostId)!.advice, input.snapshot.pi).idle !== null;
      return [
        hostId,
        group.map((opportunity) =>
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
                  opportunity.inputs.flatMap((line) =>
                    line.source === 'routed' ? [line.fromPlanetId] : []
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
