import { useEffect, useMemo, useState } from 'react';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { loadViewerStandings } from '@/features/character/contactStandings';
import { isFriendly } from '@/engine/pilotList/grouping';
import type { KillSpace } from '@/engine/pilotList/killActivity';
import type { ReportPilot } from '@/engine/pilotList/localReport';
import { useNow } from '@/lib/useNow';
import { loadPilotList, type PilotListRow } from './pilotListData';
import { rowThreat, rowThreatRead } from './rowThreat';
import { orgMatesOf, useLocalThreatContext } from './localThreatContext';

export interface LocalRead {
  rows: PilotListRow[];
  failed: boolean;
  now: number;
  space: KillSpace | null;
  threatOf: (row: PilotListRow) => ReturnType<typeof rowThreat>;
  adjustedOf: (row: PilotListRow) => 'down' | 'up' | null;
}

export function useLocalRead(
  names: readonly string[] | null,
  space: KillSpace | null,
  { viewerStandings = true, revision = 0 }: { viewerStandings?: boolean; revision?: number } = {}
): LocalRead {
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  const characterId = viewerStandings ? activeCharacterId : null;
  const key = names === null || names.length === 0 ? '' : [revision, ...names].join('|');
  const [state, setState] = useState<{ key: string; rows: PilotListRow[]; failed: boolean }>({
    key: '',
    rows: [],
    failed: false,
  });
  const now = useNow();

  useEffect(() => {
    if (key === '') return;
    const controller = new AbortController();
    let frame = 0;
    let latest: PilotListRow[] = [];
    const onRows = (next: PilotListRow[]) => {
      latest = next;
      if (frame === 0) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          setState({ key, rows: latest, failed: false });
        });
      }
    };
    loadPilotList(key.split('|').slice(1), {
      signal: controller.signal,
      onRows,
      viewer: loadViewerStandings(characterId),
    }).catch(() => {
      if (!controller.signal.aborted) setState({ key, rows: [], failed: true });
    });
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
    };
  }, [key, characterId]);

  const rows = useMemo(() => (state.key === key ? state.rows : []), [state, key]);
  const orgMates = useMemo(() => orgMatesOf(rows.filter((row) => !row.notFound)), [rows]);
  const publishOrgMates = useLocalThreatContext((store) => store.set);
  useEffect(() => {
    publishOrgMates(orgMates, space);
    return () => publishOrgMates(new Map(), undefined);
  }, [orgMates, space, publishOrgMates]);

  const contextOf = (row: PilotListRow) => ({
    hereSpace: space,
    orgMatesHere: row.characterId === null ? null : (orgMates.get(row.characterId) ?? null),
  });

  return {
    rows,
    failed: state.key === key && state.failed,
    now,
    space,
    threatOf: (row) => rowThreat(row, now, contextOf(row)),
    adjustedOf: (row) => {
      const read = rowThreatRead(row, now, contextOf(row));
      if (read === null || read === 'pending' || read.shift === 0) return null;
      return read.shift < 0 ? 'down' : 'up';
    },
  };
}

export function reportPilots(read: LocalRead): ReportPilot[] {
  return read.rows
    .filter((row) => !row.notFound)
    .map((row) => {
      const threat = read.threatOf(row);
      const kills = row.kills.kind === 'ready' ? row.kills.kills : [];
      return {
        name: row.name,
        threat,
        checked: isFriendly(row) || (threat !== null && threat !== 'pending'),
        pending: row.kills.kind === 'loading' || threat === 'pending',
        corporationId: row.corporationId,
        corporationName: row.corporationName,
        allianceId: row.allianceId,
        allianceName: row.allianceName,
        lastKillMs: kills.length === 0 ? null : Math.max(...kills.map((kill) => kill.timeMs)),
        kills,
        byDay: row.kills.kind === 'ready' && row.kills.daily !== undefined,
      };
    });
}
