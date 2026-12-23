export type DogmaEngineStatus = 'idle' | 'loading' | 'ready' | 'failed';

let status: DogmaEngineStatus = 'idle';
let downloadPct: number | null = null;
const listeners = new Set<() => void>();

export function dogmaEngineStatus(): DogmaEngineStatus {
  return status;
}

export function setDogmaEngineStatus(next: DogmaEngineStatus): void {
  if (status === next) return;
  status = next;
  downloadPct = null;
  notify();
}

export function dogmaEngineDownloadPct(): number | null {
  return downloadPct;
}

export function setDogmaEngineDownloadPct(next: number | null): void {
  if (downloadPct === next) return;
  downloadPct = next;
  notify();
}

function notify(): void {
  for (const listener of [...listeners]) listener();
}

export function subscribeDogmaEngineStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
