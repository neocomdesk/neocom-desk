import { useTranslation } from 'react-i18next';
import { Field, Fields, SegmentedControl, TextInput } from '@/components/ui';
import { useProfitBasis } from '@/features/industry/profitBasisSetting';
import { useAssumedMe, MIN_ASSUMED_ME, MAX_ASSUMED_ME } from '@/features/industry/assumedMe';
import { useAssumedTe, MIN_ASSUMED_TE, MAX_ASSUMED_TE } from '@/features/industry/assumedTe';
import { useHaulingSetting } from '@/features/industry/haulingSetting';
import { parsePositivePrice } from '@/features/industry/planInputParsers';
import { SourcingInput } from '@/features/industry/SourcingInput';
import { CheckboxField, SettingsFormLoading, settingsNumberClassName } from './settingsFields';
import { cx } from '@/lib/cx';
import { useHydratedStore } from '@/lib/useHydratedStore';

export function IndustrySettingsForm({ forRankings = false }: { forRankings?: boolean }) {
  const { t } = useTranslation();
  const assumedMe = useAssumedMe((state) => state.value);
  const setAssumedMe = useAssumedMe((state) => state.setValue);
  const assumedTe = useAssumedTe((state) => state.value);
  const setAssumedTe = useAssumedTe((state) => state.setValue);
  const profitBasis = useProfitBasis((state) => state.value);
  const setProfitBasis = useProfitBasis((state) => state.setValue);
  const hauling = useHaulingSetting((state) => state.value);
  const setHauling = useHaulingSetting((state) => state.setValue);
  const haulingRate = hauling.iskPerM3 || undefined;

  const assumedMeHydrated = useHydratedStore(useAssumedMe);
  const assumedTeHydrated = useHydratedStore(useAssumedTe);
  const profitBasisHydrated = useHydratedStore(useProfitBasis);
  const haulingHydrated = useHydratedStore(useHaulingSetting);
  const ready = assumedMeHydrated && assumedTeHydrated && profitBasisHydrated && haulingHydrated;

  if (!ready) return <SettingsFormLoading />;

  return (
    <div className="space-y-4">
      <Fields variant="form">
        <Field
          label={t('settings.assumedMeLabel')}
          htmlFor="settings-assumed-me"
          note={t('settings.assumedMeHint')}
        >
          <TextInput
            id="settings-assumed-me"
            type="number"
            min={MIN_ASSUMED_ME}
            max={MAX_ASSUMED_ME}
            step={1}
            value={assumedMe}
            onChange={(event) => {
              const parsed = Math.round(Number(event.target.value));
              if (!Number.isFinite(parsed)) return;
              void setAssumedMe(Math.min(MAX_ASSUMED_ME, Math.max(MIN_ASSUMED_ME, parsed)));
            }}
            className={settingsNumberClassName}
          />
        </Field>

        {!forRankings && (
          <>
            <Field
              label={t('settings.assumedTeLabel')}
              htmlFor="settings-assumed-te"
              note={t('settings.assumedTeHint')}
            >
              <TextInput
                id="settings-assumed-te"
                type="number"
                min={MIN_ASSUMED_TE}
                max={MAX_ASSUMED_TE}
                step={1}
                value={assumedTe}
                onChange={(event) => {
                  const parsed = Math.round(Number(event.target.value));
                  if (!Number.isFinite(parsed)) return;
                  void setAssumedTe(Math.min(MAX_ASSUMED_TE, Math.max(MIN_ASSUMED_TE, parsed)));
                }}
                className={settingsNumberClassName}
              />
            </Field>

            <Field
              label={t('settings.profitBasisLabel')}
              note={
                <>
                  {t('settings.profitBasisHint')} {t('settings.scope.device')}
                </>
              }
            >
              <SegmentedControl
                label={t('settings.profitBasisLabel')}
                uppercase={false}
                options={[
                  { value: 'sellValue', label: t('settings.profitBasisSellPrice') },
                  { value: 'free', label: t('settings.profitBasisFree') },
                ]}
                value={profitBasis}
                onChange={(value) => void setProfitBasis(value)}
              />
            </Field>
          </>
        )}

        <Field
          label={t('settings.haulingRateLabel')}
          htmlFor="settings-hauling-rate"
          note={t('settings.haulingRateHint')}
        >
          <SourcingInput
            id="settings-hauling-rate"
            value={haulingRate}
            label={t('settings.haulingRateLabel')}
            inputMode="decimal"
            widthClassName="w-28 sm:text-left!"
            size="md"
            parse={(raw) => parsePositivePrice(haulingRate, raw)}
            onCommit={(iskPerM3 = 0) => void setHauling({ ...hauling, iskPerM3 })}
          />
        </Field>
        <fieldset
          disabled={haulingRate === undefined}
          className={cx(
            'contents',
            haulingRate === undefined && '[&>div]:opacity-50 [&_input]:disabled:opacity-100'
          )}
        >
          <legend className="sr-only">{t('settings.haulingRateLabel')}</legend>
          <CheckboxField
            id="settings-hauling-product"
            label={t('settings.haulingProductLabel')}
            hint={t('settings.haulingProductHint')}
            checked={hauling.includeProduct}
            onChange={() =>
              void setHauling({ ...hauling, includeProduct: !hauling.includeProduct })
            }
          />
        </fieldset>
      </Fields>
    </div>
  );
}
