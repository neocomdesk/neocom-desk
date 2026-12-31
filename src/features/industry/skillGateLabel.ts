import type { SkillGateVerdict } from '@/engine/industry/skillGate';
import type { Translate } from '@/lib/translate';
import { romanLevel } from '@/engine/projection';

export function skillGateLabel(
  t: Translate,
  { shortfall }: Extract<SkillGateVerdict, { gated: true }>,
  nameForSkill: (typeID: number) => string
): string {
  return shortfall.length === 1
    ? t('industry.skillGateMarkerSingle', {
        skill: nameForSkill(shortfall[0]!.typeID),
        level: romanLevel(shortfall[0]!.needLevel),
      })
    : t('industry.skillGateMarkerMany', { count: shortfall.length });
}
