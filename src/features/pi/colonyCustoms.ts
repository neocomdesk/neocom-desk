import {
  colonySpaceFor,
  customsRateSource,
  defaultCustomsRate,
  type CustomsRateSource,
} from './customsRate';
import type { PlanColonyAdvice } from './planAdviceModel';
import { customsRateFor, type CustomsOverrides } from './customsOverride';

export const ASSUMED_UNKNOWN_CUSTOMS = 0.1;

export interface ResolvedColonyCustoms {
  taxRate: number;
  taxSource: CustomsRateSource;
  taxOverridden: boolean;
  systemOverridden: boolean;
  colonyOverridden: boolean;
  inherited: { taxRate: number; taxAssumed: boolean };
  rateUnknown: boolean;
  taxAssumed: boolean;
}

export function resolveColonyCustoms(input: {
  planetId: number;
  systemId: number;
  security: number | null;
  skill: number | null;
  overrides: CustomsOverrides;
  colonyRates?: CustomsOverrides;
}): ResolvedColonyCustoms {
  const { planetId, systemId, security, skill, overrides } = input;
  const space = colonySpaceFor(security);
  const systemOverridden = overrides[systemId] !== undefined;
  const inheritedAssumed = space !== 'highsec' && !systemOverridden;
  const inherited = {
    taxRate: inheritedAssumed
      ? ASSUMED_UNKNOWN_CUSTOMS
      : customsRateFor(systemId, overrides, defaultCustomsRate(space, skill)),
    taxAssumed: inheritedAssumed,
  };
  const own = input.colonyRates?.[planetId];
  const colonyOverridden = own !== undefined;
  const rateUnknown = inheritedAssumed && !colonyOverridden;
  return {
    taxRate: own ?? inherited.taxRate,
    taxSource: customsRateSource(space, skill),
    taxOverridden: colonyOverridden || systemOverridden,
    systemOverridden,
    colonyOverridden,
    inherited,
    rateUnknown,
    taxAssumed: rateUnknown,
  };
}

export function assumedCustomsNames(
  colonies: readonly Pick<PlanColonyAdvice, 'taxAssumed' | 'name' | 'planetId'>[],
  fallback: (planetId: number) => string
): string[] {
  return colonies.filter((c) => c.taxAssumed).map((c) => c.name ?? fallback(c.planetId));
}
