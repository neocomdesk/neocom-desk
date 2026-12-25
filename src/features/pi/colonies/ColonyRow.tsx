import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { MenuGroup, MenuItem, RowActionsMenu } from '@/components/ui';
import { CharacterAvatar } from '@/components/ui/CharacterAvatar';
import type { CharacterPlanet, CharacterPlanetDetail } from '@/esi/endpoints';
import { OpenInEveItemMenuItems, ShowInfoMenuItem } from '@/features/market/ItemContextMenu';
import { ViewInMarketMenuItem } from '@/features/market/ViewInMarketMenuItem';
import { cx } from '@/lib/cx';
import { useOpenAfterMenu } from '@/components/ui/useOpenAfterMenu';
import type { PiData } from '@/sde/types';
import { OpenRow } from '../page/parts';
import { PlanetImage } from '../PlanetImage';
import { ColonyDetail } from './ColonyDetail';
import type { ColonyRowModel, ColonyStep } from './coloniesView';
import { todoText, TONE_CLASS, whenText, worthText, type ColonyNames } from './colonyPageText';
import { colonyRowId, FIGURE_CELL, ROW_GRID, TODO_CELL, WHEN_CELL } from './colonyRowLayout';
import { hoursLabel } from './coloniesFormat';
import { HOUR_MS } from '@/lib/age';
import { useColonyTemplate } from './useColonyTemplate';

export interface ColonySource {
  planet: CharacterPlanet;
  detail: CharacterPlanetDetail | null;
  radiusKm: number | null;
}

export const ColonyRow = memo(function ColonyRow({
  row,
  source,
  pi,
  nowMs,
  names,
  open,
  showPilot,
  highlighted,
  onToggle,
  onToggleStep,
  onSwitch,
  onRichness,
}: {
  row: ColonyRowModel;
  source: ColonySource;
  pi: PiData | null;
  nowMs: number;
  names: ColonyNames;
  open: boolean;
  showPilot: boolean;
  highlighted: boolean;
  onToggle: (key: string) => void;
  onToggleStep: (step: ColonyStep) => void;
  onSwitch: (characterId: number) => void;
  onRichness: (planetId: number) => void;
}) {
  const { t } = useTranslation();
  const afterMenu = useOpenAfterMenu();
  const name = names.planet(row.planetId);
  const quiet = row.group === 'running';
  const lead = row.leadProductTypeId;
  const leadName = lead === null ? null : names.type(lead);
  const template = useColonyTemplate({ ...source, pi, productName: leadName });
  const when = whenText(row, nowMs, t);
  const todo = todoText(row.todo, names, t);
  const note =
    row.storageFirstAtMs === null
      ? null
      : t('piColonies.page.when.storageFirst', {
          span: hoursLabel((row.storageFirstAtMs - nowMs) / HOUR_MS),
        });

  const menu = (
    <>
      <MenuGroup id="primary">
        {row.own && (
          <MenuItem onSelect={() => afterMenu.run(() => onRichness(row.planetId))}>
            {t('piColonies.page.setRich')}
          </MenuItem>
        )}
        {lead !== null && leadName !== null && (
          <>
            <ViewInMarketMenuItem typeId={lead} />
            <ShowInfoMenuItem typeId={lead} itemName={leadName} />
          </>
        )}
      </MenuGroup>
      {template.menuGroup}
      {lead !== null && (
        <MenuGroup id="game">
          <OpenInEveItemMenuItems typeId={lead} />
        </MenuGroup>
      )}
    </>
  );

  return (
    <>
      <RowActionsMenu
        name={name}
        items={menu}
        linksKeepBrowserMenu
        onCloseAutoFocus={afterMenu.onCloseAutoFocus}
      >
        <div
          className={cx('border-t border-line first:border-t-0', highlighted && 'row-pulse')}
          data-row-key={row.own ? String(row.planetId) : undefined}
          data-colony-status={row.status}
        >
          <OpenRow
            id={colonyRowId(row.characterId, row.planetId)}
            open={open}
            onToggle={() => onToggle(row.key)}
            className={quiet ? 'min-h-10 py-1' : 'min-h-14 py-2'}
            detail={
              <ColonyDetail
                row={row}
                pi={pi}
                nowMs={nowMs}
                names={names}
                onToggleStep={onToggleStep}
                onSwitch={onSwitch}
              />
            }
          >
            {showPilot && (
              <CharacterAvatar characterId={row.characterId} size="sm" className="max-md:hidden" />
            )}
            <span className="flex w-10 shrink-0 justify-center">
              <PlanetImage type={row.planetType} size={quiet ? 24 : 40} />
            </span>
            <span className={ROW_GRID}>
              <span className="order-1 min-w-0">
                <span className="text-sm font-semibold text-accent">{name}</span>{' '}
                <span className="text-xs text-text-dim max-xl:block xl:ml-1">
                  {row.productTypeIds.map(names.type).join(', ')}
                </span>{' '}
                {showPilot && <span className="block text-xs">{names.pilot(row.characterId)}</span>}
              </span>{' '}
              <span className={cx(WHEN_CELL, TONE_CLASS[row.when.tone])}>
                {when.text} {when.at && <span className="text-text-dim">{`· ${when.at}`}</span>}
              </span>{' '}
              <span className={cx(TODO_CELL, todo ? 'text-sm text-text' : 'text-xs text-text-dim')}>
                {todo ?? note}
              </span>{' '}
              <span className={cx(FIGURE_CELL, 'text-success')}>
                {row.worth && worthText(row.worth, t)}
              </span>
            </span>
          </OpenRow>
        </div>
      </RowActionsMenu>
      {template.toast}
    </>
  );
});
