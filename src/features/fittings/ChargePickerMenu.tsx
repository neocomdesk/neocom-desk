import { useTranslation } from 'react-i18next';
import { MenuItem, MenuSeparator, MenuSub, MenuSubContent, MenuSubTrigger } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { TypeIconLabel } from '@/components/TypeIconLabel';
import { cx } from '@/lib/cx';
import { formatCompactNumber } from '@/lib/compactNumber';
import {
  chargeLabel,
  chargeShortName,
  groupByType,
  quickPicks,
  sortGroups,
  strictlyWorseThan,
  type ChargeChoice,
} from '@/engine/fittings/chargeChoice';
import type { FittingModule, FittingSlotKind } from '@/engine/fittings/types';
import type { FittingItemActions } from './fittingItemActions';
import { formatIskExact } from './chargeFormat';
import { useChargeChoices } from './useChargeChoices';

export function ChargePickerMenuItems({
  actions,
  module,
  at,
  fallback,
}: {
  actions: FittingItemActions;
  module: FittingModule;
  at: readonly { slot: FittingSlotKind; slotIndex: number }[];
  fallback: React.ReactNode;
}) {
  const { t } = useTranslation();
  const input = actions.chargePickerInput?.() ?? null;
  const { groups } = useChargeChoices({
    fitting: input?.fitting ?? null,
    context: input?.context ?? null,
    moduleResults: input?.moduleResults ?? null,
    moduleTypeId: module.typeId,
  });
  const group = groups?.[0];
  if (!group || !group.isWeapon) return <>{fallback}</>;

  const load = (c: ChargeChoice) =>
    actions.charges.load(c.typeId, { fromCargo: c.cargo > 0, only: at });
  const picks = quickPicks(group.choices, null);
  const types = groupByType(group.choices);
  const ladder = [
    ...sortGroups(
      types.filter((g) => g.tier === 'tech1'),
      'range',
      null
    ),
    ...types.filter((g) => g.tier === 'tech2'),
  ];
  const loaded = module.chargeTypeId;

  return (
    <>
      {picks &&
        (
          [
            ['maxDamage', picks.maxDamage],
            ['maxRange', picks.maxRange],
            ['bestValue', picks.bestValue],
          ] as const
        ).map(([key, choice]) =>
          choice ? (
            <MenuItem key={key} onSelect={() => load(choice)}>
              <span className="flex w-full min-w-0 items-baseline justify-between gap-4">
                <span>{t(`fittings.chargePicker.${key}`)}</span>
                <TypeIconLabel typeId={choice.typeId} className="text-[0.6875rem] text-text-dim">
                  <span className="block truncate">{chargeShortName(choice)}</span>
                </TypeIconLabel>
              </span>
            </MenuItem>
          ) : null
        )}
      <MenuSeparator />
      <div
        role="presentation"
        className="flex justify-between gap-4 px-2 py-1 text-[0.6875rem] text-text-dim"
      >
        <span>{t('fittings.chargePicker.ladderHint')}</span>
        <span>{t('fittings.chargePicker.dpsUnit')}</span>
      </div>
      {ladder.map((g) => {
        const rep = g.representative;
        const holds = g.choices.some((c) => c.typeId === loaded);
        return (
          <MenuSub key={g.baseTypeId}>
            <MenuSubTrigger>
              <span
                className={cx(
                  'flex w-full min-w-0 items-baseline justify-between gap-4',
                  holds && 'font-semibold'
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  {holds && (
                    <Icon.ChargeLoaded
                      size={Icon.ICON_SIZE.sm}
                      className="shrink-0"
                      aria-label={t('fittings.chargePicker.loadedLabel')}
                      role="img"
                    />
                  )}
                  <TypeIconLabel typeId={rep.typeId}>
                    <span className="block truncate">
                      {chargeLabel(g.name)}
                      {rep.falloff > 0 && (
                        <span className="ml-1.5 text-[0.6875rem] text-text-dim">
                          {t('fittings.chargePicker.km', {
                            km: Math.round((rep.optimal + rep.falloff) / 1000),
                          })}
                        </span>
                      )}
                    </span>
                  </TypeIconLabel>
                </span>
                <span className="tabular-nums">{Math.round(rep.dps)}</span>
              </span>
            </MenuSubTrigger>
            <MenuSubContent className="max-h-80 overflow-y-auto">
              {g.choices.map((c) => {
                const worse = strictlyWorseThan(c, group.choices);
                return (
                  <MenuItem
                    key={c.typeId}
                    aria-disabled={c.skillMissing || undefined}
                    onSelect={(event) => {
                      if (c.skillMissing) event.preventDefault();
                      else load(c);
                    }}
                    className={cx(
                      worse !== null && 'opacity-60',
                      'aria-disabled:cursor-not-allowed aria-disabled:opacity-40'
                    )}
                  >
                    <span className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-3">
                      <span
                        className={cx(
                          'flex min-w-0 items-center gap-1.5',
                          c.typeId === loaded && 'font-semibold'
                        )}
                      >
                        {c.typeId === loaded && (
                          <Icon.ChargeLoaded
                            size={Icon.ICON_SIZE.sm}
                            className="shrink-0"
                            aria-label={t('fittings.chargePicker.loadedLabel')}
                            role="img"
                          />
                        )}
                        <TypeIconLabel typeId={c.typeId}>
                          <span className="block truncate">
                            {c.tier === 'faction'
                              ? c.faction
                              : t(
                                  `fittings.chargePicker.${c.tier === 'tech2' ? 'tech2' : 'tech1'}`
                                )}
                            {c.cargo > 0 && (
                              <span className="ml-1.5 text-[0.6875rem] text-text-dim">
                                {t('fittings.chargePicker.inCargo', {
                                  count: formatCompactNumber(c.cargo),
                                })}
                              </span>
                            )}
                          </span>
                        </TypeIconLabel>
                      </span>
                      <span className="text-right text-[0.6875rem] text-text-dim tabular-nums">
                        {t('fittings.chargePicker.dps', { value: Math.round(c.dps) })}
                      </span>
                      <span className="text-right text-[0.6875rem] text-text-dim tabular-nums">
                        {c.skillMissing
                          ? t('fittings.chargePicker.skillTag')
                          : c.price === null
                            ? t('fittings.chargePicker.noPrice')
                            : t('fittings.chargePicker.isk', { isk: formatIskExact(c.price) })}
                      </span>
                    </span>
                  </MenuItem>
                );
              })}
            </MenuSubContent>
          </MenuSub>
        );
      })}
    </>
  );
}
