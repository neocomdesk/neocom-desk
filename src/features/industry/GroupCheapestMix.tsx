import { useTranslation } from 'react-i18next';
import { Button, IskDelta, Panel, ValueList, ValueRow } from '@/components/ui';
import type { CheapestMix } from './groupCheapestMix';

export function GroupCheapestMix({ mix, onApply }: { mix: CheapestMix; onApply: () => void }) {
  const { t } = useTranslation();
  return (
    <Panel title={t('industry.groupMixTitle')}>
      <div className="space-y-2">
        <ValueList className="text-xs">
          <ValueRow
            label={t('industry.groupMixPicks', { buy: mix.bought, build: mix.built })}
            value={<IskDelta amount={mix.saving} decimals={0} />}
          />
        </ValueList>
        <Button className="w-full" onClick={onApply}>
          {t('industry.groupMixApply')}
        </Button>
      </div>
    </Panel>
  );
}
