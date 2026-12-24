import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Panel } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { LoadFailedState } from '@/components/ui/LoadFailedState';
import { typeNameOr } from '@/lib/typeNameOr';
import { useHighlightParam } from '@/lib/useHighlightParam';
import { useScrollToRowKey } from '@/lib/useScrollToRowKey';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { AssumedCustomsNote } from '../AssumedCustomsNote';
import { assumedCustomsNames } from '../colonyCustoms';
import { EsiDidntAnswer } from '../EsiDidntAnswer';
import { hrefWithoutPiPlanet, parsePiPlanet } from '../piPlanLink';
import { PricesUnavailable } from '../PricesUnavailable';
import type { RosterCharacter } from '../roster';
import { AltNotes } from './AltNotes';
import { ColoniesEmpty } from './ColoniesEmpty';
import { ColoniesHeadline } from './ColoniesHeadline';
import type { Snapshot } from './coloniesSnapshot';
import type { ColonyGroup } from './coloniesView';
import type { ColonyNames } from './colonyPageText';
import { ColonyRichnessPanel } from './ColonyRichnessPanel';
import { ColonyRow, type ColonySource } from './ColonyRow';
import { colonyRowId } from './colonyRowLayout';
import { ExtractorAlertOffer } from './ExtractorAlertOffer';
import { SupplyRunPanel } from './SupplyRunPanel';
import type { ColoniesModel } from './useColoniesModel';

interface ColoniesTabProps {
  characterId: number;
  snapshot: Snapshot | null;
  model: ColoniesModel;
  allCharacters: boolean;
  loading: boolean;
  error: unknown;
  linkedColonyId: number | null;
  onClearLinkedColony: () => void;
  onRetry: () => void;
}

const GROUP_TITLE: Record<ColonyGroup, string> = {
  now: 'piColonies.page.group.now',
  worth: 'piColonies.page.group.worth',
  running: 'piColonies.page.group.running',
};

function useColonyNames(model: ColoniesModel, characterId: number): ColonyNames {
  const { t } = useTranslation();
  const { planetNames, productNames, pinTypeNames, activeCharacterName, altGroups } = model;
  return useMemo(() => {
    const pilots = new Map(altGroups.map((group) => [group.characterId, group.characterName]));
    pilots.set(characterId, activeCharacterName);
    return {
      planet: (id) => planetNames.get(id) ?? t('pi.planetLabel', { id }),
      type: (id) => typeNameOr(t, productNames.get(id) ?? pinTypeNames.get(id), id),
      pilot: (id) => pilots.get(id) ?? t('pi.characterLabel', { id }),
    };
  }, [t, planetNames, productNames, pinTypeNames, activeCharacterName, altGroups, characterId]);
}

function notRefreshedOwners({
  roster,
  rosterRefresh,
}: Pick<Snapshot, 'roster' | 'rosterRefresh'>): RosterCharacter[] {
  if (!rosterRefresh) return [];
  const names = new Map(
    roster.colonies.map(({ characterId, characterName }) => [characterId, characterName])
  );
  return [...names]
    .filter(([characterId]) => !rosterRefresh.live.has(characterId))
    .map(([characterId, name]) => ({ characterId, name }));
}

function useColonySources(model: ColoniesModel): ReadonlyMap<string, ColonySource> {
  const { ownRows, planets, details, altGroups } = model;
  return useMemo(() => {
    const planetById = new Map(planets.map((planet) => [planet.planet_id, planet]));
    return new Map<string, ColonySource>([
      ...ownRows.map(
        (row) =>
          [
            row.key,
            {
              planet: planetById.get(row.planetId)!,
              detail: details.get(row.planetId)?.cached?.data ?? null,
              radiusKm: row.radiusKm,
            },
          ] as const
      ),
      ...altGroups.flatMap((group) =>
        group.colonies.map(
          ({ row, planet, detail }) =>
            [row.key, { planet, detail, radiusKm: row.radiusKm }] as const
        )
      ),
    ]);
  }, [ownRows, planets, details, altGroups]);
}

function useOpenRow(
  characterId: number,
  linkedColonyId: number | null,
  highlightedId: number | null,
  onClearLinkedColony: () => void
) {
  const keyOf = (planetId: number | null) =>
    planetId === null ? null : `${characterId}:${planetId}`;
  const [chosen, setChosen] = useState(() => keyOf(highlightedId));
  const linkedKey = keyOf(linkedColonyId);
  const openKey = linkedKey ?? chosen;
  const latest = useRef({ openKey, linkedKey, onClearLinkedColony });
  useEffect(() => {
    latest.current = { openKey, linkedKey, onClearLinkedColony };
  });
  const toggle = useCallback((key: string) => {
    const now = latest.current;
    setChosen(now.openKey === key ? null : key);
    if (now.linkedKey !== null) now.onClearLinkedColony();
  }, []);
  return { openKey, toggle };
}

function useFocusLinkedColony(rowId: string | null, groups: unknown) {
  const focused = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (rowId === null) return;
    const trigger = document.getElementById(rowId)?.querySelector('button');
    if (!trigger || trigger === focused.current) return;
    if (focused.current && document.activeElement !== document.body) return;
    focused.current = trigger;
    trigger.scrollIntoView?.({ block: 'center' });
    trigger.focus({ preventScroll: true });
  }, [rowId, groups]);
}

function useRichnessPlanet(ownPlanetIds: readonly number[] | null) {
  const location = useLocation();
  const navigate = useNavigate();
  const [chosen, setChosen] = useState<number | null>(null);
  const linked = parsePiPlanet(location.search);
  const unknown = linked !== null && ownPlanetIds !== null && !ownPlanetIds.includes(linked);
  useEffect(() => {
    if (unknown) navigate(hrefWithoutPiPlanet(location), { replace: true, state: location.state });
  }, [unknown, location, navigate]);
  return {
    planetId: chosen ?? linked,
    open: setChosen,
    close: () => {
      setChosen(null);
      if (linked !== null) {
        navigate(hrefWithoutPiPlanet(location), { replace: true, state: location.state });
      }
    },
  };
}

export function ColoniesTab({
  characterId,
  snapshot: data,
  model,
  allCharacters,
  loading,
  error,
  linkedColonyId,
  onClearLinkedColony,
  onRetry,
}: ColoniesTabProps) {
  const { t } = useTranslation();
  const setActiveCharacter = useActiveCharacter((state) => state.setActiveCharacter);
  const { view, nowMs, pi, roster, planAdvice, advice } = model;

  const names = useColonyNames(model, characterId);
  const sources = useColonySources(model);
  const highlightedId = useHighlightParam();
  const { openKey, toggle } = useOpenRow(
    characterId,
    linkedColonyId,
    highlightedId,
    onClearLinkedColony
  );
  const listRef = useRef<HTMLDivElement>(null);
  useScrollToRowKey(listRef, highlightedId, advice ?? data);
  useFocusLinkedColony(
    linkedColonyId === null ? null : colonyRowId(characterId, linkedColonyId),
    view.groups
  );
  const switchTo = useCallback((id: number) => void setActiveCharacter(id), [setActiveCharacter]);
  const richness = useRichnessPlanet(
    useMemo(
      () => (loading || !data ? null : model.planets.map((planet) => planet.planet_id)),
      [loading, data, model.planets]
    )
  );
  const richPlanet = model.planets.find((planet) => planet.planet_id === richness.planetId);

  if (loading && !data) return null;

  const hasAlts =
    roster.colonies.length +
      roster.skipped.length +
      roster.notLoaded.length +
      roster.noColonies.length >
    0;
  const failed = !!error || data?.planetsFetchFailed === true;
  if (model.ownRows.length === 0 && !hasAlts) {
    if (error) {
      return <LoadFailedState onRetry={onRetry} />;
    }
    return failed ? <EsiDidntAnswer onRetry={onRetry} /> : <ColoniesEmpty snapshot={data} />;
  }

  const unread = [
    ...(model.planetsResult ? [] : [model.activeCharacterName]),
    ...(allCharacters ? [...roster.notLoaded, ...roster.skipped].map(({ name }) => name) : []),
  ];
  const group = (id: ColonyGroup) => {
    const rows = view.groups.find((each) => each.id === id)?.rows ?? [];
    if (rows.length === 0) return null;
    return (
      <Panel title={t(GROUP_TITLE[id])} meta={rows.length} padded={false}>
        {rows.map((row) => (
          <ColonyRow
            key={row.key}
            row={row}
            source={sources.get(row.key)!}
            pi={pi}
            nowMs={nowMs}
            names={names}
            open={openKey === row.key}
            showPilot={model.includeAlts}
            highlighted={row.own && row.planetId === highlightedId}
            onToggle={toggle}
            onToggleStep={model.toggleStep}
            onSwitch={switchTo}
            onRichness={richness.open}
          />
        ))}
      </Panel>
    );
  };

  return (
    <div ref={listRef} className="space-y-3">
      {!!error && <LoadFailedState onRetry={onRetry} />}
      {data?.planetsFetchFailed && <EsiDidntAnswer onRetry={onRetry} />}
      {planAdvice.pricesFailed && <PricesUnavailable />}
      <ColoniesHeadline
        view={view}
        nowMs={nowMs}
        hasColonies={model.ownRows.length > 0 || model.includeAlts}
      />
      {(planAdvice.adviceFailed || planAdvice.failed) && !planAdvice.pricesFailed && (
        <InlineError>{t('piColonies.page.adviceFailed')}</InlineError>
      )}
      {group('now')}
      {group('worth')}
      {view.supply && (
        <SupplyRunPanel
          run={view.supply}
          nowMs={nowMs}
          names={names}
          unread={unread}
          inset={model.includeAlts}
          onDaysChange={model.setSupplyDays}
          onToggleColony={model.toggleSupplyColony}
        />
      )}
      {group('running')}
      {allCharacters && (data?.rosterRefresh || !loading) && (
        <AltNotes
          notLoaded={roster.notLoaded}
          noColonies={roster.noColonies}
          skipped={roster.skipped}
          notRefreshed={data ? notRefreshedOwners(data) : []}
          onSwitch={switchTo}
        />
      )}
      <AssumedCustomsNote
        names={assumedCustomsNames(advice?.colonies ?? [], (id) => t('pi.planetLabel', { id }))}
      />
      <ExtractorAlertOffer
        ready={!loading && !failed}
        characterIds={model.runningExtractorCharacterIds}
      />
      {richPlanet && pi && (
        <ColonyRichnessPanel
          planet={richPlanet}
          name={names.planet(richPlanet.planet_id)}
          pi={pi}
          onClose={richness.close}
        />
      )}
    </div>
  );
}
