import {
  notifyServerEvent,
  type FiresOf,
  type ServerEventNotifyDeps,
} from './serverEventNotify.js';
import type { ClaimFiledFire } from './serverEvents.js';

export type ClaimPushDeps = ServerEventNotifyDeps;

export function notifyClaimFiled(
  deps: ClaimPushDeps,
  firesOf: FiresOf<ClaimFiledFire>,
  meta: Record<string, unknown>
): Promise<void> {
  return notifyServerEvent('claimFiled', deps, firesOf, meta);
}
