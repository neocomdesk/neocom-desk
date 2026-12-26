import { storedLocalOf } from '@/engine/pilotList/localDiff';
import { storedScanOf } from '@/engine/pilotList/scanCompare';
import { retagLastLocal, swapLastLocal, swapLastScan } from '../scanHistory';
import {
  onReportReset,
  useScanReport,
  type HalfKind,
  type LocalHalf,
  type ScanHalf,
} from './reportStore';
import { systemFromLocation, systemFromScan } from './resolveSystem';

const KEEP_LOCAL_PASTED_WITHIN_MS = 30_000;
const LOCATION_RECHECK_MS = 10_000;

const queues: Record<HalfKind, Promise<void>> = {
  local: Promise.resolve(),
  scan: Promise.resolve(),
};
const started = new Set<number>();
const rechecked = new Set<number>();
const timers = new Set<ReturnType<typeof setTimeout>>();

onReportReset(() => {
  for (const timer of timers) clearTimeout(timer);
  timers.clear();
  started.clear();
  rechecked.clear();
});

function enqueue(kind: HalfKind, job: () => Promise<unknown>): void {
  queues[kind] = queues[kind].then(job).then(
    () => undefined,
    () => undefined
  );
}

function retag(local: LocalHalf, systemId: number): void {
  useScanReport.getState().setSystem('local', local.id, { systemId, from: 'scan', near: null });
  enqueue('local', () => retagLastLocal(local.at, systemId));
}

function recheckLocation(localId: number, scanId: number, characterId: number | null): void {
  if (rechecked.has(localId)) return;
  rechecked.add(localId);
  const timer = setTimeout(() => {
    timers.delete(timer);
    void systemFromLocation(characterId, 0).then((fresh) => {
      const { local, scan, drop } = useScanReport.getState();
      if (local?.id !== localId || scan?.id !== scanId || !scan.system) return;
      if (fresh?.systemId === scan.system.systemId) retag(local, scan.system.systemId);
      else drop('scan', scan.id);
    });
  }, LOCATION_RECHECK_MS);
  timers.add(timer);
}

function reconcile(characterId: number | null): void {
  const { local, scan, drop } = useScanReport.getState();
  if (!local?.system || !scan?.system || local.system.systemId === scan.system.systemId) return;
  const newer: HalfKind = local.id > scan.id ? 'local' : 'scan';
  const locationAgainstProof = scan.system.from === 'scan' && local.system.from === 'location';
  if (locationAgainstProof && newer === 'local') {
    recheckLocation(local.id, scan.id, characterId);
  } else if (locationAgainstProof && scan.at - local.at <= KEEP_LOCAL_PASTED_WITHIN_MS) {
    retag(local, scan.system.systemId);
  } else if (newer === 'local') {
    drop('scan', scan.id);
  } else {
    drop('local', local.id);
  }
}

async function settleScan(half: ScanHalf, characterId: number | null): Promise<void> {
  const { id, at, paste } = half;
  const system =
    half.system === undefined
      ? ((await systemFromScan(paste.rows).catch(() => null)) ??
        (await systemFromLocation(characterId)))
      : half.system;
  useScanReport.getState().setSystem('scan', id, system);
  reconcile(characterId);
  const previous = await swapLastScan(storedScanOf(paste.rows, at, system?.systemId ?? null)).catch(
    () => null
  );
  useScanReport.getState().setPreviousScan(id, previous);
}

async function settleLocal(half: LocalHalf, characterId: number | null): Promise<void> {
  const { id, at, paste } = half;
  const system = half.system === undefined ? await systemFromLocation(characterId) : half.system;
  useScanReport.getState().setSystem('local', id, system);
  reconcile(characterId);
  const current = useScanReport.getState().local;
  const tagged = current?.id === id ? current.system : system;
  const previous = await swapLastLocal(
    storedLocalOf(paste.names, at, tagged?.systemId ?? null)
  ).catch(() => null);
  useScanReport.getState().setPreviousLocal(id, previous);
}

export function settleHalves(characterId: number | null): void {
  const { local, scan } = useScanReport.getState();
  if (scan !== null && scan.previous === undefined && !started.has(scan.id)) {
    started.add(scan.id);
    enqueue('scan', () => settleScan(scan, characterId));
  }
  if (local !== null && local.previous === undefined && !started.has(local.id)) {
    started.add(local.id);
    enqueue('local', () => settleLocal(local, characterId));
  }
}
