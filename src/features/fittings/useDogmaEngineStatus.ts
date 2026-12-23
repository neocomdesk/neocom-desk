import { useSyncExternalStore } from 'react';
import { useOnline } from '@/stores/network';
import {
  dogmaEngineDownloadPct,
  dogmaEngineStatus,
  subscribeDogmaEngineStatus,
  type DogmaEngineStatus,
} from './dogmaEngineStatus';

export function useDogmaEngineStatus(): DogmaEngineStatus {
  return useSyncExternalStore(subscribeDogmaEngineStatus, dogmaEngineStatus, dogmaEngineStatus);
}

export function useDogmaEngineDownloadPct(): number | null {
  return useSyncExternalStore(
    subscribeDogmaEngineStatus,
    dogmaEngineDownloadPct,
    dogmaEngineDownloadPct
  );
}

export function useShipDataNeedsConnection(): boolean {
  const online = useOnline();
  const status = useDogmaEngineStatus();
  return !online && status === 'failed';
}
