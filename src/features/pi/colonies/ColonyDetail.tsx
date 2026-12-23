import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Button, RowMoreActions, buttonClassName } from '@/components/ui';
import { Facts } from '../page/parts';
import { piPlanColonyHref, piProductHref } from '../piPlanLink';
import type { PiData } from '@/sde/types';
import { ColonyForecast } from './ColonyForecast';
import { ColonySteps } from './ColonySteps';
import type { ColonyRowModel, ColonyStep } from './coloniesView';
import {
  ageLines,
  commandCenterFact,
  extractorFact,
  factoriesFact,
  type ColonyNames,
} from './colonyPageText';
import { CustomsOfficeStock } from './CustomsOfficeStock';

export function ColonyDetail({
  row,
  pi,
  nowMs,
  names,
  onToggleStep,
  onSwitch,
}: {
  row: ColonyRowModel;
  pi: PiData | null;
  nowMs: number;
  names: ColonyNames;
  onToggleStep: (step: ColonyStep) => void;
  onSwitch: (characterId: number) => void;
}) {
  const { t } = useTranslation();
  const { search } = useLocation();
  const { extractors, factories, commandCenter } = row.facts;
  const loaded = !(row.forecast.kind === 'none' && row.forecast.reason === 'no-detail');
  return (
    <div className="space-y-3">
      <ColonySteps row={row} nowMs={nowMs} names={names} onToggleStep={onToggleStep} />
      <ColonyForecast forecast={row.forecast} nowMs={nowMs} names={names} />
      {loaded && (
        <Facts
          facts={[
            {
              key: 'extractors',
              label: t('piColonies.page.facts.extractors', { count: extractors?.count ?? 2 }),
              value: extractors
                ? extractorFact(extractors, nowMs, names, t)
                : t('piColonies.noExtractors'),
            },
            ...(factories.length > 0
              ? [
                  {
                    key: 'factories',
                    label: t('piColonies.page.facts.factories'),
                    value: factoriesFact(factories, names, t),
                  },
                ]
              : []),
            {
              key: 'command-center',
              label: t('piColonies.expanded.commandCenter'),
              value: commandCenterFact(commandCenter, t),
            },
          ]}
        />
      )}
      {loaded && commandCenter.linkLoadUnknown && commandCenter.cpu !== null && (
        <p className="text-xs text-warning">{t('piColonies.expanded.linkLoadUnknown')}</p>
      )}
      {loaded &&
        ageLines(row, nowMs, t).map((line) => (
          <p key={line} className="text-[0.6875rem] text-text-dim">
            {line}
          </p>
        ))}
      <CustomsOfficeStock characterId={row.characterId} planetId={row.planetId} pi={pi} />
      <span className="flex flex-wrap items-center gap-2">
        {row.own ? (
          <>
            <Link
              to={piPlanColonyHref(names.planet(row.planetId), row.planetId, search)}
              className={buttonClassName({ size: 'sm' })}
            >
              {t('piColonies.page.whatElse')}
            </Link>
            {row.leadProductTypeId !== null && (
              <Link
                to={piProductHref(row.leadProductTypeId, search)}
                className={buttonClassName({ size: 'sm' })}
              >
                {t('piColonies.page.howMade')}
              </Link>
            )}
          </>
        ) : (
          <Button size="sm" onClick={() => onSwitch(row.characterId)}>
            {t('pi.altColonies.switchTo', { name: names.pilot(row.characterId) })}
          </Button>
        )}
        <RowMoreActions variant="ghost" size="sm" />
      </span>
    </div>
  );
}
