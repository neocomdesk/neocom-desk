import type { HubActivityDay } from './hubOrderActivity.js';

export const HUB_FILL_HUB_IDS = ['jita', 'amarr', 'dodixie'] as const;
export const HUB_FILL_DAYS = 7;
export const MIN_DAY_SPAN_MINUTES = 720;

export type HubFillWeek = [
  sellUnits: number,
  sellIsk: number,
  buyUnits: number,
  buyIsk: number,
  reprices: number,
];

export interface HubFillRollup {
  stationId: number;
  from: string;
  to: string;
  spanMinutes: number;
  types: Record<number, HubFillWeek>;
}

export function buildHubFillRollup(
  stationId: number,
  newestFirst: readonly HubActivityDay[]
): HubFillRollup | null {
  const days = newestFirst
    .filter((day) => day.spanMinutes >= MIN_DAY_SPAN_MINUTES)
    .slice(0, HUB_FILL_DAYS);
  if (days.length < HUB_FILL_DAYS) return null;
  const totals = new Map<string, HubFillWeek>();
  for (const day of days) {
    for (const [typeId, [sell, buy]] of Object.entries(day.types)) {
      const [sellUnits, sellIsk, buyUnits, buyIsk, reprices] = totals.get(typeId) ?? [
        0, 0, 0, 0, 0,
      ];
      totals.set(typeId, [
        sellUnits + sell[0],
        sellIsk + sell[1],
        buyUnits + buy[0],
        buyIsk + buy[1],
        reprices + sell[3] + buy[3],
      ]);
    }
  }
  return {
    stationId,
    from: days[days.length - 1].day,
    to: days[0].day,
    spanMinutes: days.reduce((sum, day) => sum + day.spanMinutes, 0),
    types: Object.fromEntries(
      [...totals].filter(([, [sellUnits, , buyUnits]]) => sellUnits > 0 && buyUnits > 0)
    ),
  };
}
