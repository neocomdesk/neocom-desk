import { inFleetNow } from './attendance';
import { opState } from './ops';
import type { FleetOp } from './types';
import { MINUTE_MS } from '@/lib/age';

type Entries = Pick<FleetOp, 'signUps' | 'waiting'>;

const FLEET_INVITE_LASTS_MS = 10 * MINUTE_MS;

export const inviteIsOpen = (invitedAt: number, now: number): boolean =>
  now - invitedAt < FLEET_INVITE_LASTS_MS;

export function withInvite<T extends Entries>(
  op: T,
  characterId: number,
  invitedAt: number
): Entries {
  const mark = <Row extends { characterId: number }>(rows: readonly Row[]) =>
    rows.map((row) => (row.characterId === characterId ? { ...row, invitedAt } : row));
  return { signUps: mark(op.signUps), waiting: mark(op.waiting) };
}

export function invitedAtOf(
  op: Entries & Pick<FleetOp, 'attendance'>,
  characterId: number
): number | null {
  const times = [...op.waiting, ...op.signUps]
    .filter((row) => row.characterId === characterId)
    .map((row) => row.invitedAt ?? 0);
  const invitedAt = Math.max(0, ...times);
  const spans = op.attendance.pilots.find((p) => p.characterId === characterId)?.spans ?? [];
  const cameSince = spans.some((span) => span.to > invitedAt);
  return invitedAt === 0 || cameSince ? null : invitedAt;
}

export interface OpenInvite {
  characterId: number;
  name: string;
  invitedAt: number;
}

export function openInvites(op: FleetOp, mine: ReadonlySet<number>, now: number): OpenInvite[] {
  if (opState(op, now) !== 'live') return [];
  const inFleet = new Set(inFleetNow(op.attendance));
  const names = new Map([...op.signUps, ...op.waiting].map((row) => [row.characterId, row.name]));
  return [...names].flatMap(([characterId, name]) => {
    const invitedAt = invitedAtOf(op, characterId);
    const open =
      mine.has(characterId) &&
      !inFleet.has(characterId) &&
      invitedAt !== null &&
      inviteIsOpen(invitedAt, now);
    return open ? [{ characterId, name, invitedAt }] : [];
  });
}
