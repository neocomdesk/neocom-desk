import { db } from '@/db';
import { reportUsage } from '@/lib/reportUsage';
import type { LoginOutcome, LoginSource } from './featureEvents';

const COUNTED_RETURN_KEY = 'neocom.loginReturnCounted';

async function hasNoCharacter(): Promise<boolean> {
  return (await db.characters.count()) === 0;
}

export function reportLoginStarted(source: LoginSource): void {
  void hasNoCharacter()
    .then((first) => reportUsage('login_started', { source, first }))
    .catch(() => undefined);
}

function claimReturn(attempt: string): boolean {
  try {
    if (sessionStorage.getItem(COUNTED_RETURN_KEY) === attempt) return false;
    sessionStorage.setItem(COUNTED_RETURN_KEY, attempt);
  } catch {}
  return true;
}

export function reportLoginReturned(attempt: string, outcome: LoginOutcome, first?: boolean): void {
  if (!claimReturn(attempt)) return;
  void Promise.resolve(first ?? hasNoCharacter())
    .then((isFirst) => reportUsage('login_returned', { outcome, first: isFirst }))
    .catch(() => undefined);
}
