import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { opState } from '@/engine/fleets/ops';
import { pilotEft } from '@/engine/fleets/pilotFit';
import { matchReadiness } from '@/engine/fleets/readiness';
import type { FleetOpRecord } from '@/engine/fleets/sync';
import type { FleetOp, FleetSignUp } from '@/engine/fleets/types';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useFleetCatalog } from '../fleetFits';
import { reportReadiness } from '../fleetSync';
import { placeNameOf, readAssets, type AssetProblem } from './assetsForReadiness';

export interface OwnReadiness {
  ship: string;
  state: 'ready' | 'notReady' | 'unknown';
  problem: AssetProblem | 'fit' | null;
  placeName: string | null;
  assetsAt: number | null;
}

const shipKey = (s: FleetSignUp) => JSON.stringify([s.shipTypeId, s.fitId, s.eft]);

export function useOwnReadiness(
  op: FleetOp,
  mine: ReadonlySet<number>
): ReadonlyMap<number, OwnReadiness> | undefined {
  const { t } = useTranslation();
  const catalog = useFleetCatalog();
  const own = op.signUps.filter((s) => mine.has(s.characterId) && pilotEft(op, s) !== null);
  const key =
    catalog && own.length > 0
      ? JSON.stringify([op.id, own.map((s) => [s.characterId, shipKey(s), pilotEft(op, s)])])
      : null;

  const load = useCallback(async () => {
    const rows = await Promise.all(
      own.map(async (signUp): Promise<[number, OwnReadiness]> => {
        const unknown = (problem: OwnReadiness['problem']): [number, OwnReadiness] => [
          signUp.characterId,
          { ship: shipKey(signUp), state: 'unknown', problem, placeName: null, assetsAt: null },
        ];
        const fitting = catalog!.readWhole(pilotEft(op, signUp)!);
        if (!fitting) return unknown('fit');
        const read = await readAssets(signUp.characterId).catch(() => null);
        if (!read?.ok) return unknown(read?.problem ?? 'missing');
        const { ready, ship } = matchReadiness(fitting, read.assets);
        const placeName = ship
          ? await placeNameOf(signUp.characterId, ship.placeId, ship.placeType, t)
          : null;
        return [
          signUp.characterId,
          {
            ship: shipKey(signUp),
            state: ready ? 'ready' : 'notReady',
            problem: null,
            placeName,
            assetsAt: read.at,
          },
        ];
      })
    );
    return new Map(rows);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const { data } = useKeyedLoad(key, load);

  useEffect(() => {
    if (!data || op.audience.kind === 'private' || opState(op) === 'done') return;
    for (const signUp of (op as FleetOpRecord).server?.signUps ?? []) {
      const found = data.get(signUp.characterId);
      const local = op.signUps.find((s) => s.characterId === signUp.characterId);
      if (!found || !local || signUp.skills === null || found.state === 'unknown') continue;
      if (found.ship !== shipKey(signUp) || found.ship !== shipKey(local)) continue;
      const next = { ready: found.state === 'ready', assetsAt: found.assetsAt! };
      if (signUp.readiness?.ready === next.ready) continue;
      void reportReadiness(op.id, signUp, next);
    }
  }, [data, op]);

  return data;
}
