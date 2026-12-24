import { useEffect, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import type { CorpGrantReturn } from './taxBook/syncGrant';

export function useReturnedGrant(
  stateKey: 'corpSyncGrant' | 'corpKillmailGrant',
  onReturn?: () => void
): [CorpGrantReturn | undefined, () => void] {
  const location = useLocation();
  const navigate = useNavigate();
  const returned = (location.state as Record<string, CorpGrantReturn | undefined> | null)?.[
    stateKey
  ];
  const [outcome, setOutcome] = useState(returned);
  const handled = useRef<typeof returned>(undefined);
  useEffect(() => {
    if (!returned || handled.current === returned) return;
    handled.current = returned;
    navigate(location.pathname + location.search, { replace: true, state: null });
    onReturn?.();
  }, [returned, navigate, location.pathname, location.search, onReturn]);
  return [outcome, () => setOutcome(undefined)];
}

export function returnedGrantText(
  t: TFunction,
  base: string,
  outcome: Exclude<CorpGrantReturn, { status: 'on' }>,
  nameOf: (characterId: number) => string
): string {
  if (outcome.status === 'mismatch') {
    return t(`${base}.mismatch`, {
      authorized: outcome.authorizedName,
      expected: nameOf(outcome.expectedCharacterId),
    });
  }
  if (outcome.status === 'cancelled') return t(`${base}.cancelled`);
  return t(`${base}.failed.${outcome.reason ?? 'generic'}`, {
    defaultValue: t(`${base}.failed.generic`),
  });
}
