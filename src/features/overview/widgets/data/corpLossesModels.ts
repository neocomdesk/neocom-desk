import { DAY_MS } from '@/lib/age';
import { formatIsk } from '@/lib/isk';
import { formatNumber } from '@/lib/numberLocale';
import { ageText, blank, corpUnreadable, statusOf, UNKNOWN, type Builder } from './builderKit';
import type { TableRowModel } from './types';

const C = 'overview.widgets.corpLosses';
const LOSSES_PATH = '/corp/srp/detected';
const WEEK_MS = 7 * DAY_MS;

export const corpLosses: Builder = (feeds, { t, now }) => {
  const feed = feeds.corpLosses;
  const data = feed?.data ?? null;
  if (!data) return blank(LOSSES_PATH, statusOf(feed));
  if (!data.readable) return corpUnreadable(null, feed, data.needsReauth, t);

  const losses = [...data.losses].sort((a, b) => b.killedAt - a.killedAt);
  const week = losses.filter((l) => now - l.killedAt <= WEEK_MS);
  const lost = week.reduce((sum, l) => sum + (l.value ?? 0), 0);
  const lostText = `${formatIsk(lost)} ${t('overview.isk')}`;

  return {
    ...blank(LOSSES_PATH, statusOf(feed, { isEmpty: losses.length === 0 })),
    fetchedAt: data.fetchedAt,
    fromCache: data.fromCache,
    number: {
      value: formatNumber(week.length),
      unit: t(`${C}.unit`, { count: week.length }),
      secondary:
        lost > 0 ? { text: t(`${C}.lost`, { amount: lostText }), tone: 'caution' } : undefined,
      tone: 'clear',
      link: { label: t(`${C}.review`), to: LOSSES_PATH },
    },
    table: {
      columns: [
        {
          key: 'pilot',
          label: t(`${C}.col.pilot`),
          nameFloor: true,
          priority: 0,
          minWidth: 100,
          sortable: true,
        },
        {
          key: 'ship',
          label: t(`${C}.col.ship`),
          grow: true,
          priority: 3,
          minWidth: 80,
          sortable: true,
        },
        { key: 'system', label: t(`${C}.col.system`), priority: 4, minWidth: 70, sortable: true },
        {
          key: 'value',
          label: t(`${C}.col.value`),
          align: 'end',
          priority: 1,
          minWidth: 56,
          sortable: true,
        },
        {
          key: 'when',
          label: t(`${C}.col.when`),
          align: 'end',
          priority: 2,
          minWidth: 48,
          sortable: true,
        },
      ],
      fitWidth: true,
      rows: losses.map((l): TableRowModel => {
        const pilot =
          l.victimCharacterId === null
            ? t(`${C}.unknownPilot`)
            : (data.pilotNames.get(l.victimCharacterId) ?? UNKNOWN);
        const ship = data.typeNames.get(l.hullTypeId) ?? UNKNOWN;
        const system = data.systemNames.get(l.solarSystemId) ?? UNKNOWN;
        return {
          key: String(l.killmailId),
          cells: [
            pilot,
            ship,
            system,
            l.value === null
              ? UNKNOWN
              : { text: `${formatIsk(l.value)} ${t('overview.isk')}`, iskAmount: l.value },
            ageText(t, now, l.killedAt),
          ],
          sort: [pilot, ship, system, l.value ?? 0, l.killedAt],
          to: LOSSES_PATH,
        };
      }),
    },
    summary: t(`${C}.summary`, { count: week.length, amount: lostText }),
    emptyMessage: t(`${C}.empty`),
    emptyHint: t(`${C}.emptyHint`),
    emptyLinkLabel: t(`${C}.open`),
  };
};
