import { CAPITAL_GROUPS, roleOfType } from './dscanRoles';
import { MINUTE_MS } from '@/lib/age';

export const SCAN_STALE_MS = 2 * MINUTE_MS;

const UNKNOWN_SHIP_THRESHOLD = 3;

const BLACK_OPS_GROUP = 898;

const RANK_BY_GROUP = new Map<number, number>([
  ...[25, 237, 324, 831, 830, 834, 1527, 1283, 893].map((g): [number, number] => [g, 1]),
  ...[420, 541, 1534, 1305].map((g): [number, number] => [g, 2]),
  ...[26, 358, 833, 906, 832, 894, 963, 1972].map((g): [number, number] => [g, 3]),
  ...[419, 540, 1201].map((g): [number, number] => [g, 4]),
  ...[27, 900, BLACK_OPS_GROUP].map((g): [number, number] => [g, 5]),
  ...[...CAPITAL_GROUPS].map((g): [number, number] => [g, 6]),
]);

export function hullRankOf(groupId: number): number | null {
  return RANK_BY_GROUP.get(groupId) ?? null;
}

export function ownShipRank(groupId: number | null): number | null {
  if (groupId === null) return null;
  const role = roleOfType({ groupId, categoryId: 6 }, '');
  if (role === 'industrial' || role === 'transport') return 1;
  return hullRankOf(groupId);
}

export function killThresholdRank(own: number | null): number {
  if (own === null) return UNKNOWN_SHIP_THRESHOLD;
  return own <= 2 ? 1 : own - 1;
}
