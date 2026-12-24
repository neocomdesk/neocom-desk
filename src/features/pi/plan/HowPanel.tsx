import { useMemo, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import * as Icon from '@/components/ui/icons';
import type { RecipeRank } from '@/engine/pi/planRecipes';
import { PlaceLink } from '@/features/entities';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useCadence } from '../cadencePref';
import { LoadMeter } from '../DirectiveRow';
import { buildHowTo, factoryGroups, type HowTo } from '../findBestHowTo';
import { OwnTemplate } from '../OwnTemplate';
import { DetailItem, Facts } from '../page/parts';
import type { Translate } from '@/lib/translate';
import { PlanetImage } from '../PlanetImage';
import type { PlanAdvice } from '../planAdviceModel';
import { eitherType, planetList, planetTypeName, typeList, units } from '../piText';
import type { PlanPage } from './planPage';
import { isk } from './planPageText';
import { Art, OnMapLink, Part } from './planParts';

function pinLines(how: HowTo, { names }: PlanPage, t: Translate) {
  const heads = how.headsPerExtractor;
  const lines: { key: string; icon: ReactNode; text: string; detail?: string }[] = [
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
    ...how.extractors.map(({ typeId, count }) => ({
      key: `raw-${typeId}`,
      icon: <Art typeId={typeId} size={20} />,
      text: t('piPlan.page.how.extractor', { count, item: names.type(typeId) }),
      detail:
        heads === null
          ? undefined
          : t(count === 1 ? 'piShared.heads' : 'piShared.headsEach', { count: heads }),
    })),
    ...factoryGroups(how.factories).map(({ kind, count, typeIds }) => ({
      key: `${kind}-${typeIds[0]}`,
      icon: <Art typeId={typeIds[0]} size={20} />,
      text: t(`piPlan.page.how.${kind}`, { count, items: typeList(names, typeIds) }),
    })),
  ];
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
          {pinLines(how, page, t).map(({ key, icon, text, detail }) => (
            <DetailItem key={key} icon={icon} text={text} detail={detail} />
          ))}
        </ul>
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
      <div className="border-t border-line pt-3">
        <OnMapLink typeId={recipe.typeId} />
      </div>
    </div>
  );
}
