import { useCallback, useEffect, useRef, useState } from 'react';
import type { Camera } from '@/engine/starMap/camera';
import { SETTLE_MS } from './canvasKit';

type ReadRegion = () => number | null;

export function useSettledRegion(): [
  regionId: number | null,
  onFrame: (camera: Camera, read: ReadRegion) => void,
] {
  const [regionId, setRegionId] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const last = useRef<{ camera: Camera; read: ReadRegion } | null>(null);
  const onFrame = useCallback((camera: Camera, read: ReadRegion) => {
    if (last.current?.camera === camera && last.current.read === read) return;
    last.current = { camera, read };
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setRegionId(read()), SETTLE_MS);
  }, []);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      last.current = null;
    },
    []
  );
  return [regionId, onFrame];
}
