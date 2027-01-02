import { jumpDistancesFrom, type JumpGraph } from '@/engine/route/jumpRoute';

export const STORM_KINDS = ['electric', 'exotic', 'gamma', 'plasma'] as const;
export type StormKind = (typeof STORM_KINDS)[number];

export interface MetaliminalStorm {
  id: string;
  kind: StormKind | null;
  name: string;
  systemId: number;
  systemName: string | null;
  reportedAt: number | null;
}

export type StormStrength = 'strong' | 'weak';

export interface SystemStorm {
  storm: MetaliminalStorm;
  jumps: number;
  strength: StormStrength;
}

const STRONG_JUMPS = 1;
const WEAK_JUMPS = 3;

export function blocksCloaking(storm: MetaliminalStorm): boolean {
  return storm.kind === 'electric';
}

function byPrecedence(a: SystemStorm, b: SystemStorm): number {
  return (
    Number(a.strength === 'weak') - Number(b.strength === 'weak') ||
    a.jumps - b.jumps ||
    Number(blocksCloaking(b.storm)) - Number(blocksCloaking(a.storm)) ||
    a.storm.name.localeCompare(b.storm.name)
  );
}

export function stormsBySystem(
  storms: readonly MetaliminalStorm[],
  graph: JumpGraph
): ReadonlyMap<number, readonly SystemStorm[]> {
  const bySystem = new Map<number, SystemStorm[]>();
  for (const storm of storms) {
    for (const [systemId, jumps] of jumpDistancesFrom(graph, storm.systemId)) {
      if (jumps > WEAK_JUMPS) continue;
      const strength: StormStrength = jumps <= STRONG_JUMPS ? 'strong' : 'weak';
      const hits = bySystem.get(systemId) ?? [];
      hits.push({ storm, jumps, strength });
      bySystem.set(systemId, hits);
    }
  }
  for (const hits of bySystem.values()) hits.sort(byPrecedence);
  return bySystem;
}
