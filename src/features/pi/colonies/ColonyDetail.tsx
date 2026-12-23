import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Button, RowMoreActions, TypeIcon, buttonClassName } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { PiData } from '@/sde/types';
import { LoadMeter } from '../DirectiveRow';
import { DetailColumn, DetailColumns, DetailItem } from '../page/parts';
import { piPlanColonyHref, piProductHref } from '../piPlanLink';
import { ColonySteps } from './ColonySteps';
import type { ColonyFacts, ColonyRowModel, ColonyStep } from './coloniesView';
import {
  ageLines,
  extractorStatus,
  factoryItems,
  fillText,
  forecastProblem,
  storageRoom,
  TONE_CLASS,
  type ColonyNames,
  type StatusText,
} from './colonyPageText';
import { CustomsOfficeStock } from './CustomsOfficeStock';

const art = (typeId: number) => <TypeIcon typeId={typeId} size={32} width={20} height={20} />;

const statusFigure = (status: StatusText): ReactNode =>
  status.text && <span className={TONE_CLASS[status.tone]}>{status.text}</span>;

function CommandCenterItem({ load }: { load: ColonyFacts['commandCenter'] }) {
  const { t } = useTranslation();
  const known = load.cpu !== null && load.power !== null;
  return (
    <>
      <DetailItem
        icon={<Icon.PiCommandCenter className="size-5" aria-hidden="true" />}
        text={t('piColonies.expanded.commandCenter')}
        detail={known ? undefined : t('piColonies.page.facts.loadUnknown')}
        figure={t('piColonies.page.facts.level', { level: load.ccLevel })}
      />
      {load.cpu !== null && load.power !== null && (
        <li className="space-y-1 pl-7">
          <LoadMeter label={t('piPlan.find.cpu')} used={load.cpu} budget={1} />
          <LoadMeter label={t('piPlan.find.power')} used={load.power} budget={1} />
          {load.linkLoadUnknown && (
            <p className="text-xs text-warning">{t('piColonies.expanded.linkLoadUnknown')}</p>
          )}
        </li>
      )}
    </>
  );
}

function ColonyFactColumns({
  row,
  nowMs,
  names,
}: {
  row: ColonyRowModel;
  nowMs: number;
  names: ColonyNames;
}) {
  const { t } = useTranslation();
  const { extractors, commandCenter } = row.facts;
  const factories = factoryItems(row, nowMs, names, t);
  const room = storageRoom(row.forecast, t);
  const fills =
    row.forecast.kind === 'lines'
      ? row.forecast.lines.flatMap((line) => (line.kind === 'fill' ? [line] : []))
      : [];
  return (
    <>
      <DetailColumn
        heading={t('piColonies.page.facts.extractors', { count: extractors.length || 2 })}
      >
        {extractors.length === 0 && (
          <p className="py-1 text-sm text-text-dim">{t('piColonies.noExtractors')}</p>
        )}
        <ul>
          {extractors.map((extractor) => {
            const { pinId, resourceTypeId } = extractor;
            const status = extractorStatus(extractor, nowMs, t);
            return (
              <DetailItem
                key={pinId}
                icon={
                  resourceTypeId === null ? (
                    <Icon.PiExtractor className="size-5" aria-hidden="true" />
                  ) : (
                    art(resourceTypeId)
                  )
                }
                text={resourceTypeId === null ? t('pi.unknownProduct') : names.type(resourceTypeId)}
                detail={status.detail}
                figure={statusFigure(status)}
              />
            );
          })}
        </ul>
      </DetailColumn>
      {factories.length > 0 && (
        <DetailColumn heading={t('piColonies.page.facts.factories')}>
          <ul>
            {factories.map(({ key, typeId, name, status }) => (
              <DetailItem
                key={key}
                icon={art(typeId)}
                text={name}
                detail={status?.detail}
                figure={status && statusFigure(status)}
              />
            ))}
          </ul>
        </DetailColumn>
      )}
      <DetailColumn heading={t('piColonies.page.storageAndLoad')}>
        <ul>
          {fills.map((line) => {
            const fill = fillText(line, nowMs, t);
            const Store = line.store === 'launchpad' ? Icon.PiLaunchpad : Icon.Container;
            return (
              <DetailItem
                key={line.pinId}
                icon={<Store className="size-5" aria-hidden="true" />}
                text={fill.name}
                detail={fill.detail}
                figure={statusFigure(fill)}
              />
            );
          })}
          {room && (
            <DetailItem
              icon={<Icon.Container className="size-5" aria-hidden="true" />}
              text={t('piColonies.forecast.storage')}
              detail={room}
            />
          )}
          <CommandCenterItem load={commandCenter} />
        </ul>
      </DetailColumn>
    </>
  );
}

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
  const loaded = !(row.forecast.kind === 'none' && row.forecast.reason === 'no-detail');
  const problem = forecastProblem(row.forecast, t);
  return (
    <div className="space-y-3">
      <DetailColumns>
        {row.steps.length > 0 && (
          <DetailColumn heading={t('piColonies.page.toDo')}>
            <ColonySteps row={row} nowMs={nowMs} names={names} onToggleStep={onToggleStep} />
          </DetailColumn>
        )}
        {loaded && <ColonyFactColumns row={row} nowMs={nowMs} names={names} />}
        <CustomsOfficeStock characterId={row.characterId} planetId={row.planetId} pi={pi} />
      </DetailColumns>
      {problem && <p className="text-xs text-warning">{problem}</p>}
      <div className="flex flex-wrap items-center gap-2">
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
        {loaded && (
          <span className="text-xs text-text-dim sm:ml-auto">
            {ageLines(row, nowMs, t).join(' · ')}
          </span>
        )}
      </div>
    </div>
  );
}
