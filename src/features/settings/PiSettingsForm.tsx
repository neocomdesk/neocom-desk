import { useTranslation } from 'react-i18next';
import { HubField } from '@/features/market/HubMenu';
import { useSellHub } from '@/features/pi/sellHub';
import {
  Checkbox,
  Field,
  Fields,
  FilterChip,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { PI_CADENCE_DAYS, useCadence, type PiCadenceDays } from '@/features/pi/cadencePref';
import { useExpiringWindowHours, EXPIRING_WINDOW_HOUR_OPTIONS } from '@/features/pi/expiringWindow';
import {
  PI_BUY_TIERS,
  usePiSettings,
  withHaulBetweenPlanets,
  type PiBuyTier,
} from '@/features/pi/piSettings';
import { useGoalPlannerPrefs } from '@/features/pi/goalPlannerPrefs';
import { UnitsInput } from '@/features/pi/plan/UnitsInput';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { SegmentedRow, SettingsFormLoading, SettingsScopeHint } from './settingsFields';
import { useHydratedStore } from '@/lib/useHydratedStore';

const RAW_TYPE_LIMITS = [1, 2] as const;

export function PiSettingsForm({ showSellAt = false }: { showSellAt?: boolean }) {
  const { t } = useTranslation();
  const expiringHours = useExpiringWindowHours((state) => state.value);
  const setExpiringHours = useExpiringWindowHours((state) => state.setValue);
  const settings = usePiSettings((state) => state.value);
  const setSettings = usePiSettings((state) => state.setValue);
  const cadence = useCadence((state) => state.value);
  const setCadence = useCadence((state) => state.setValue);
  const expiringHydrated = useHydratedStore(useExpiringWindowHours);
  const settingsHydrated = useHydratedStore(usePiSettings);
  const sellHub = useSellHub();
  const cadenceHydrated = useHydratedStore(useCadence);

  const planner = useGoalPlannerPrefs((state) => state.value);
  const setPlanner = useGoalPlannerPrefs((state) => state.setValue);
  const plannerHydrated = useHydratedStore(useGoalPlannerPrefs);

  if (!expiringHydrated || !settingsHydrated || !cadenceHydrated || !plannerHydrated)
    return <SettingsFormLoading />;

  const toggleTier = (tier: PiBuyTier) =>
    void setSettings({
      ...settings,
      buyTiers: PI_BUY_TIERS.filter((each) =>
        each === tier ? !settings.buyTiers.includes(tier) : settings.buyTiers.includes(each)
      ),
    });
  const cadenceDays = (days: PiCadenceDays) => t('piShared.cadenceDays', { count: days });

  return (
    <div className="space-y-4">
      <Fields variant="form">
        {showSellAt && (
          <Field
            label={t('piPlan.strip.sellAt')}
            htmlFor="settings-pi-sell-at"
            note={t('settings.piSellAtHint')}
          >
            <HubField
              id="settings-pi-sell-at"
              area="pi"
              className="w-44"
              label={t('piPlan.strip.sellAt')}
              onPicked={(id, kind) =>
                kind === 'hub' ? sellHub.hubPicked(id) : sellHub.hubSwitched(id)
              }
              side="sell"
            />
          </Field>
        )}

        <SegmentedRow
          label={t('settings.piExpiringLabel')}
          hint={t('settings.piExpiringHint')}
          options={EXPIRING_WINDOW_HOUR_OPTIONS}
          selected={expiringHours}
          onSelect={(hours) => void setExpiringHours(hours)}
          labelFor={(hours) => t('settings.hours', { count: hours })}
        />

        <div className="col-span-full border-t border-line pt-3 [&+*]:border-t-0 [&+*]:pt-0">
          <SettingsScopeHint scope="device" />
        </div>

        <Field label={t('settings.piBuyTiersLabel')} note={t('settings.piBuyTiersHint')}>
          <div role="group" aria-label={t('settings.piBuyTiersLabel')} className="flex gap-2">
            {PI_BUY_TIERS.map((tier) => (
              <FilterChip
                key={tier}
                label={t('piPlan.tierChip', { tier })}
                selected={settings.buyTiers.includes(tier)}
                onToggle={() => toggleTier(tier)}
              />
            ))}
          </div>
        </Field>

        <Field
          label={t('settings.piRestartLabel')}
          htmlFor="settings-pi-restart"
          note={t('settings.piRestartHint')}
        >
          <CadenceSelect
            id="settings-pi-restart"
            value={cadence.restartDays}
            labelFor={cadenceDays}
            onChange={(restartDays) => void setCadence({ ...cadence, restartDays })}
          />
        </Field>
        <Field
          label={t('settings.piHaulLabel')}
          htmlFor="settings-pi-haul"
          note={t('settings.piHaulHint')}
        >
          <CadenceSelect
            id="settings-pi-haul"
            value={cadence.haulDays}
            labelFor={cadenceDays}
            onChange={(haulDays) => void setCadence({ ...cadence, haulDays })}
          />
        </Field>

        <Field label={t('piPlan.chains.title')} note={t('piPlan.chains.optInHint')}>
          <label
            className={cx(
              'flex w-fit cursor-pointer items-center gap-2 text-sm text-text',
              tappableRowClassName
            )}
          >
            <Checkbox
              checked={settings.haulBetweenPlanets === true}
              onChange={(e) => void setSettings(withHaulBetweenPlanets(settings, e.target.checked))}
            />
            {t('piPlan.chains.optIn')}
          </label>
        </Field>

        <SegmentedRow
          label={t('piPlan.maxP0Types')}
          hint={t('piPlan.maxP0TypesHint')}
          options={RAW_TYPE_LIMITS}
          selected={planner.maxP0Types}
          onSelect={(maxP0Types) => void setPlanner({ ...planner, maxP0Types })}
          labelFor={(limit) => t(limit === 1 ? 'piPlan.maxP0TypesOne' : 'piPlan.maxP0TypesTwo')}
        />
        <Field label={t('settings.piAssumedRateLabel')} note={t('piPlan.fallbackRate')}>
          <UnitsInput
            form
            label={t('settings.piAssumedRateLabel')}
            value={planner.fallbackRatePerHour}
            onCommit={(rate) => {
              if (rate > 0) void setPlanner({ ...planner, fallbackRatePerHour: rate });
            }}
          />
        </Field>
      </Fields>
    </div>
  );
}

function CadenceSelect({
  id,
  value,
  labelFor,
  onChange,
}: {
  id: string;
  value: PiCadenceDays;
  labelFor: (days: PiCadenceDays) => string;
  onChange: (days: PiCadenceDays) => void;
}) {
  return (
    <Select value={String(value)} onValueChange={(next) => onChange(Number(next) as PiCadenceDays)}>
      <SelectTrigger id={id} className="w-28">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PI_CADENCE_DAYS.map((days) => (
          <SelectItem key={days} value={String(days)}>
            {labelFor(days)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
