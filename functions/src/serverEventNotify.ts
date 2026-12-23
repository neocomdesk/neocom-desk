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
  ignoreQuietHours?: boolean;
}

export type FiresOf<Fire extends ServerEventFire> = (now: number) => Promise<readonly Fire[]>;

export type NotifyOutcome = 'done' | 'failed' | 'timed-out';

async function deliver<Fire extends ServerEventFire>(
  eventId: Fire['eventId'],
  deps: ServerEventNotifyDeps,
  push: PushSender,
  firesOf: FiresOf<Fire>,
  meta: Record<string, unknown>
): Promise<NotifyOutcome> {
  try {
    const now = deps.now();
    const fires = await firesOf(now);
    const results = await Promise.all(
      fires.map((fire) =>
        deliverServerEvent(deps.db, push, fire, now, deps.log, deps.ignoreQuietHours)
      )
    );
    return results.some(({ sent, failed }) => sent === 0 && failed > 0) ? 'failed' : 'done';
  } catch (err) {
    deps.log?.(`${eventId} push failed`, {
      ...meta,
      error: err instanceof Error ? err.name : 'unknown',
    });
    return 'failed';
  }
}

export async function notifyServerEvent<Fire extends ServerEventFire>(
  eventId: Fire['eventId'],
  deps: ServerEventNotifyDeps,
  firesOf: FiresOf<Fire>,
  meta: Record<string, unknown>
): Promise<NotifyOutcome> {
  if (!deps.push) return 'done';
  let outcome: NotifyOutcome = 'timed-out';
  const delivery = deliver(eventId, deps, deps.push, firesOf, meta).then((settled) => {
    outcome = settled;
  });
  const done = await finishedWithin(delivery, deps.notifyBudgetMs ?? NOTIFY_BUDGET_MS);
  if (!done) deps.log?.(`${eventId} push timed out`, meta);
  return outcome;
}
