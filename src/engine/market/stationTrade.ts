import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { brokerFeePct, salesTax, salesTaxPct } from '@/engine/industry/fees';
import { brokerFeeFor, type AppraisalNetFees } from './appraisal';
import { outbidPrice, roundPriceDown, roundPriceUp, undercutPrice } from './priceTick';

export const STATION_TRADE_ORDERS_PER_ITEM = 2;
export const STATION_TRADE_MAX_PRICE_RATIO = 10;

export interface StationTradeWeek {
  spanMinutes: number;
  sellUnits: number;
  sellIsk: number;
  buyUnits: number;
  buyIsk: number;
  reprices: number;
}

export interface StationTradeInput {
  bestSell: number | null;
  bestBuy: number | null;
  week: StationTradeWeek;
  fees: AppraisalNetFees;
  itemBudget: number | null;
}

export interface StationTradeFigures {
  buyAt: number;
  sellAt: number;
  maxBuy: number;
  profitPerUnit: number;
  marginPct: number;
  soldPerDay: number;
  boughtPerDay: number;
  repricesPerDay: number;
  unitsPerDay: number;
  profitPerDay: number;
}

export function stationTradeSlots(
  freeSlots: number,
  budget: number | null
): { items: number; itemBudget: number | null } {
  const items = Math.floor(freeSlots / STATION_TRADE_ORDERS_PER_ITEM);
  return { items, itemBudget: budget === null ? null : budget / Math.max(1, items) };
}

export function stationTradeRow({
  bestSell,
  bestBuy,
  week,
  fees,
  itemBudget,
}: StationTradeInput): StationTradeFigures | null {
  if (bestSell === null || bestBuy === null) return null;
  if (!(week.sellUnits > 0 && week.buyUnits > 0 && week.spanMinutes > 0)) return null;
  const undercut = undercutPrice(bestSell);
  const outbid = outbidPrice(bestBuy);
  const soldAt = roundPriceDown(week.sellIsk / week.sellUnits);
  const boughtAt = roundPriceUp(week.buyIsk / week.buyUnits);
  if (undercut === null || outbid === null || soldAt === null || boughtAt === null) return null;
  const sellAt = Math.min(undercut, soldAt);
  const buyAt = Math.max(outbid, boughtAt);
  if (sellAt > buyAt * STATION_TRADE_MAX_PRICE_RATIO) return null;

  const { accountingLevel, brokerRelationsLevel, standing } = fees;
  const { factionStanding, corpStanding, safetyTaxPct, feeDiscountFactor } = standing;
  const brokerRate =
    brokerFeePct(
      brokerRelationsLevel,
      factionStanding,
      corpStanding,
      safetyTaxPct,
      feeDiscountFactor
    ) / 100;
  const taxRate = salesTaxPct(accountingLevel, feeDiscountFactor) / 100;
  const netSell = sellAt * (1 - taxRate - brokerRate);
  const maxBuy = roundPriceDown(netSell / (1 + brokerRate));
  const profitPerUnit = netSell - buyAt * (1 + brokerRate);
  if (maxBuy === null || !(profitPerUnit > 0)) return null;

  const days = week.spanMinutes / (DAY_MS / MINUTE_MS);
  const soldPerDay = week.sellUnits / days;
  const boughtPerDay = week.buyUnits / days;
  const affordable = itemBudget === null ? Infinity : Math.floor(itemBudget / buyAt);
  if (affordable < 1) return null;
  const unitsPerDay = Math.min(soldPerDay, boughtPerDay, affordable);

  const orderUnits = Math.max(1, unitsPerDay);
  const sold = sellAt * orderUnits;
  const bought = buyAt * orderUnits;
  const orderProfit =
    sold -
    salesTax(sold, accountingLevel, feeDiscountFactor) -
    brokerFeeFor(sold, fees) -
    bought -
    brokerFeeFor(bought, fees);
  const profitPerDay = (orderProfit / orderUnits) * unitsPerDay;
  if (!(profitPerDay > 0)) return null;

  return {
    buyAt,
    sellAt,
    maxBuy,
    profitPerUnit,
    marginPct: (profitPerUnit / buyAt) * 100,
    soldPerDay,
    boughtPerDay,
    repricesPerDay: week.reprices / days,
    unitsPerDay,
    profitPerDay,
  };
}
