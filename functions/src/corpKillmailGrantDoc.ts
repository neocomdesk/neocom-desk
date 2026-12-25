import type { Firestore } from 'firebase-admin/firestore';
import { HOUR_MS } from './timeConstants.js';

export const CORP_KILLMAIL_GRANTS_COLLECTION = 'corpKillmailGrants';

export type KillmailStopReason =
  'role-lost' | 'left-corp' | 'token-revoked' | 'esi-refused' | 'grant-unreadable';

export interface KillmailCursor {
  high: number;
  low: number;
  skipped?: number[];
}

interface Holder {
  corporationId: number;
  characterId: number;
  characterName: string;
  enabledAt: number;
  lastReadAt?: number;
}

export interface ActiveKillmailGrant extends Holder {
  status: 'active';
  encryptedRefreshToken: string;
  clientId: string;
  lastRunAt: number;
  refused?: boolean;
  cursor?: KillmailCursor;
}

export interface StoppedKillmailGrant extends Holder {
  status: 'stopped';
  stoppedAt: number;
  stoppedReason: KillmailStopReason;
}

export type CorpKillmailGrantDoc = ActiveKillmailGrant | StoppedKillmailGrant;

export const killmailGrantRef = (db: Firestore, corporationId: number) =>
  db.collection(CORP_KILLMAIL_GRANTS_COLLECTION).doc(String(corporationId));

export async function killmailGrantOf(
  db: Firestore,
  corporationId: number
): Promise<CorpKillmailGrantDoc | undefined> {
  return (await killmailGrantRef(db, corporationId).get()).data() as
    CorpKillmailGrantDoc | undefined;
}

export const KILLMAIL_READS_LATE_MS = 3 * HOUR_MS;

export const killmailReadsLate = (grant: ActiveKillmailGrant, now: number): boolean =>
  now - (grant.lastReadAt ?? grant.enabledAt) > KILLMAIL_READS_LATE_MS;

export interface KillmailSourceState {
  status: 'off' | 'on' | 'stopped';
  canManage: boolean;
  characterId?: number;
  characterName?: string;
  lastReadAt?: number;
  late?: boolean;
  stoppedReason?: KillmailStopReason;
}

export function killmailSourceState(
  grant: CorpKillmailGrantDoc | undefined,
  canManage: boolean,
  now: number
): KillmailSourceState {
  if (!grant) return { status: 'off', canManage };
  return {
    status: grant.status === 'active' ? 'on' : 'stopped',
    canManage,
    characterId: grant.characterId,
    characterName: grant.characterName,
    ...(grant.lastReadAt === undefined ? {} : { lastReadAt: grant.lastReadAt }),
    ...(grant.status === 'stopped'
      ? { stoppedReason: grant.stoppedReason }
      : { late: killmailReadsLate(grant, now) }),
  };
}
