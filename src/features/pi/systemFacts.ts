import { loadSystemNameAndSecurity } from '@/features/character/systemSecurity';

export interface SystemFacts {
  systemNames: ReadonlyMap<number, string>;
  securityBySystem: ReadonlyMap<number, number | null>;
}

export async function loadSystemFacts(systemIds: readonly number[]): Promise<SystemFacts> {
  const systems = await Promise.all(
    systemIds.map((id) =>
      loadSystemNameAndSecurity(id).catch(() => ({ name: null, security: null }))
    )
  );
  return {
    systemNames: new Map(
      systemIds.flatMap((id, i) => {
        const { name } = systems[i];
        return name ? [[id, name] as const] : [];
      })
    ),
    securityBySystem: new Map(systemIds.map((id, i) => [id, systems[i].security])),
  };
}
