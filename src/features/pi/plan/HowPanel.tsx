import { useMemo, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import * as Icon from '@/components/ui/icons';
import type { RecipeRank } from '@/engine/pi/planRecipes';
import { PlaceLink } from '@/features/entities';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useCadence } from '../cadencePref';
import { LoadMeter } from '../DirectiveRow';
import { buildHowTo, type HowTo } from '../findBestHowTo';
import { OwnTemplate } from '../OwnTemplate';
import { Facts } from '../page/parts';
import type { Translate } from '@/lib/translate';
import { PlanetImage } from '../PlanetImage';
import type { PlanAdvice } from '../planAdviceModel';
import { eitherType, planetList, planetTypeName, typeList, units } from '../piText';
import type { PlanPage } from './planPage';
import { isk } from './planPageText';
import { Art, Part } from './planParts';

function pinLines(how: HowTo, recipe: RecipeRank, page: PlanPage, t: Translate) {
  const { names } = page;
  const extractors = recipe.layout?.pins.extractorControlUnit ?? how.extractors.length;
  const lines: { key: string; icon: ReactNode; text: string }[] = [
    {
      key: 'pad',
      icon: <Icon.PiLaunchpad className="size-5" aria-hidden="true" />,
      text: t('piPlan.find.pinLaunchpad', { count: how.launchpads }),
    },
    ...(how.storage > 0
      ? [
          {
            key: 'storage',
            icon: <Icon.Container className="size-5" aria-hidden="true" />,
            text: t('piPlan.find.pinStorage', { count: how.storage }),
          },
        ]
      : []),
    ...how.extractors.map(({ typeId }) => ({
      key: `raw-${typeId}`,
      icon: <Art typeId={typeId} size={20} />,
      text: t('piPlan.page.how.extractor', {
        count: how.extractors.length === 1 ? extractors : 1,
        item: names.type(typeId),
      }),
    })),
  ];
  for (const { kind, count, makes } of how.factories) {
    const groups = count === makes.length ? makes.map((make) => [make]) : [makes];
    for (const group of groups) {
      lines.push({
        key: `${kind}-${group[0].typeId}`,
        icon: <Art typeId={group[0].typeId} size={20} />,
        text: t(`piPlan.page.how.${kind}`, {
          count: groups.length === 1 ? count : 1,
          items: typeList(
            names,
            group.map((make) => make.typeId)
          ),
        }),
      });
    }
  }
  return lines;
}

export function HowPanel({
  recipe,
  advice,
  page,
}: {
  recipe: RecipeRank;
  advice: PlanAdvice | null;
  page: PlanPage;
}) {
  const { t } = useTranslation();
  const { snapshot, characterId, names, hub, buybackPct, priced } = page;
  const restartDays = useCadence((state) => state.value.restartDays);
  useHydratedStore(useCadence);
  const how = useMemo(() => buildHowTo(recipe, snapshot.pi), [recipe, snapshot.pi]);
  const mine = snapshot.colonies
    .filter((colony) => recipe.hostTypes.includes(colony.planet_type))
    .map((colony) => colony.planet_id);
  if (!how) return <p className="text-sm text-text-dim">{t('piPlan.find.noLayout')}</p>;
  const types = eitherType(t, recipe.hostTypes);
  return (
    <div className="space-y-4">
      <Part heading={t('piPlan.page.how.usePlanet', { types })}>
        <p className="flex items-center gap-2 text-sm">
          <PlanetImage type={recipe.useType} size={28} />
          {mine.length > 0
            ? t('piPlan.page.how.youHave', { planets: planetList(names, mine) })
            : t('piPlan.page.how.anyPlanet', { types: planetTypeName(t, recipe.useType) })}
        </p>
      </Part>
      <Part heading={t('piPlan.page.how.build')}>
        <ul className="divide-y divide-line">
          {pinLines(how, recipe, page, t).map((line) => (
            <li key={line.key} className="flex items-center gap-2 py-1.5 text-sm">
              <span className="flex size-5 shrink-0 justify-center text-text-dim">{line.icon}</span>
              {line.text}
            </li>
          ))}
        </ul>
        {how.headsPerExtractor !== null && (
          <p className="text-xs text-text-dim">
            {t('piPlan.page.how.heads', { count: how.headsPerExtractor })}
          </p>
        )}
        {how.fit ? (
          <>
            <p className="text-xs text-text-dim">
              {t('piPlan.page.how.fits', { level: how.fit.level })}
            </p>
            <LoadMeter
              label={t('piPlan.find.cpu')}
              used={how.fit.used.cpu}
              budget={how.fit.budget.cpu}
            />
            <LoadMeter
              label={t('piPlan.find.power')}
              used={how.fit.used.powergrid}
              budget={how.fit.budget.powergrid}
            />
          </>
        ) : (
          <p className="text-xs text-text-dim">{t('piPlan.find.fitUnknown')}</p>
        )}
        {advice && (
          <OwnTemplate
            recipe={recipe}
            snapshot={snapshot}
            characterId={characterId}
            ccSkill={advice.rankingBasis.ccAssumed ? null : advice.rankingBasis.ccLevel}
          />
        )}
      </Part>
      <Part heading={t('piPlan.page.how.run')}>
        <Facts
          facts={[
            {
              key: 'restart',
              label: t('piPlan.page.fact.restart'),
              value: t('piPlan.page.how.every', { count: restartDays }),
            },
            {
              key: 'haul',
              label: t('piPlan.page.fact.haul'),
              value: (
                <>
                  <Trans
                    t={t}
                    i18nKey="piPlan.page.how.haulTo"
                    values={{ m3: units(how.m3PerWeek), hub: hub.systemName }}
                    components={{
                      place: <PlaceLink id={hub.systemId}>{hub.systemName}</PlaceLink>,
                    }}
                  />
                  {buybackPct !== null && (
                    <span className="block">
                      {t('piPlan.find.runBuyback', { pct: buybackPct })}
                    </span>
                  )}
                </>
              ),
            },
            ...(priced
              ? [
                  {
                    key: 'earns',
                    label: t('piPlan.page.fact.earns'),
                    value: t('piPlan.page.how.earns', { isk: isk(recipe.iskPerDay) }),
                  },
                ]
              : []),
          ]}
        />
      </Part>
    </div>
  );
}
