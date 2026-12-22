import { describe, expect, it } from 'vitest';
import { DAY_MS } from '@/lib/age';
import type { DetectedLossRow } from '@/features/corp/srpClaimTypes';
import { corpLosses } from './corpLossesModels';
import type { CorpLossesFeed } from './corpFeeds';
import type { BuildContext, FeedState, Feeds } from './types';

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;
const NOW = 100 * DAY_MS;
const ctx = { t, now: NOW, range: 30, activeCharacterId: 1 } as unknown as BuildContext;
const ok = <T>(data: T): FeedState<T> => ({ data, error: false, loading: false });

const loss = (
  id: number,
  daysAgo: number,
  over: Partial<DetectedLossRow> = {}
): DetectedLossRow => ({
  killmailId: id,
  hash: `h${id}`,
  victimCharacterId: 9000 + id,
  hullTypeId: 587,
  solarSystemId: 30000142,
  killedAt: NOW - daysAgo * DAY_MS,
  value: 1_000_000,
  ...over,
});

const feeds = (losses: DetectedLossRow[], over: Partial<CorpLossesFeed> = {}): Feeds => ({
  corpLosses: ok<CorpLossesFeed>({
    readable: true,
    needsReauth: false,
    fetchedAt: new Date(0),
    fromCache: false,
    losses,
    pilotNames: new Map(losses.map((l) => [l.victimCharacterId ?? 0, `Pilot ${l.killmailId}`])),
    typeNames: new Map([[587, 'Rifter']]),
    systemNames: new Map([[30000142, 'Jita']]),
    ...over,
  }),
});

describe('corpLosses builder', () => {
  it('counts the last 7 days, sums their ISK and lists only those; the latest is a note', () => {
    const v = corpLosses(
      feeds([loss(1, 1), loss(2, 3, { value: 4_000_000 }), loss(3, 20, { value: 9_000_000 })]),
      ctx
    );
    expect(v.number.value).toBe('2');
    expect(v.number.secondary?.text).toContain('"amount":"5,000,000 overview.isk"');
    expect(v.number.link).toEqual({
      label: 'overview.widgets.corpLosses.review',
      to: '/corp/srp/detected',
    });
    expect(v.table!.rows).toHaveLength(2);
    expect(v.number.notes?.[0]).toContain('"pilot":"Pilot 1"');
  });

  it('lists newest first, every row opens the detected losses tab, every column sorts', () => {
    const v = corpLosses(feeds([loss(1, 5), loss(2, 1), loss(3, 3)]), ctx);
    expect(v.table!.rows.map((r) => r.key)).toEqual(['2', '3', '1']);
    expect(v.table!.rows.every((r) => r.to === '/corp/srp/detected')).toBe(true);
    expect(v.table!.columns.every((c) => c.sortable === true && c.priority !== undefined)).toBe(
      true
    );
    expect(v.table!.rows[0].sort).toHaveLength(v.table!.columns.length);
  });

  it('shows a dash for an unknown value and a label for an unknown pilot', () => {
    const v = corpLosses(feeds([loss(1, 1, { value: null, victimCharacterId: null })]), ctx);
    const cells = v.table!.rows[0].cells;
    expect(cells[0]).toBe('overview.widgets.corpLosses.unknownPilot');
    expect(cells[3]).toBe('—');
    expect(v.table!.rows[0].sort?.[3]).toBe(0);
  });

  it('reports an empty state when nothing was detected this week', () => {
    const v = corpLosses(feeds([loss(1, 20)]), ctx);
    expect(v.number.value).toBe('0');
    expect(v.emptyMessage).toBe('overview.widgets.corpLosses.empty');
  });

  it('blanks while loading and asks for a permission when unreadable', () => {
    const loading = corpLosses(
      { corpLosses: { data: null, error: false, loading: true } } as unknown as Feeds,
      ctx
    );
    expect(loading.table).toBeUndefined();
    const unreadable = corpLosses(feeds([], { readable: false }), ctx);
    expect(unreadable.table).toBeUndefined();
  });
});
