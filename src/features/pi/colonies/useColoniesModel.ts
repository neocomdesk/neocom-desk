import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';
import { loadTypeNames } from '@/features/character/typeNames';
import { NO_NAMES } from '@/lib/emptyCollections';
import { useExpiringWindowMs } from '../expiringWindow';
import { cadenceHours, useCadence, type PiCadenceDays } from '../cadencePref';
import { factoryOffers, togglePlanned, usePlannedFactories } from '../plannedFactory';
import { usePlanTicks } from '../planTicksPref';
import { loadPlanetName } from '../names';
import { setIdleExpected, useIdleExpected } from './idleExpectedPref';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { toggleInSet } from '@/lib/sets';
import { piTypeNames } from './coloniesNames';
import { useColoniesAdvice } from './useColoniesAdvice';
import { charactersWithRunningExtractor } from './extractorAlertModel';
import { askOneAltAdvice, groupAltColonies, type AltCharacterAdvice } from './altAdvice';
import { loadSystemNameAndSecurity } from '@/features/character/systemSecurity';
import { EMPTY_ROSTER, NO_DETAILS, mergeNames, type Snapshot } from './coloniesSnapshot';
import {
  colonyCheckRow,
  HOUR_MS,
  rowAdvice,
  sortRows,
  type ColonyCheckRow,
  type ColonyEntry,
} from './coloniesModel';
import {
  buildColoniesView,
  pruneColonyTicks,
  type AdviceState,
  type ColonyStep,
} from './coloniesView';

export function useColoniesModel(
  characterId: number,
  data: Snapshot | null,
  allCharacters: boolean
) {
  const { t } = useTranslation();
  const expiringWindowMs = useExpiringWindowMs();
  const cadence = useCadence((state) => state.value);
  const { haulHours } = cadenceHours(cadence);
  const idleExpected = useIdleExpected((state) => state.value);
  useHydratedStore(useIdleExpected);
  const tickedIds = usePlanTicks((state) => state.value);
  const setTickedIds = usePlanTicks((state) => state.setValue);
  const ticksHydrated = useHydratedStore(usePlanTicks);
  const plannedIds = usePlannedFactories((state) => state.value);
  const setPlannedIds = usePlannedFactories((state) => state.setValue);
  useHydratedStore(usePlannedFactories);
  const [chosenSupplyDays, setSupplyDays] = useState<PiCadenceDays | null>(null);
  const supplyDays = chosenSupplyDays ?? cadence.haulDays;
  const [supplyExcluded, setSupplyExcluded] = useState<ReadonlySet<string>>(() => new Set());

  const planetsResult = data?.planetsResult ?? null;
  const details = data?.details ?? NO_DETAILS;
  const cachedPlanetNames = data?.planetNames ?? NO_NAMES;
  const cachedPinTypeNames = data?.pinTypeNames ?? NO_NAMES;
  const cachedProductNames = data?.productNames ?? NO_NAMES;
  const roster = data?.roster ?? EMPTY_ROSTER;
  const rosterSkills = data?.rosterRefresh?.skills ?? null;
  const pi = data?.pi ?? null;
  const activeCharacterName =
    data?.activeCharacterName ?? t('pi.characterLabel', { id: characterId });

  const [publicPlanetNames, setPublicPlanetNames] = useState<ReadonlyMap<number, string>>(NO_NAMES);
  const [publicTypeNames, setPublicTypeNames] = useState<ReadonlyMap<number, string>>(NO_NAMES);
  const planetNames = useMemo(
    () => mergeNames(publicPlanetNames, cachedPlanetNames),
    [publicPlanetNames, cachedPlanetNames]
  );
  const piNames = useMemo(() => piTypeNames(pi), [pi]);
  const pinTypeNames = useMemo(
    () => mergeNames(mergeNames(publicTypeNames, cachedPinTypeNames), piNames),
    [piNames, publicTypeNames, cachedPinTypeNames]
  );
  const productNames = useMemo(
    () => mergeNames(mergeNames(publicTypeNames, cachedProductNames), piNames),
    [piNames, publicTypeNames, cachedProductNames]
  );

  useEffect(() => {
    if (!allCharacters) return;
    const missingTypeIds = new Set<number>();
    for (const colony of roster.colonies) {
      for (const pin of colony.detail?.pins ?? []) {
        if (!pinTypeNames.has(pin.type_id) && !productNames.has(pin.type_id)) {
          missingTypeIds.add(pin.type_id);
        }
        const productId = pin.extractor_details?.product_type_id;
        if (
          productId !== undefined &&
          !pinTypeNames.has(productId) &&
          !productNames.has(productId)
        ) {
          missingTypeIds.add(productId);
        }
      }
    }
    const missingPlanetIds = [
      ...new Set(
        roster.colonies
          .map((colony) => colony.planet.planet_id)
          .filter((id) => !planetNames.has(id))
      ),
    ];
    if (missingTypeIds.size === 0 && missingPlanetIds.length === 0) return;

    let cancelled = false;
    void (async () => {
      const resolvedPlanetNames = new Map<number, string>();
      const [typeNames] = await Promise.all([
        missingTypeIds.size > 0 ? loadTypeNames([...missingTypeIds]) : Promise.resolve(NO_NAMES),
        mapWithConcurrencyLimit(missingPlanetIds, ESI_FANOUT_CONCURRENCY, async (id) => {
          const name = await loadPlanetName(id);
          if (name) resolvedPlanetNames.set(id, name);
        }),
      ]);
      if (cancelled) return;
      if (typeNames.size > 0) setPublicTypeNames((prev) => new Map([...prev, ...typeNames]));
      if (resolvedPlanetNames.size > 0) {
        setPublicPlanetNames((prev) => new Map([...prev, ...resolvedPlanetNames]));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [allCharacters, roster.colonies, pinTypeNames, productNames, planetNames]);

  const planAdvice = useColoniesAdvice(data ? characterId : null, data?.loadedAt ?? 0);
  const { pricesFailed } = planAdvice;
  const advice = pricesFailed ? null : planAdvice.advice;
  const nowMs = planAdvice.snapshot?.nowMs ?? data?.loadedAt ?? 0;

  const planets = useMemo(() => planetsResult?.data ?? [], [planetsResult]);
  const ownRows = useMemo(
    () =>
      sortRows(
        planets.map((planet) =>
          colonyCheckRow({
            characterId,
            planet,
            detail: details.get(planet.planet_id)?.cached?.data ?? null,
            detailFetchedAt: details.get(planet.planet_id)?.cached?.fetchedAt,
            pi,
            radiusKm: planAdvice.snapshot?.planetRadiusKm.get(planet.planet_id) ?? null,
            nowMs,
            windowMs: expiringWindowMs,
            haulHours,
            advice: rowAdvice(
              planAdvice.advice?.colonies.find((c) => c.planetId === planet.planet_id),
              pricesFailed
            ),
            expectedIdle: idleExpected[`${characterId}:${planet.planet_id}`] ?? null,
          })
        )
      ),
    [
      planets,
      details,
      pi,
      planAdvice.snapshot,
      nowMs,
      expiringWindowMs,
      haulHours,
      planAdvice.advice,
      pricesFailed,
      characterId,
      idleExpected,
    ]
  );

  const [altSecurity, setAltSecurity] = useState<ReadonlyMap<number, number | null>>(new Map());
  const knownSecurity = planAdvice.snapshot?.securityBySystem;
  useEffect(() => {
    if (!allCharacters || !knownSecurity) return;
    const missing = [
      ...new Set(roster.colonies.map((colony) => colony.planet.solar_system_id)),
    ].filter((id) => !knownSecurity.has(id) && !altSecurity.has(id));
    if (missing.length === 0) return;
    let cancelled = false;
    void Promise.all(
      missing.map((id) =>
        loadSystemNameAndSecurity(id).then(
          (system) => [id, system.security] as const,
          () => [id, null] as const
        )
      )
    ).then((resolved) => {
      if (!cancelled) setAltSecurity((prev) => new Map([...prev, ...resolved]));
    });
    return () => {
      cancelled = true;
    };
  }, [allCharacters, roster.colonies, knownSecurity, altSecurity]);
  const altSystemsRead = roster.colonies.every(
    ({ planet }) =>
      knownSecurity?.has(planet.solar_system_id) || altSecurity.has(planet.solar_system_id)
  );
  const [altBuilt, setAltBuilt] = useState<{
    input: unknown;
    rosterSkills: unknown;
    byCharacter: ReadonlyMap<number, AltCharacterAdvice>;
  } | null>(null);
  useEffect(() => {
    if (!planAdvice.input || !allCharacters || !altSystemsRead) return;
    const input = planAdvice.input;
    const security = new Map([...altSecurity, ...(knownSecurity ?? [])]);
    const todo = [...groupAltColonies(roster.colonies, security)];
    const built = new Map<number, AltCharacterAdvice>();
    let live = true;
    void (async () => {
      for (const [characterId, owned] of todo) {
        built.set(
          characterId,
          await askOneAltAdvice(input, owned, security, rosterSkills?.get(characterId))
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (!live) return;
      }
      setAltBuilt({ input, rosterSkills, byCharacter: new Map(built) });
    })();
    return () => {
      live = false;
    };
  }, [
    planAdvice.input,
    roster.colonies,
    rosterSkills,
    allCharacters,
    altSystemsRead,
    altSecurity,
    knownSecurity,
  ]);
  const altAdvice =
    allCharacters && planAdvice.input && altBuilt?.input === planAdvice.input
      ? altBuilt.byCharacter
      : null;
  const altGroups = useMemo(() => {
    const byCharacter = new Map<
      number,
      {
        characterName: string;
        fetchedAt: Date;
        colonies: {
          row: ColonyCheckRow;
          planet: (typeof roster.colonies)[number]['planet'];
          detail: (typeof roster.colonies)[number]['detail'];
          detailFetchedAt: Date | undefined;
        }[];
      }
    >();
    for (const colony of roster.colonies) {
      const row = colonyCheckRow({
        characterId: colony.characterId,
        planet: colony.planet,
        detail: colony.detail,
        detailFetchedAt: colony.detailFetchedAt,
        pi,
        radiusKm: planAdvice.snapshot?.planetRadiusKm.get(colony.planet.planet_id) ?? null,
        nowMs,
        windowMs: expiringWindowMs,
        haulHours,
        advice: rowAdvice(
          altAdvice?.get(colony.characterId)?.byPlanetId.get(colony.planet.planet_id),
          pricesFailed
        ),
        dataAgeHours: Math.max(0, (nowMs - colony.oldestFetchedAt.getTime()) / HOUR_MS),
        expectedIdle: idleExpected[`${colony.characterId}:${colony.planet.planet_id}`] ?? null,
      });
      const group = byCharacter.get(colony.characterId);
      const entry = {
        row,
        planet: colony.planet,
        detail: colony.detail,
        detailFetchedAt: colony.detailFetchedAt,
      };
      if (group) group.colonies.push(entry);
      else
        byCharacter.set(colony.characterId, {
          characterName: colony.characterName,
          fetchedAt: colony.oldestFetchedAt,
          colonies: [entry],
        });
    }
    return [...byCharacter.entries()].map(([altId, group]) => {
      const sorted = sortRows(group.colonies.map((entry) => entry.row));
      const byKey = new Map(group.colonies.map((entry) => [entry.row.key, entry]));
      return {
        characterId: altId,
        characterName: group.characterName,
        fetchedAt: group.fetchedAt,
        colonies: sorted.map((row) => ({ ...byKey.get(row.key)!, row })),
      };
    });
  }, [
    roster,
    pi,
    planAdvice.snapshot,
    altAdvice,
    pricesFailed,
    nowMs,
    expiringWindowMs,
    haulHours,
    idleExpected,
  ]);

  useEffect(() => {
    const rows = [...ownRows, ...altGroups.flatMap((group) => group.colonies.map((c) => c.row))];
    for (const row of rows) if (row.idleMark === 'stale') setIdleExpected(row.key, null);
  }, [ownRows, altGroups]);

  const includeAlts = allCharacters && altGroups.length > 0;
  const built = planAdvice.advice !== null || planAdvice.adviceFailed || planAdvice.failed;
  const adviceState: AdviceState = pricesFailed
    ? built
      ? 'prices-failed'
      : 'pending'
    : advice
      ? 'ready'
      : planAdvice.adviceFailed || planAdvice.failed
        ? 'failed'
        : 'pending';
  const altsPending =
    allCharacters &&
    (rosterSkills === null ||
      (adviceState === 'ready' && (altAdvice === null || altBuilt?.rosterSkills !== rosterSkills)));
  const offers = useMemo(
    () => (planAdvice.input && planAdvice.advice ? factoryOffers(planAdvice.input) : []),
    [planAdvice.input, planAdvice.advice]
  );
  const entries = useMemo((): ColonyEntry[] => {
    const planetById = new Map(planets.map((planet) => [planet.planet_id, planet]));
    return [
      ...ownRows.map((row) => {
        const cached = details.get(row.planetId)?.cached;
        return {
          row,
          planet: planetById.get(row.planetId)!,
          detail: cached?.data ?? null,
          fetchedAtMs: cached?.fetchedAt.getTime() ?? null,
          adviceReady: planAdvice.advice !== null,
        };
      }),
      ...(includeAlts ? altGroups : []).flatMap((group) =>
        group.colonies.map(({ row, planet, detail, detailFetchedAt }) => ({
          row,
          planet,
          detail,
          fetchedAtMs: detailFetchedAt?.getTime() ?? null,
          adviceReady: altAdvice?.has(group.characterId) ?? false,
        }))
      ),
    ];
  }, [planets, ownRows, details, planAdvice.advice, includeAlts, altGroups, altAdvice]);
  const view = useMemo(
    () =>
      buildColoniesView({
        characterId,
        colonies: entries,
        pi,
        nowMs,
        windowMs: expiringWindowMs,
        adviceState,
        altsPending,
        offers,
        plannedIds,
        tickedIds,
        supplyDays,
        supplyExcluded,
      }),
    [
      characterId,
      entries,
      pi,
      nowMs,
      expiringWindowMs,
      adviceState,
      altsPending,
      offers,
      plannedIds,
      tickedIds,
      supplyDays,
      supplyExcluded,
    ]
  );
  useEffect(() => {
    if (!ticksHydrated || adviceState !== 'ready') return;
    const settled = new Set(
      entries
        .filter((entry) => entry.adviceReady && entry.detail !== null)
        .map((entry) => entry.row.key)
    );
    const kept = pruneColonyTicks(tickedIds, view, settled);
    if (kept.length !== tickedIds.length) void setTickedIds(kept);
  }, [ticksHydrated, adviceState, entries, tickedIds, view, setTickedIds]);
  const toggleStep = useCallback(
    (step: ColonyStep) =>
      void (step.boundTo === 'planned'
        ? setPlannedIds(togglePlanned(plannedIds, step.id))
        : setTickedIds([...toggleInSet(new Set(tickedIds), step.id)])),
    [plannedIds, setPlannedIds, tickedIds, setTickedIds]
  );
  const toggleSupplyColony = useCallback(
    (key: string) => setSupplyExcluded((current) => toggleInSet(current, key)),
    []
  );

  const runningExtractorCharacterIds = charactersWithRunningExtractor(
    [
      ...ownRows.map((row) => ({
        characterId,
        detail: details.get(row.planetId)?.cached?.data ?? null,
      })),
      ...altGroups.flatMap((group) =>
        group.colonies.map(({ detail }) => ({ characterId: group.characterId, detail }))
      ),
    ],
    nowMs
  );

  return {
    planetsResult,
    details,
    roster,
    pi,
    activeCharacterName,
    planetNames,
    pinTypeNames,
    productNames,
    planAdvice,
    advice,
    nowMs,
    planets,
    ownRows,
    altGroups,
    includeAlts,
    view,
    toggleStep,
    setSupplyDays,
    toggleSupplyColony,
    runningExtractorCharacterIds,
  };
}

export type ColoniesModel = ReturnType<typeof useColoniesModel>;
