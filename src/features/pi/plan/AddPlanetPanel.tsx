import { useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Checkbox, Spinner } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { PlanetType } from '@/engine/pi/goalTypes';
import { securityBand, securityStatusColor, shownSecurity } from '@/engine/securityStatus';
import { PlaceLink } from '@/features/entities';
import { fixed1 } from '@/lib/fixedFormat';
import { defaultHighsecOnly, needsSkyhookNote } from '../findBestView';
import { Facts } from '../page/parts';
import { piProductHref } from '../piPlanLink';
import type { PlanAdvice } from '../planAdviceModel';
import { FINDER_MAX_JUMPS, useFinderOrigin, usePlanetFinder } from '../usePlanetFinder';
import { addPlanetView } from './bestToBuildView';
import { FinderOriginPicker } from './FinderOriginPicker';
import type { PlanPage } from './planPage';
import { givesUpText, perDayText } from './planPageText';
import { Art, Part } from './planParts';
import { productRowClassName } from './planStyles';

function Finder({
  type,
  originSystemId,
  originSecurity,
}: {
  type: PlanetType;
  originSystemId: number;
  originSecurity: number | null;
}) {
  const { t } = useTranslation();
  const [highsecOnly, setHighsecOnly] = useState(defaultHighsecOnly(originSecurity));
  const state = usePlanetFinder({ originSystemId, types: [type], highsecOnly });
  const systems = state.status === 'ready' ? state.systems : [];
  return (
    <div className="space-y-2">
      <label className="flex min-h-7 items-center gap-2 text-xs touch:min-h-11">
        <Checkbox
          checked={highsecOnly}
          onChange={(event) => setHighsecOnly(event.target.checked)}
        />
        {t('piPlan.find.highsecOnly')}
      </label>
      <div aria-live="polite" className="space-y-2">
        {state.status === 'loading' && (
          <Spinner size="sm" showLabel label={t('piPlan.page.add.looking')} className="text-xs" />
        )}
        {state.status === 'failed' && (
          <p className="text-xs text-text-dim">{t('piPlan.find.failed')}</p>
        )}
        {state.status === 'ready' && systems.length === 0 && (
          <p className="text-xs text-text-dim">
            {t('piPlan.page.add.noneNear', { count: FINDER_MAX_JUMPS })}
          </p>
        )}
        {systems.some((system) => needsSkyhookNote(system.security)) && (
          <p className="flex items-start gap-2 text-xs text-text-dim">
            <Icon.PiSkyhook aria-hidden="true" className="size-4 shrink-0" />
            {t('piPlan.find.nullsecNote')}
          </p>
        )}
        {systems.length > 0 && (
          <ul className="divide-y divide-line">
            {systems.map((system) => (
              <li key={system.systemId} className="flex items-baseline gap-3 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <PlaceLink
                    id={system.systemId}
                    className="inline-flex items-center touch:min-h-9"
                  >
                    {system.name ?? t('piPlan.find.system', { id: system.systemId })}
                  </PlaceLink>
                </span>
                <span className="text-xs text-text-dim">
                  {system.jumps === 0
                    ? t('piPlan.find.here')
                    : t('piPlan.find.jumps', { count: system.jumps })}
                </span>
                {system.security !== undefined && (
                  <span
                    className="w-7 text-right text-xs tabular-nums"
                    style={{ color: securityStatusColor(system.security) }}
                  >
                    {fixed1(shownSecurity(system.security))}
                    <span className="sr-only">
                      {' '}
                      {t(`piPlan.find.band.${securityBand(system.security)}`)}
                    </span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function AddPlanetPanel({
  type,
  advice,
  page,
}: {
  type: PlanetType;
  advice: PlanAdvice | null;
  page: PlanPage;
}) {
  const { t } = useTranslation();
  const { search } = useLocation();
  const { snapshot, characterId, names, priced } = page;
  const { pi, colonies } = snapshot;
  const origin = useFinderOrigin(
    characterId,
    colonies.map((colony) => colony.solar_system_id)
  );
  const view = useMemo(
    () => (advice ? addPlanetView({ advice, pi, colonies }) : null),
    [advice, pi, colonies]
  );
  const products = useMemo(() => {
    const earns = new Map(
      priced
        ? advice?.recipeRows
            .filter((row) => row.planetType === type && !row.needsCcLevel && row.iskPerDay > 0)
            .map((row) => [row.typeId, row.iskPerDay])
        : []
    );
    const unlocks = view?.rows.find((row) => row.planetType === type)?.unlocks ?? [];
    return unlocks
      .map((typeId) => ({ typeId, perDay: earns.get(typeId) ?? null }))
      .sort((a, b) => (b.perDay ?? 0) - (a.perDay ?? 0));
  }, [advice, view, type, priced]);
  return (
    <div className="space-y-4">
      {view && (
        <Facts
          facts={[
            {
              key: 'slots',
              label: t('piPlan.page.add.slots'),
              value: t('piPlan.page.add.slotsUsed', {
                used: view.slots.used,
                count: view.slots.allowed,
              }),
            },
            ...(view.slots.free === 0 && view.givesUp && priced
              ? [
                  {
                    key: 'give-up',
                    label: t('piPlan.page.add.giveUpFirst'),
                    value: givesUpText(t, view.givesUp, names),
                  },
                ]
              : []),
          ]}
        />
      )}
      {origin.status === 'unknown' && (
        <div className="space-y-2">
          <p className="text-xs text-text-dim">{t('piPlan.find.noOrigin')}</p>
          <FinderOriginPicker origin={origin} names={names} />
        </div>
      )}
      {origin.systemId !== null && (
        <Part
          heading={
            <Trans
              t={t}
              i18nKey="piPlan.page.add.nearest"
              values={{ system: origin.name ?? names.system(origin.systemId) }}
              components={{
                place: (
                  <PlaceLink id={origin.systemId}>
                    {origin.name ?? names.system(origin.systemId)}
                  </PlaceLink>
                ),
              }}
            />
          }
        >
          <FinderOriginPicker origin={origin} names={names} />
          <Finder
            key={`${type}-${origin.systemId}`}
            type={type}
            originSystemId={origin.systemId}
            originSecurity={origin.security}
          />
        </Part>
      )}
      {view && (
        <Part heading={t('piPlan.page.add.unlocks', { count: products.length })}>
          <ul>
            {products.map(({ typeId, perDay }) => (
              <li key={typeId}>
                <Link to={piProductHref(typeId, search)} className={productRowClassName}>
                  <Art typeId={typeId} size={24} />
                  <span className="min-w-0 flex-1 text-accent">{names.type(typeId)}</span>{' '}
                  {perDay !== null && (
                    <span className="text-xs text-text-dim tabular-nums">
                      {perDayText(t, perDay)}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </Part>
      )}
    </div>
  );
}
