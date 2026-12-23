import type { Firestore } from 'firebase-admin/firestore';
import { finishedWithin } from './officerNotify.js';
import type { PushSender } from './projectionStore.js';
import { deliverServerEvent } from './serverEventStore.js';
import type { ServerEventFire } from './serverEvents.js';

const NOTIFY_BUDGET_MS = 3000;

export interface ServerEventNotifyDeps {
  db: Firestore;
  now: () => number;
  push?: PushSender;
  log?: (message: string, meta?: Record<string, unknown>) => void;
  notifyBudgetMs?: number;
}

export type FiresOf<Fire extends ServerEventFire> = (now: number) => Promise<readonly Fire[]>;

async function deliver<Fire extends ServerEventFire>(
  eventId: Fire['eventId'],
  deps: ServerEventNotifyDeps,
  push: PushSender,
  firesOf: FiresOf<Fire>,
  meta: Record<string, unknown>
): Promise<void> {
  try {
    const now = deps.now();
    const fires = await firesOf(now);
    await Promise.all(fires.map((fire) => deliverServerEvent(deps.db, push, fire, now, deps.log)));
  } catch (err) {
    deps.log?.(`${eventId} push failed`, {
      ...meta,
      error: err instanceof Error ? err.name : 'unknown',
    });
  }
}

export async function notifyServerEvent<Fire extends ServerEventFire>(
  eventId: Fire['eventId'],
  deps: ServerEventNotifyDeps,
  firesOf: FiresOf<Fire>,
  meta: Record<string, unknown>
): Promise<void> {
  if (!deps.push) return;
  const done = await finishedWithin(
    deliver(eventId, deps, deps.push, firesOf, meta),
    deps.notifyBudgetMs ?? NOTIFY_BUDGET_MS
  );
  if (!done) deps.log?.(`${eventId} push timed out`, meta);
}
