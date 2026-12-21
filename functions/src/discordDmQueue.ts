import type { Firestore, Transaction } from 'firebase-admin/firestore';
import type { LateNotice } from './corpTaxBookLateNotice.js';
import { isPlainRecord } from './guards.js';
import type { SrpClaimOutcome } from './srpOfficer.js';

export const DISCORD_DMS = 'discordDms';
export const DM_KINDS = ['lateNotice', 'srp'] as const;
export type DmKind = (typeof DM_KINDS)[number];
export type DmOff = Record<DmKind, boolean>;

export type DmMessage =
  | { kind: 'lateNotice'; final: boolean; corporationName: string | null; path: string }
  | {
      kind: 'srp';
      state: 'approved' | 'rejected' | 'paid';
      killmailId: number;
      amount: number | null;
    };

export interface QueuedDm {
  corporationId: number;
  characterIds: number[];
  message: DmMessage;
  createdAt: number;
}

export const dmRef = (db: Firestore, id: string) => db.collection(DISCORD_DMS).doc(id);

export const isDmKind = (value: unknown): value is DmKind =>
  typeof value === 'string' && (DM_KINDS as readonly string[]).includes(value);

export function dmOffOf(raw: unknown): DmOff {
  const off = isPlainRecord(raw) ? raw : {};
  return Object.fromEntries(DM_KINDS.map((kind) => [kind, off[kind] === true])) as DmOff;
}

export function queueLateNoticeDm(
  tx: Transaction,
  db: Firestore,
  corporationId: number,
  notice: Pick<LateNotice, 'id' | 'kind' | 'characterIds' | 'names'>,
  verifyPath: string,
  now: number
): void {
  const queued: QueuedDm = {
    corporationId,
    characterIds: [...notice.characterIds],
    message: {
      kind: 'lateNotice',
      final: notice.kind === 'final',
      corporationName: notice.names?.corporationName ?? null,
      path: verifyPath,
    },
    createdAt: now,
  };
  tx.create(dmRef(db, `${corporationId}_notice_${notice.id}`), queued);
}

const SRP_DM_ACTIONS: ReadonlySet<string> = new Set([
  'approveClaim',
  'rejectClaim',
  'markClaimPaid',
]);

export function queueSrpDm(
  tx: Transaction,
  db: Firestore,
  corporationId: number,
  action: string,
  outcome: SrpClaimOutcome,
  now: number
): void {
  if (!SRP_DM_ACTIONS.has(action) || outcome.characterId === null) return;
  if (outcome.state === 'pending') return;
  const queued: QueuedDm = {
    corporationId,
    characterIds: [outcome.characterId],
    message: {
      kind: 'srp',
      state: outcome.state,
      killmailId: outcome.killmailId,
      amount: outcome.amount,
    },
    createdAt: now,
  };
  tx.set(dmRef(db, `${corporationId}_srp_${outcome.killmailId}_${outcome.state}`), queued);
}
