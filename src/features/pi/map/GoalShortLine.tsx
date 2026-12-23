import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui';
import { type PiNames, planetList, units } from '../piText';
import type { GoalOffer, GoalShortfall } from './mapPageView';

export interface OfferChoice extends GoalOffer {
  onToggle: () => void;
}

export function GoalShortLine({
  shortfall,
  choices,
  partial,
  names,
}: {
  shortfall: GoalShortfall | null;
  choices: readonly OfferChoice[];
  partial: boolean;
  names: PiNames;
}) {
  const { t } = useTranslation();
  const short = shortfall
    ? t(partial ? 'piMap.page.shortUpTo' : 'piMap.page.short', {
        short: units(Math.ceil(shortfall.short - 1e-6)),
      })
    : null;
  const reason = shortfall?.reason;
  const why =
    reason?.kind === 'stopped'
      ? t('piMap.page.halted', { planets: planetList(names, shortfall!.stoppedPlanetIds) })
      : reason?.kind === 'no-room'
        ? t('piMap.page.noRoom', { planet: names.planet(reason.planetId) })
        : null;
  const offerText = ({ offer, second }: OfferChoice) => {
    const values = {
      name: names.type(offer.productTypeId),
      planet: names.planet(offer.planetId),
      units: units(offer.unitsPerDay),
    };
    return second
      ? t('piMap.page.offerSecond', values)
      : t('piMap.page.offerMore', { ...values, count: offer.factories });
  };
  const next = choices.find((choice) => !choice.planned);
  const planned = choices.filter((choice) => choice.planned);
  const inline = shortfall !== null && next !== undefined && reason?.kind !== 'stopped';
  const offered = [...planned, ...(shortfall !== null && next !== undefined ? [next] : [])];
  const text = [short, why].filter(Boolean).join(' ');

  return (
    <>
      {text && !inline && <p className="pt-2 text-sm text-warning">{text}</p>}
      {offered.map((choice) => (
        <label
          key={choice.offer.planetId}
          className="flex cursor-pointer items-start gap-2 pt-2 text-sm touch:min-h-9"
        >
          <Checkbox checked={choice.planned} onChange={choice.onToggle} />
          <span className={choice.planned ? undefined : 'text-warning'}>
            {inline && !choice.planned ? `${text} ${offerText(choice)}` : offerText(choice)}
          </span>
        </label>
      ))}
    </>
  );
}
