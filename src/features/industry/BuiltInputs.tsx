import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui/Checkbox';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import type { BuiltInputOffer } from '@/engine/industry/usedRuns';
import { cx } from '@/lib/cx';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';

export type BuiltInput = BuiltInputOffer & { name: string };

interface BuiltInputsProps {
  offers: readonly BuiltInput[];
  ticked: ReadonlyMap<number, BuiltInput>;
  onToggle: (offer: BuiltInput, use: boolean) => void;
}

export function BuiltInputs({ offers, ticked, onToggle }: BuiltInputsProps) {
  const { t } = useTranslation();
  if (offers.length === 0) return null;
  return (
    <fieldset className="space-y-1">
      <legend className={eyebrowClassName}>{t('industry.builtInputs')}</legend>
      {offers.map((offer) => (
        <label
          key={offer.typeID}
          className={cx(tappableRowClassName, 'flex cursor-pointer items-center gap-2 text-xs')}
        >
          <Checkbox
            checked={ticked.has(offer.typeID)}
            onChange={(event) => onToggle(offer, event.target.checked)}
          />
          <span className="min-w-0 flex-1">
            <span className="block">
              {formatCount(offer.quantity)} × {offer.name}
            </span>
            <span className="block text-[0.6875rem] text-text-dim">
              {t('industry.builtOffer', {
                available: formatCount(offer.available),
                unit: formatIsk(offer.cost / offer.quantity),
              })}
            </span>
          </span>
          <span className="tabular-nums text-text-dim">{formatIsk(offer.cost)}</span>
        </label>
      ))}
    </fieldset>
  );
}
