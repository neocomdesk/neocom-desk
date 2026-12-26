import { useCallback } from 'react';
import { buildFleetBoard, type FleetBoard } from '@/engine/pilotList/dscanRoles';
import type { DscanRow } from '@/engine/pilotList/parsePilotPaste';
import type { HullCount } from '@/engine/pilotList/dscanWorth';
import type { InfoOf } from '@/engine/pilotList/dscanThreats';
import { SHIP_CATEGORY_ID } from '@/sde/categories';
import { loadGroupCategories, loadTypes } from '@/sde/loadSde';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

export interface ShipData {
  infoOf: InfoOf;
  nameOf: (typeId: number) => string;
  shipIdOf: (name: string) => number | null;
}

export async function loadShipData(): Promise<ShipData> {
  const [types, categories] = await Promise.all([loadTypes(), loadGroupCategories()]);
  let byName: Map<string, number> | null = null;
  return {
    infoOf: (typeId) => {
      const type = types[String(typeId)];
      return type === undefined
        ? undefined
        : { typeId, groupId: type.groupID, categoryId: categories[String(type.groupID)] ?? 0 };
    },
    nameOf: (typeId) => types[String(typeId)]?.name ?? `#${typeId}`,
    shipIdOf: (name) => {
      byName ??= new Map(
        Object.entries(types).flatMap(([id, type]) =>
          categories[String(type.groupID)] === SHIP_CATEGORY_ID
            ? [[type.name.toLowerCase(), Number(id)] as const]
            : []
        )
      );
      return byName.get(name.toLowerCase()) ?? null;
    },
  };
}

export function useShipData() {
  return useKeyedLoad(
    'ship-data',
    useCallback(() => loadShipData(), [])
  );
}

export function shipHulls(board: FleetBoard): HullCount[] {
  return board.roles
    .filter((r) => r.role !== 'drones' && r.role !== 'structures')
    .flatMap((r) => r.hulls.map(({ typeId, count }) => ({ typeId, count })));
}

export const hullCounts = (rows: readonly DscanRow[], infoOf: InfoOf) =>
  shipHulls(buildFleetBoard(rows, infoOf));
