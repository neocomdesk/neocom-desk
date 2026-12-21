export function isNpcCorporation(id: number): boolean {
  return id >= 1_000_000 && id < 2_000_000;
}
