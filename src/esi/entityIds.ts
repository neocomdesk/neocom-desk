export function isNpcCharacterId(id: number): boolean {
  return id >= 3_000_000 && id < 4_000_000;
}

export { isNpcCorporation as isNpcCorporationId } from '../../functions/src/npcCorporation';
