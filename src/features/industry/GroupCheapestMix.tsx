import { useTranslation } from 'react-i18next';
import { Button, IskAmount, Panel, ValueList, ValueRow } from '@/components/ui';
import { iskToneClass } from '@/features/character/format';
import type { CheapestMix } from './groupCheapestMix';

export function GroupCheapestMix({ mix, onApply }: { mix: CheapestMix; onApply: () => void }) {
  const { t } = useTranslation();
  return (
    <Panel title={t('industry.groupMixTitle')}>
      <div className="space-y-2">
        <ValueList className="text-xs">
          <ValueRow
            label={
              mix.built === 0
                ? t('industry.groupMixBuyAll')
                : mix.bought === 0
                  ? t('industry.groupMixBuildAll')
                  : t('industry.groupMixPicks', { buy: mix.bought, build: mix.built })
            }
            value={
              <span className={iskToneClass(mix.saving)}>
                <IskAmount value={mix.saving} decimals={0} /> {t('industry.groupMixCheaper')}
              </span>
            }
          />
        </ValueList>
        <Button className="w-full" onClick={onApply}>
          {t('industry.groupMixApply')}
        </Button>
      </div>
    </Panel>
  );
}
