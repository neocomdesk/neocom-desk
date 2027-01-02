import type { Firestore } from 'firebase-admin/firestore';
import type { SNAPSHOT_HUBS } from './marketOpenPrices.js';

export const DISCORD_MARKET_ALERTS = 'discordMarketAlerts';
export const MAX_ALERTS = 20;

interface AlertBase {
  id: string;
  channelId: string;
  typeId: number;
  name: string;
  hub: (typeof SNAPSHOT_HUBS)[number]['id'];
}

export type PriceAlert = AlertBase & {
  kind: 'price';
  direction: 'above' | 'below';
  targetPrice: number;
  met: boolean;
};
export type DailyAlert = AlertBase & { kind: 'daily' };
export type MarketAlert = PriceAlert | DailyAlert;

export interface ServerAlerts {
  applicationId: string;
  guildId: string;
  alerts: MarketAlert[];
  reported: Record<string, string>;
}

export interface ServerKey {
  applicationId: string;
  guildId: string;
}

const serverRef = (db: Firestore, { applicationId, guildId }: ServerKey) =>
  db.collection(DISCORD_MARKET_ALERTS).doc(`${applicationId}_${guildId}`);

export async function serverAlerts(db: Firestore, key: ServerKey): Promise<MarketAlert[]> {
  return ((await serverRef(db, key).get()).data() as ServerAlerts | undefined)?.alerts ?? [];
}

export async function allServerAlerts(db: Firestore): Promise<ServerAlerts[]> {
  const snapshot = await db.collection(DISCORD_MARKET_ALERTS).get();
  return snapshot.docs.map((doc) => doc.data() as ServerAlerts);
}

export async function changeServerAlerts<T>(
  db: Firestore,
  key: ServerKey,
  change: (current: ServerAlerts) => { result: T; next?: ServerAlerts }
): Promise<T> {
  const ref = serverRef(db, key);
  return db.runTransaction(async (tx) => {
    const current = ((await tx.get(ref)).data() as ServerAlerts | undefined) ?? {
      applicationId: key.applicationId,
      guildId: key.guildId,
      alerts: [],
      reported: {},
    };
    const { result, next } = change(current);
    if (next && next.alerts.length === 0) tx.delete(ref);
    else if (next) tx.set(ref, next);
    return result;
  });
}

const sameAlert = (a: MarketAlert, b: MarketAlert): boolean =>
  a.kind === b.kind &&
  a.channelId === b.channelId &&
  a.typeId === b.typeId &&
  a.hub === b.hub &&
  (a.kind !== 'price' ||
    (b.kind === 'price' && a.direction === b.direction && a.targetPrice === b.targetPrice));

export function addAlert(
  db: Firestore,
  key: ServerKey,
  alert: MarketAlert
): Promise<'added' | 'duplicate' | 'full'> {
  return changeServerAlerts(db, key, (current) => {
    if (current.alerts.some((other) => sameAlert(other, alert))) return { result: 'duplicate' };
    if (current.alerts.length >= MAX_ALERTS) return { result: 'full' };
    return { result: 'added', next: { ...current, alerts: [...current.alerts, alert] } };
  });
}

export function removeAlert(db: Firestore, key: ServerKey, id: string): Promise<boolean> {
  return changeServerAlerts(db, key, (current) => {
    const alerts = current.alerts.filter((alert) => alert.id !== id);
    return alerts.length === current.alerts.length
      ? { result: false }
      : { result: true, next: { ...current, alerts } };
  });
}
