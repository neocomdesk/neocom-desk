import { useTranslation } from 'react-i18next';
import { Tooltip } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { MakeOrBuy } from '@/engine/industry/makeOrBuy';
import type { SkillGateVerdict } from '@/engine/industry/skillGate';
import { formatIskCompact } from '@/lib/isk';
import { MakeOrBuyTooltip } from './MakeOrBuyMarker';
import { BUILD_GLYPH } from './makeOrBuyText';
import { SkillGateMarker } from './SkillGateMarker';
import { buildSavings } from './materialRow';
import { linkClassName, suggestionClassName } from './materialsTableStyle';
import type { MaterialTableRow } from './subBuildPlan';

export function SwapButton({
  material,
  name,
  kind,
  advice,
  skillGate,
  nameForCharacter,
  nameForSkill,
  compact = false,
  quiet = false,
  onClick,
}: {
  material: Pick<MaterialTableRow, 'typeID' | 'remainingQuantity'>;
  name: string;
  kind: 'build' | 'buy';
  advice: MakeOrBuy | undefined;
  skillGate?: SkillGateVerdict;
  nameForCharacter?: (characterId: number) => string;
  nameForSkill?: (typeID: number) => string;
  compact?: boolean;
  quiet?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const building = kind === 'build';
  const savings = building && !quiet ? buildSavings(material, advice) : null;
  const saves =
    savings === null ? null : t('industry.errands.saves', { amount: formatIskCompact(savings) });
  const tone = savings !== null ? 'build' : 'quiet';
  const action = t(building ? 'industry.errands.buildAction' : 'industry.errands.buyAction');
  const look = compact
    ? {
        label: action,
        ariaLabel: t('industry.errands.actionFor', { action, material: name }),
        className: suggestionClassName(tone),
        savings: savings !== null && (
          <>
            <span aria-hidden="true">+{formatIskCompact(savings)}</span>
            <span className="sr-only">{saves}</span>
          </>
        ),
      }
    : {
        label: t(building ? 'industry.errands.buildInstead' : 'industry.errands.buyInstead'),
        ariaLabel: t(building ? 'industry.buildHereFor' : 'industry.buyInsteadFor', {
          material: name,
        }),
        className: linkClassName(tone),
        savings: saves,
      };
  const Glyph = building ? BUILD_GLYPH[advice?.method ?? 'manufacturing'] : Icon.Buy;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      <Tooltip
        content={
          <MakeOrBuyTooltip advice={advice} remaining={material.remainingQuantity} action={kind} />
        }
      >
        <button
          type="button"
          data-swap-for={material.typeID}
          data-swap-kind={kind}
          aria-label={look.ariaLabel}
          className={look.className}
          onClick={onClick}
        >
          <Glyph size={Icon.ICON_SIZE.sm} aria-hidden="true" />
          {look.label}
        </button>
      </Tooltip>
      {savings !== null && (
        <span className="relative text-[0.6875rem] text-success tabular-nums">{look.savings}</span>
      )}
      {building && skillGate?.gated && nameForCharacter && nameForSkill && (
        <SkillGateMarker
          lockOnly
          verdict={skillGate}
          nameForSkill={nameForSkill}
          nameForCharacter={nameForCharacter}
        />
      )}
    </span>
  );
}
