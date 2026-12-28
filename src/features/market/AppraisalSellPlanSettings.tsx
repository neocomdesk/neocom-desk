import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Field,
  Fields,
  IskInput,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SegmentedControl,
  TextInput,
} from '@/components/ui';
import { fieldBaseClassName, tappableRowClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import type { MinListGain } from '@/engine/market/appraisalSellGroups';
import { parseLocalizedNumber } from '@/engine/numbers/parseLocalizedNumber';
import { formatPercent } from '@/features/refining/formatPercent';
import { HintedLabel, RefiningSetupFields } from '@/features/refining/RefiningSetupFields';
import { useReferenceSkillsMultiplier } from '@/features/refining/useReferenceSkillsMultiplier';
import { useRefiningSetup } from '@/features/refining/useRefiningSetup';
import { formatIsk, parseIskAmount } from '@/lib/isk';
import type { TradeHub } from '@/market/hubs';
import { HubField } from './HubMenu';
import type { OrderSlotsReadout } from './useAppraisalOrderSlots';

export interface SellPlanSettingsValue {
  hub: TradeHub;
  onHubPicked: () => void;
  minGain: MinListGain;
  onMinGainChange: (next: MinListGain) => void;
  freeSlots: number | null;
  slotsOverride: number | null;
  orderSlots: OrderSlotsReadout | null;
  onFreeSlotsChange: (next: number | null) => void;
}

function wholeNumber(text: string): number | null {
  const value = parseLocalizedNumber(text);
  return value !== null && Number.isInteger(value) && value >= 0 ? value : null;
}

function SettingsFields({
  hub,
  onHubPicked,
  refining,
  minGain,
  onMinGainChange,
  slotsOverride,
  orderSlots,
  onFreeSlotsChange,
}: SellPlanSettingsValue & { refining: ReturnType<typeof useRefiningSetup> }) {
  const { t } = useTranslation();
  const slotsId = useId();
  const [gainText, setGainText] = useState(minGain.value === 0 ? '' : String(minGain.value));
  const [slotsText, setSlotsText] = useState(slotsOverride === null ? '' : String(slotsOverride));

  function changeGain(text: string) {
    setGainText(text);
    const value =
      text.trim() === '' ? 0 : minGain.unit === 'isk' ? parseIskAmount(text) : Number(text);
    if (value !== null && Number.isFinite(value) && value >= 0) {
      onMinGainChange({ unit: minGain.unit, value });
    }
  }

  function changeSlots(text: string) {
    setSlotsText(text);
    if (text.trim() === '') onFreeSlotsChange(null);
    else {
      const value = wholeNumber(text);
      if (value !== null) onFreeSlotsChange(value);
    }
  }

  return (
    <Fields>
      <Field label={t('market.tradeHub')}>
        <HubField
          area="appraisal"
          shownHubId={hub.id}
          onPicked={onHubPicked}
          size="sm"
          label={t('market.tradeHub')}
        />
      </Field>
      <RefiningSetupFields refining={refining} hints="tooltip" />
      <Field
        label={
          <HintedLabel
            label={t('market.appraisal.sellPlan.minGainTitle')}
            hint={t('market.appraisal.sellPlan.minGainHelp')}
          />
        }
      >
        <SegmentedControl
          label={t('market.appraisal.sellPlan.minGainUnit')}
          size="sm"
          uppercase={false}
          options={[
            { value: 'isk', label: t('market.appraisal.sellPlan.unitIsk') },
            { value: 'pct', label: t('market.appraisal.sellPlan.unitPct') },
          ]}
          value={minGain.unit}
          onChange={(unit) => {
            setGainText('');
            onMinGainChange({ unit, value: 0 });
          }}
        />
        {minGain.unit === 'isk' ? (
          <IskInput
            size="sm"
            aria-label={t('market.appraisal.sellPlan.minGainIsk')}
            value={gainText}
            onChange={changeGain}
            className="w-20 text-right"
          />
        ) : (
          <TextInput
            size="sm"
            inputMode="decimal"
            aria-label={t('market.appraisal.sellPlan.minGainPct')}
            value={gainText}
            onChange={(e) => changeGain(e.target.value)}
            className="w-20 text-right"
          />
        )}
      </Field>
      <Field
        htmlFor={slotsId}
        label={
          <HintedLabel
            label={t('market.appraisal.sellPlan.slotsTitle')}
            hint={
              orderSlots === null
                ? t('market.appraisal.sellPlan.slotsHelpUnknown')
                : t('market.appraisal.sellPlan.slotsHelp', {
                    limit: orderSlots.limit,
                    open: orderSlots.open,
                  })
            }
          />
        }
      >
        <TextInput
          id={slotsId}
          size="sm"
          inputMode="numeric"
          value={slotsText}
          placeholder={orderSlots === null ? undefined : String(orderSlots.free)}
          onChange={(e) => changeSlots(e.target.value)}
          className="w-20 text-right"
        />
      </Field>
    </Fields>
  );
}

export function AppraisalSellPlanSettings(props: SellPlanSettingsValue) {
  const { t } = useTranslation();
  const { hub, minGain, freeSlots } = props;
  const refining = useRefiningSetup();
  const multiplier = useReferenceSkillsMultiplier();
  const { stationRate, taxRate } = refining.setup;
  const gain =
    minGain.value === 0
      ? t('market.appraisal.sellPlan.anyGain')
      : minGain.unit === 'isk'
        ? t('market.appraisal.sellPlan.minIsk', { amount: formatIsk(minGain.value) })
        : t('market.appraisal.sellPlan.minPct', { amount: minGain.value });
  const slots =
    freeSlots === null
      ? t('market.appraisal.sellPlan.slotsUnset')
      : t('market.appraisal.sellPlan.slotsCount', { count: freeSlots });
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={`${fieldBaseClassName} ${tappableRowClassName} flex items-center gap-2 px-2 py-1 text-left text-xs`}
        >
          <span>
            {t('market.appraisal.sellPlan.settingsSummary', {
              hub: hub.systemName,
              yield: formatPercent(stationRate * (multiplier ?? 1)),
              tax: formatPercent(taxRate),
              gain,
              slots,
            })}
          </span>
          <Icon.Expanded
            size={Icon.ICON_SIZE.sm}
            aria-hidden="true"
            className="shrink-0 text-text-dim"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={12}
        aria-label={t('market.appraisal.sellPlan.settingsLabel')}
        className="w-[min(23rem,calc(100vw-2.5rem))] p-2"
      >
        <SettingsFields {...props} refining={refining} />
      </PopoverContent>
    </Popover>
  );
}
