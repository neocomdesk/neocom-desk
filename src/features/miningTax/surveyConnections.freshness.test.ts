import { beforeEach, describe, expect, it, vi } from 'vitest';
import { markCurrent, resetCurrent } from '@/sync/freshness';
import { autoAssignFromSurveys, useSurveyConnections } from './surveyConnections';
import { REWRITE_COLLECTIONS } from './syncReadiness';

vi.mock('@/sync', () => ({ scheduleSync: vi.fn(), setSyncedSetting: vi.fn() }));
vi.mock('@/app/syncStatus', () => ({ isSyncConfigured: () => true }));

const reconcile = vi.hoisted(() => ({ reconcileAssignments: vi.fn(async () => {}) }));
vi.mock('./reconcile', () => reconcile);

const entry = { date: '2026-10-21', solarSystemId: 1, oreLines: [] };
vi.mock('./ledger', () => ({
  loadAllCharacterLedgers: vi.fn(async () =>
    [1, 2].map((characterId) => ({ characterId, entries: [{ ...entry, characterId }] }))
  ),
}));

beforeEach(() => {
  resetCurrent();
  vi.clearAllMocks();
  useSurveyConnections.setState({
    value: [
      {
        surveyId: 's1',
        characterId: 1,
        payeeId: 'p1',
        payeeName: 'Payee',
        taxPct: 10,
        systemId: 1,
        typeIds: [1],
        fromDate: '2026-10-21',
        untilMs: Date.now() + 60_000,
        expiresAt: Date.now() + 60_000,
        connectedAt: Date.now(),
      },
    ],
    hydrated: true,
  });
});

describe('autoAssignFromSurveys', () => {
  it('skips the ledger of a Character that is not current', async () => {
    markCurrent(1, REWRITE_COLLECTIONS);

    await autoAssignFromSurveys();

    expect(reconcile.reconcileAssignments).toHaveBeenCalledTimes(1);
    expect(reconcile.reconcileAssignments).toHaveBeenCalledWith(1, expect.anything());
  });
});
