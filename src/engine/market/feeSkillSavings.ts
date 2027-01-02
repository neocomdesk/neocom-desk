import { brokerFeePct, MIN_BROKER_FEE_ISK, salesTaxPct } from '@/engine/industry/fees';
import { isNpcCorporationId } from '@/esi/entityIds';
import { DAY_MS } from '@/lib/age';
import { feeEntries, type FeeLine } from './tradingProfit';

const SECURE_COMMERCE_COMMISSION_ID = 1_000_132;
const SAVING_WINDOW_DAYS = 30;
const MAX_LEVEL = 5;

export interface FeeSkillSaving {
  skill: 'accounting' | 'brokerRelations';
  level: number;
  isk: number;
}

export interface FeeSkillLevels {
  accountingLevel: number;
  brokerRelationsLevel: number;
}

const shareSaved = (pct: (level: number) => number, level: number) =>
  (pct(level) - pct(level + 1)) / pct(level);

const isNpcStationFee = ({ second_party_id: payee }: FeeLine) =>
  payee !== undefined && payee !== SECURE_COMMERCE_COMMISSION_ID && isNpcCorporationId(payee);

export function feeSkillSavings(
  journal: readonly FeeLine[],
  levels: FeeSkillLevels,
  nowMs: number
): FeeSkillSaving[] {
  const fromMs = nowMs - SAVING_WINDOW_DAYS * DAY_MS;
  const savings: FeeSkillSaving[] = [];
  const add = (skill: FeeSkillSaving['skill'], level: number, isk: number) => {
    if (isk > 0) savings.push({ skill, level: level + 1, isk });
  };

  if (levels.accountingLevel < MAX_LEVEL) {
    const share = shareSaved(salesTaxPct, levels.accountingLevel);
    let isk = 0;
    for (const entry of feeEntries(journal, 'transaction_tax', fromMs, nowMs)) {
      isk += Math.abs(entry.amount) * share;
    }
    add('accounting', levels.accountingLevel, isk);
  }

  if (levels.brokerRelationsLevel < MAX_LEVEL) {
    const share = shareSaved((level) => brokerFeePct(level), levels.brokerRelationsLevel);
    let isk = 0;
    for (const entry of feeEntries(journal, 'brokers_fee', fromMs, nowMs)) {
      if (!isNpcStationFee(entry)) continue;
      const paid = Math.abs(entry.amount);
      isk += Math.max(0, Math.min(paid * share, paid - MIN_BROKER_FEE_ISK));
    }
    add('brokerRelations', levels.brokerRelationsLevel, isk);
  }

  return savings;
}
