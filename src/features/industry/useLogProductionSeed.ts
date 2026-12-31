import { useEffect, useRef, useState } from 'react';
import type { JobProductionSeed } from './logProductionFromJob';

export function useLogProductionSeed(
  pendingLogProduction: JobProductionSeed | null | undefined,
  pendingLogProductionKey: string | undefined
) {
  const [logRequest, setLogRequest] = useState(0);
  const [applied, setApplied] = useState<(JobProductionSeed & { request: number }) | null>(null);
  const appliedLogProductionKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!pendingLogProduction) return;
    if (appliedLogProductionKeyRef.current === pendingLogProductionKey) return;
    appliedLogProductionKeyRef.current = pendingLogProductionKey ?? null;
    const nextRequest = logRequest + 1;
    setApplied({ ...pendingLogProduction, request: nextRequest });
    setLogRequest(nextRequest);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `logRequest` deliberately omitted: reapplying is gated on `pendingLogProductionKey` changing, not on `logRequest` itself, which this effect also writes
  }, [pendingLogProduction, pendingLogProductionKey]);
  const jobLogSeed = applied?.request === logRequest ? applied : null;
  return { logRequest, setLogRequest, jobLogSeed };
}
