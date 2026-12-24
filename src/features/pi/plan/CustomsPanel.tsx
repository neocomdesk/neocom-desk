import { useMemo, type RefObject } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Checkbox, Spinner } from '@/components/ui';
import { PlaceLink } from '@/features/entities';
import { cx } from '@/lib/cx';
import { ASSUMED_UNKNOWN_CUSTOMS } from '../colonyCustoms';
import { colonyScope } from '../colonyOwners';
import { customsRatePercent } from '../customsRate';
import { plannerColonies, type PlannerColonyRow } from '../goalPlannerModel';
import { PercentInput } from '../piControls';
import { PlanetImage } from '../PlanetImage';
import type { PlanAdviceInput } from '../planAdvice/types';
import { typeList } from '../piText';
import { writeColonyCustoms, writeSystemCustoms } from './customsWrite';
import type { PlanPage } from './planPage';
import { excludedText } from './planPageText';
import { Part } from './planParts';

type CustomsPage = Pick<PlanPage, 'characterId' | 'names'>;

function SystemRate({
  row,
  page,
  inputRef,
}: {
  row: PlannerColonyRow;
  page: CustomsPage;
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const { t } = useTranslation();
  const { characterId, names } = page;
  const { inherited, systemId } = row;
  const system = names.system(systemId);
  const assumed = customsRatePercent(ASSUMED_UNKNOWN_CUSTOMS);
  const write = (percent: number | null) => void writeSystemCustoms(characterId, systemId, percent);
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2 text-sm">
        <span className="min-w-0 flex-1">
          <Trans
            t={t}
            i18nKey="piPlan.page.customs.system"
            values={{ system }}
            components={{ place: <PlaceLink id={systemId}>{system}</PlaceLink> }}
          />
        </span>
        <PercentInput
          inputRef={inputRef}
          commitOn="blur"
          value={inherited.taxAssumed ? null : customsRatePercent(inherited.taxRate)}
          placeholder={inherited.taxAssumed ? String(assumed) : undefined}
          aria-label={t('piPlan.page.customs.systemLabel', { system })}
          onCommit={write}
          onClear={() => write(null)}
        />
        %
      </div>
      {inherited.taxAssumed && (
        <p className="text-xs text-warning">
          {t('piPlan.colonyCustomsAssumed', { percent: assumed })}
        </p>
      )}
    </div>
  );
}

export function CustomsPanel({
  input,
  disabled,
  onDisabledChange,
  page,
  firstRateRef,
}: {
  input: PlanAdviceInput | null;
  disabled: number[];
  onDisabledChange: (ids: number[]) => void;
  page: CustomsPage;
  firstRateRef: RefObject<HTMLInputElement | null>;
}) {
  const { t } = useTranslation();
  const { characterId, names } = page;
  const scope = colonyScope(input?.snapshot.owners, characterId);
  const rows = useMemo(
    () =>
      input
        ? plannerColonies(input.snapshot, { ...input.prefs, disabled: new Set(disabled) }).sort(
            (a, b) => names.planet(a.planetId).localeCompare(names.planet(b.planetId))
          )
        : null,
    [input, disabled, names]
  );
  if (!rows) return <Spinner showLabel label={t('common.loading')} />;
  const systems = [...new Map(rows.map((row) => [row.systemId, row])).values()];
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {systems.map((row, index) => (
          <SystemRate
            key={row.systemId}
            row={row}
            page={page}
            inputRef={index === 0 ? firstRateRef : undefined}
          />
        ))}
      </div>
      <Part heading={t('piPlan.page.customs.planets')}>
        <ul className="divide-y divide-line">
          {rows.map((row) => {
            const { planetId, excluded } = row;
            const off = disabled.includes(planetId);
            const { planet, character } = names.colony(planetId);
            const owner = scope.refOf(planetId);
            const write = (percent: number | null) =>
              void writeColonyCustoms(owner.characterId, owner.planetId, percent);
            return (
              <li key={planetId} className="flex items-center gap-3 py-2 text-sm">
                <label className="flex min-w-0 flex-1 items-center gap-3 touch:min-h-11">
                  <Checkbox
                    checked={!off && excluded === null}
                    disabled={excluded !== null}
                    onChange={() =>
                      onDisabledChange(
                        off ? disabled.filter((id) => id !== planetId) : [...disabled, planetId]
                      )
                    }
                  />
                  <PlanetImage type={row.planetType} size={24} />
                  <span className={cx('min-w-0', (off || excluded !== null) && 'text-text-dim')}>
                    {planet}{' '}
                    <span className="block text-xs text-text-dim">
                      {character && `${character} · `}
                      {excluded !== null
                        ? excludedText(t, excluded)
                        : off
                          ? t('piPlan.page.customs.off')
                          : typeList(names, row.colony?.current.productTypeIds ?? [])}
                    </span>
                  </span>
                </label>
                <PercentInput
                  commitOn="blur"
                  value={row.colonyOverridden ? customsRatePercent(row.taxRate) : null}
                  placeholder={String(customsRatePercent(row.inherited.taxRate))}
                  aria-label={t('piPlan.page.customs.planetLabel', {
                    planet: names.planet(planetId),
                  })}
                  onCommit={write}
                  onClear={() => write(null)}
                />
                %
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-text-dim">
          {systems.length === 1
            ? t('piPlan.page.customs.emptyOne', { system: names.system(systems[0].systemId) })
            : t('piPlan.page.customs.emptyMany')}
        </p>
      </Part>
    </div>
  );
}
