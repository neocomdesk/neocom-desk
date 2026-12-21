import { isMailServerEvent, isNearbyServerEvent } from './serverEvents';

export const REACH_PATHS = ['open', 'timed', 'login', 'server'] as const;
export type ReachPath = (typeof REACH_PATHS)[number];

export function isReachPathList(raw: unknown): raw is ReachPath[] {
  return (
    Array.isArray(raw) && raw.every((item) => (REACH_PATHS as readonly unknown[]).includes(item))
  );
}

export function serverEventPath(eventId: string): ReachPath {
  return isMailServerEvent(eventId) || isNearbyServerEvent(eventId) ? 'login' : 'server';
}

export function withReachPath(
  off: readonly ReachPath[] | undefined,
  path: ReachPath,
  on: boolean
): ReachPath[] {
  const others = (off ?? []).filter((item) => item !== path);
  return on ? others : [...others, path];
}
