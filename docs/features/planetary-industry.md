# Planetary Industry (PI) — feature inventory

Route `/planetary-industry` (`src/routes/PlanetaryIndustry.tsx`). Nav group Progression, scope-gated entry, mobile tab (`src/app/navDestinations.ts`). Keyboard `P` goes here (`src/lib/shortcuts.ts`). Three peer tabs as path segments (`PI_TABS`, `src/app/pageTabs.ts:63`): `/colonies`, `/plan`, `/map`. A pilot with colonies lands on Colonies; others land on Plan. Each tab answers one question: what do I do when I log in, what should my planets make, how is it made (decision `20261222-202333`). Tab = path; all per-tab state is scoped query params on top.

Sources read: `GLOSSARY.md` (Goal Plan, Baseline, Lift, Quick win, Bigger chain, Haul between planets, Sell market, Reset Run, Stopped, Throughput, Exportable Rate, Local Draw), `docs/ARCHITECTURE.md` (§ features/pi, route row), `docs/design/pi-tabs/` (deleted 2026-12-23, in git history), `docs/research/pi-cpu-power-mechanics.md`, ADRs 0005 / 0011 / 0012, ~45 decision files in `docs/context/decisions/` (PI-named). The Advisor tab is retired (decision `20261005-183720-retire-the-pi-advisor-accepted-feature-drops`); ADRs 0011/0012 survive as the engine (`pinBudget`, `network`, `stopTier`) behind Plan/Map/Colonies figures.

## Summary table

| Feature | Where | Notes |
| --- | --- | --- |
| Header, refresh, data-age | all tabs, `PageHeader` | `DataAgeBadge` = colony list fetch time; Refresh `IconButton` re-runs the route snapshot |
| "New to PI?" explainer | all tabs, header button | Non-modal slide-over, 60-second explainer + EVE Uni link |
| PI settings modal | header gear | Same `PiSettingsForm` as Settings -> Industry (which adds the Sell-at picker) |
| Re-login banner | above tabs | One `GrantBanner` for `getCharacterPlanets` when 403/refused |
| Price line | foot of each tab, `page/PriceLine.tsx` | Sell hub picker (nearest hub noted inside it) and the customs rate |
| Colonies | Colonies | Headline, Do now / Quick wins / Running groups, factory supply run, alt colonies, richness side panel |
| Plan: question picker | Plan | 3 questions: Improve my planets / Best to build / Make a product; `?q=` |
| Plan: Improve my planets | Plan | Planets worth changing (rebuild checklist), Leave as they are, Hauling, Best use of all your planets, link to Quick wins |
| Plan: Best to build | Plan | Top 5 one-planet recipes + Show more, Show me how, "What if I add a planet?" with the planet finder, bigger chains |
| Plan: Make a product | Plan | Goals (units/day), factory fixes, hauling and needs tables (CSV), planets and customs |
| Map | Map | Product list + one product's chain, or the whole map in five columns |
| Extractor alerts | Notifications | `planetaryExtractionDone`, `planetaryExtractorExpiring` (feed + scheduled push) |
| Other surfaces | Overview, Characters, Calendar board, item menus | Planetary widgets, `pi` column, extraction clocks, "PI Plan" item action |
| Legacy redirect | `/planetary-industry/advisor` | Redirects to `/colonies`, drops `?system` (`src/app/legacyPaths.ts:7`) |

## 1. Route shell (`src/routes/PlanetaryIndustry.tsx`)

- No active character and not a visitor: `Navigate` to `/characters`. Not hydrated, or still choosing the default tab: spinner.
- The route is ungated (`src/app/routeScopes.ts`): Plan and Map need only SDE + market. Only the colony list needs `esi-planets.manage_planets.v1`; the page raises its own banner instead of replacing the page (decision `20261005-210502-pi-route-is-ungated-one-banner-above-the`). `pageOwnsReauth` binds `getCharacterPlanets` to this page (`src/app/pageOwnsReauth.ts`) so the shell notice stays quiet.
- Banner (`GrantBanner`) shows on `planetsNeedsReauth` (403) or when another reader's request to `getCharacterPlanets` was refused for this character (`useAuthFailure`). `CachedNotice` shows when the colony list came from cache.
- A visitor (not signed in) gets Plan and Map; Colonies shows a sign-in card.
- Default tab: Colonies when the pilot has colonies (alts count when shown), else Plan (`useDataDrivenDefaultTab`).
- Tabs: Colonies, Plan, Map. The Colonies badge counts the pilot's own colonies in Do now, in the danger tone.
- Snapshot: `useRouteSnapshot(loadPiSnapshot, …, { cacheKey: 'planetary-industry' })`. `PiSnapshotProvider` (`usePiSnapshot.ts`) reads the goal-planner snapshot once for all tabs; `PiAdviceInputsProvider` (`usePiAdviceInputs.ts`) does the same for the advice inputs. A manual refresh reloads both.
- `useColoniesModel` runs for every tab, because the badge and the price line need it.
- `usePageItemActions({ lazyBlueprints: true })` + `ItemActionsProvider`: Show info / Market for item names on all 3 tabs.
- `usePopScrollRestore` restores scroll on Back.
- The price line (`page/PriceLine.tsx`) sits at the foot of each tab once advice exists, and for a visitor on Plan and Map (on Colonies only when the pilot has colonies). It holds the sell hub picker (`HubMenu`; the nearest hub by gate route is a note inside it, `useNearestHub`) and the customs rate. It names a rate only when every colony pays the same, and says "assumed" when any rate is a guess (`page/customsSummary.ts`). With colonies, the rate is a link-styled button that opens Planets and customs (`plan/CustomsPanel.tsx`) over the current tab (`page/CustomsHost.tsx`; Plan uses its own overlay).
- `product` is a Map-only param (`MAP_ONLY_PARAMS`) and is stripped with a `replace` navigate when leaving Map.
- URL params: `type` (seeds a goal once, Plan tab only, only for a plannable type, then cleared; from the Industry/Market "PI Plan" action), `goals`, `off` (switched-off colony ids), `colony` (opens a colony row). Colonies also takes `planet` (opens the richness panel) and `highlight` (opens and pulses a row). Plan adds `q`, `fb.filter`, `fb.mode`, `#customs`, `#plan-<slug>`. Map adds `product`; a Map link with `?planet=` redirects to Colonies.
- Data source: ESI `getCharacterPlanets` (list), `getCharacterPlanet` (per-colony pins; `char-industry` rate-limit bucket shared with Industry Jobs, fan-out capped at 3: `src/features/pi/data.ts`), public `getUniversePlanet` and `getUniverseSchematic` for names (global static cache, `src/features/pi/names.ts`), SDE `pi.json` (infrastructure block, planet-type map, schematics; ADR 0011), Fuzzwork hub prices through `loadMarketSnapshot` (`src/features/pi/planPrices.ts`), jump graph for routes. `src/app/prefetch.ts` warms the planet list and detail fan-out in the background lane.
- Scope: `esi-planets.manage_planets.v1` for both planet endpoints (`src/esi/registry.ts`). ESI grants GET only. Consent wording is stated on the Planets permission's caption in the custom-permissions dialog (ADR 0005, decision `20261218-125901`).

### Data freshness rule (ADR 0005, kept by 0011/0012)

Rates and budgets come from fields fixed at install: `expiry_time`, `extractor_details.{cycle_time,qty_per_cycle,heads}`, `install_time`, pin type and count. ESI recalculates `contents[].amount` and `last_cycle_start` only when the colony is opened in game. The fill and dry-out forecast (`engine/pi/forecast.ts`) does read the contents, but simulates forward from the colony's `last_update` and gives up after 14 days (`FORECAST_MAX_AGE_MS`) or when the cached detail is older than that update. Each opened colony row says how old its figures are.

### Page settings and device prefs

One table, with keys, scope and defaults: section 11 ("Settings and persisted state"). Device-local unless the table says synced.

PI settings form fields (`src/features/settings/PiSettingsForm.tsx`): Sell at (Settings page only, `showSellAt`; on the page it is in the price line), "Buy tiers" FilterChips P1/P2/P3, "Restart every" and "Haul every" selects, "I will haul between my planets" checkbox, Expiring-soon window, raw types per colony (1 or 2), assumed extractor rate. Modal wrapper: `PageSettingsModal`.

## 2. "New to PI?" explainer (`PiExplainer.tsx`)

`SlideOver`, non-modal: no scrim, outside click does not close it (decision `20261006-113501-pi-deliberate-differences-part-2`, DESIGN §4). Content: planet -> extractor -> raw -> factory -> processed -> factory -> refined -> market diagram; building glossary (Command Center, extractor, factory, launchpad, customs office, skyhook); "one planet is enough"; EVE University link (`ExternalLink`). Opens directly from the header button (no popover; deliberate difference).

## 3. Plan tab (`src/features/pi/PlanPanel.tsx`, `plan/`)

Reads `loadGoalPlannerSnapshot(characterId)` through `usePiSnapshot`; failure -> `EmptyState` `piPlan.loadFailedTitle`. `EsiDidntAnswer` with Retry when the colony list did not load; `useRetryFocus` moves focus to the result. View models (`plan/*View.ts`) return ids, numbers and enums; the components add the words.

**All characters**: the route wraps the tab in `AllCharactersProvider` (`allCharactersSnapshot.ts`), which swaps the shared snapshot for one holding every character's planets (`mergeCharacters.ts`), so Plan, Map and Planets and customs need no second path. `snapshot.owners` (`colonyOwners.ts`) maps a colony id to its character, real planet id and skills; `snapshot.crew` holds the added-up slots and the Command Center skill for a new planet. Saved ids go through `ColonyScope.keyOf`, never a colony id. `ColoniesModelHost` sits outside it and prices each character apart. Decision: `20261223-143447-pi-plan-and-map-follow-the-character-picker`.

### 3.1 Question picker

One `SegmentedControl`: Improve my planets (`make-more`) / Best to build (`find-best`) / Make a product (`product`). A pick writes `?q=` (`planQuestionParam`) and drops the hash. Opening question (`planQuestion.openingQuestion`): a goal in the URL (or a `?type=` seed in flight) -> product; else colonies -> make-more; else find-best. `#customs` forces product and opens the customs panel; `#plan-<slug>` forces make-more. With no colonies, Improve and Make a product show an empty state with a button to Best to build.

Without prices, Improve and Best to build show only a "needs prices" line. Make a product still works, with ISK hidden.

Side panels and the dialog are one overlay at a time (`plan/PlanOverlays.tsx`): add a product (dialog), bigger chain, add a planet, Show me how, planets and customs.

### 3.2 Improve my planets (`plan/ImprovePlan.tsx`, `plan/improveView.ts`)

Reads the one recommendation model `buildPlanAdvice` (`planAdviceModel.ts`, `engine/pi/planAdvice.ts`) via `usePlanAdvice`; Colonies and Map read the same model, so figures agree.

- **Headline**: how many planets are worth changing, ISK a day today and after (or m³ a week under Least hauling), colonies left out. Beside it: Most ISK / Least hauling (`usePlanPreference`; drives rebuild ranking).
- **Worth changing**: one row per colony to rebuild (planet, from -> to, gain). The row opens a **rebuild checklist** (`plan/RebuildSteps.tsx`, `plan/rebuildChecklist.ts`): progress and minutes, staged steps with tick `Checkbox`es, CPU and Power load after the change, and one alternative behind a button. Ticks persist (`usePlanTicks`) and are pruned when a step goes. The row has `id=plan-<slug>`; `#plan-<slug>` opens and focuses it (Colonies "What else could it make?" lands here).
- **Leave as they are**: closed section with every other colony and why (already best, gain too small, no candidates, no haul saving, no detail, link cost, no measured extraction, unpriced, unknown).
- **Hauling**: closed section with m³ a week, per trip and trips a week, and how often the pilot hauls.
- **Best use of all your planets** (`plan/BestMix.tsx`, `useAccountPlan.ts`, `engine/pi/accountPlan.ts`): Most ISK only. Computed after first paint and hidden until a mix beats each planet on its own. Each row says where to make it, what to haul and buy, what it replaces, and warns on thin sales; "Plan this product" opens a goal.
- A last line says what the Quick wins are worth and links to Colonies. Quick wins are listed only there.

### 3.3 Best to build (`plan/BestToBuild.tsx`, `plan/bestToBuildView.ts`)

URL: `?fb.filter=any|p1|p2`; `?fb.mode=all` means Show more.

- **Recipe list**: one-planet P1/P2 recipes on the pilot's planet types (all types with no colonies), ranked, top 5 then Show more. Recipes needing a higher Command Center are left out and counted; unpriced ones are counted. Flags: price spike, thin sales. A row opens what to build, which planet, haul m³ a week and the two warnings, with **Show me how**.
- **Show me how** (`plan/HowPanel.tsx`, `findBestHowTo.ts`): side panel. Which planet, what to build (pins, extractor heads, Command Center level, CPU/Power `LoadMeter`s), the pilot's own layout as a template when a colony already makes it (`OwnTemplate.tsx`), then how to run it (restart, haul to the hub or buyback, earns).
- **What if I add a planet?** (with colonies): one row per planet type the pilot lacks, with what it unlocks and the gain (best unlocked recipe, minus the weakest colony when no slot is free). Slots used/allowed in the header. A row opens `plan/AddPlanetPanel.tsx`: the **planet finder** (nearest 5 systems within 12 jumps holding the type, searched from a picked system: any colony system, the current system or a searched one, remembered per Character on this device in `piFinderOrigin`; unpicked, the system with most colonies, `usePlanetFinder.ts` over `engine/pi/nearestPlanetTypes.ts`; "Highsec only" defaults on from a highsec origin; `PlaceLink` system names; nullsec Skyhook note) and the products it unlocks.
- **Bigger chains** (with colonies): P3/P4 chains the pilot's planets can make, with a multi-planet estimate (`useChainEstimates.ts`). A row opens `plan/ChainPanel.tsx`: where each raw material comes from, the estimate's assumptions, "Plan this product" and a link to the Map.

### 3.4 Make a product (`plan/MakeProduct.tsx`, `plan/GoalRow.tsx`, `plan/makeProductView.ts`)

Purpose: "I want N of product X a day; do my planets make it, and if not, what changes?"

- **Goals**: "Add" opens a searchable dialog of plannable products (P1+; `products.ts`; a P0 is refused because `planGoals` throws on it). A new goal starts at 10 a day (`DEFAULT_GOAL_PER_DAY`, `goalsParam.ts`). URL `?goals=typeId:perDay,...`; duplicate ids merge by summing, bad ids and rates are dropped on parse, a zero rate is kept. Hand-edited links naming a non-plannable type are filtered. Each goal has a units box and a row menu (item actions + Remove).
- **Answer per goal**: made against goal with a bar. "Made" is today's measured saleable output, after what goes to the pilot's other colonies (`plan/runningSetup.ts`). A stopped colony makes nothing today.
- **Fixes**: an extra factory from the shared offers (3.5), with its gain and any goal it would leave short.
- **Status** when not covered: restart, fix, fix short, bought, rebuild, crowded, too many, cannot make. One joint `planGoals` solve across all goals says what blocks each (missing raw, short raw, no factory host, host over budget); a solo solve only tells "can't be made" from "doesn't fit beside your other goals". A button leads to "add a planet" or "what it takes".
- **Warnings**: thin sales, price spike.
- **Tables** (`plan/GoalTablesView.tsx`, `plan/goalTables.ts`), closed per goal: hauling per leg (m³ per trip, jumps) and everything the product needs (needed per day, factories needed, source), with a link to the product on the Map. For a goal that isn't possible yet, the source still names any planet that already makes or extracts the item. Both export CSV (`pi-plan-hauling`, `pi-plan-flow`).
- **Planets and customs**: closed section with customs per system, the most loaded planet, planets left out and why. "Change" opens `plan/CustomsPanel.tsx`: rate per system and per planet, and a tick per planet (off ids go to `?off=`). Both overrides are synced; a planet rate beats its system rate (`sync.piCustomsRates`, `sync.piColonyCustomsRates`).

### 3.5 The planned extra factory (`plannedFactory.ts`)

Colonies, Plan and Map offer the same extra factory: a colony's spare Command Center room fed by inputs no other colony already uses (`factoryOffers`). Ticking it anywhere is one saved choice per character, planet, product and how many of that factory the planet already has, on this device, so building it retires the tick. A tick means the whole offer on every page (decision `20261222-202334`). An offer that no longer exists has no effect.

### 3.6 Solver facts (`engine/pi/goalPlan.ts`, `goalPlanSteps/`)

Greedy, not optimal; every gap is a named Shortfall. Policy (`plannerPolicy`, `goalPlannerModel.ts`): max 2 ECUs per colony, `maxP0TypesPerColony` 1|2, second ECU on the same P0 yields 0.8x (`DEFAULT_EXTRA_EXTRACTOR_YIELD_FACTOR`, `stopTier.ts`), `buyTiers` from settings. Steps: (1) type gaps, goals needing a P1 whose P0 no enabled colony's planet type yields are dropped and reported; (2) demand = `expandChain` at units/day / 24, summed across goals then factories re-ceiled (two goals share a factory); (3) factory host needed only for P2+, must carry every made schematic's factory (P4 => Barren or Temperate only); (4) extraction: P0s scarcest first; fills host first, then colony already extracting that P0, then fewest ECUs, measured before estimated rate, etc; fewest ECUs that cover the need else the most that fit; (5) release-and-refill rounds (max 8, `MAX_ROUNDS`, `goalPlanSteps/extraction.ts`): a goal short on its scarcest P1 runs at that fraction (`achieved`), surplus slots are released and refilled where P1 binds; (6) gaps bought at hub if the tier is buyable else Budget gap only if no colony yielding it can take more; buying higher tiers re-solves up to 4 rounds (`MAX_BUY_ROUNDS`, `goalPlan.ts`); (7) spare capacity: used-but-not-full colony adds one slot of its best P1; unused colony keeps role `baseline`; only a colony with no sellable Baseline is `idle`.

**Host in Make a product** (`goalPlanSteps/host.ts` `chooseHost`): it calls `planGoals` with no forced host. Among eligible planets the lowest scarcity score wins (each demanded P0 the planet yields counts 1 / the number of colonies that yield it), then the smaller Baseline forfeited, more Powergrid, more CPU, lower planet id. Reason: `only-eligible` or `least-needed-extraction`.

**Host choice in chain estimates** (`planBest.ts` `pickBest`): per candidate host rank by (1) goal attainment sum of min(1, achieved/requested); (2) fewer shortfalls; (3) among nets within 5% of max(|best net|, |Baseline|), floor 100 ISK/h (`NET_TOLERANCE`, `NET_TOLERANCE_FLOOR`): fewer changed colonies (verbs other than keep, and other than idle-that-ran-nothing); (4) fewer unknown-distance legs, then lower m3-jumps/h only among all-known; (5) higher net (only when every candidate priced); (6) smaller Baseline forfeited; (7) lower planet id. With <=1 candidate `planGoals` runs once.

## 4. Map tab (`src/features/pi/map/*`)

Loads `useMapAdvice`. States: load failed / spinner / `PricesUnavailable` / `EsiDidntAnswer`. Data comes from `map/mapPageView.ts`. A view switch picks **one product** or **the whole map**.

- **Product list** (`map/ProductPicker.tsx`): search, and one select: what my planets can make (default with colonies), what I make now, everything, or one planet type. Grouped P2, P1, P3, P4; sorted by ISK then name. Marks for made on your planets and stopped.
- **Figures**: P1 and P2 show ISK a day only when one planet can make it alone; P3 and P4 show a multi-planet estimate marked "Est.".
- **Product detail** (`map/ProductDetail.tsx`): where it is made or could be, the figure, its chain as a diagram (a list on narrow screens; `map/ChainDiagram.tsx`) with what each step has against what the goals need, the recipe, "Plan this product" (keeps `goals` and `off`) and "used in" buttons.
- **Goal shortfall** (`map/GoalShortLine.tsx`): when the URL holds a goal for this product, how much is short and the extra factory that would cover it (3.5).
- **Whole map** (`map/WholeMap.tsx`): five columns P0-P4 with no wires. The chain of the product under the pointer or keyboard focus is highlighted, else the selected product's. With colonies, products their planet types cannot make are dimmed.
- `?product=<typeId>` selects a product; every PI product link lands here (`piProductHref`). An unknown id is dropped.

## 5. Colonies tab (`src/features/pi/colonies/*`)

Reads the route snapshot (`coloniesSnapshot.ts`: active character live; other characters from the cache via `src/features/pi/roster.ts`, and read live first under All characters, `loadAllPiSnapshot`) + `useColoniesAdvice`. All ISK figures are the plan's own quick wins and offers, never re-priced. `coloniesModel.ts` gives each colony a status, `coloniesView.ts` builds the page. Top to bottom: headline, Do now, Quick wins, factory supply run, Running, alt notes, extractor alert offer.

- **Page states**: load error `EmptyState`; `EsiDidntAnswer` with Retry when the list fetch failed; `PricesUnavailable` (the to-do list still shows, ISK does not). With no colonies and no other characters (`ColoniesEmpty.tsx`): scope refused -> "log in again"; live empty list -> "No colonies yet" with a link to Plan; cached empty list -> `CachedEmptyState`.
- **Headline** (`ColoniesHeadline.tsx`): how many colonies need attention, or nothing to do until a time (never when some colony can't be measured). Under it the minutes needed. Beside it ISK a day now and with what is listed, and what is not counted. Every figure covers the characters the header picker is on.
- **Groups**: **Do now** is a colony that has stopped, stops inside the expiring-soon window, or whose storage fills before the next haul. **Quick wins** is anything else with a gain. **Running** is the rest, including idle factories with nothing to gain (the status "needs a look" stays internal, for Mark as expected). Alts' colonies join the same groups with the pilot's portrait.
- **Status** (`coloniesModel.ts`): Stopped = an extractor program expired. Expiring = one expires inside the window. Needs a look = storage fills before the haul, any idle factory, or every program past its efficient window. Unknown = no cached detail or an extractor pin with missing data (never shown as healthy). Healthy otherwise.
- **Row** (`ColonyRow.tsx`): one button, one open at a time. Planet, products, when it stops or fills, what to do in plain text, and the gain. No links inside it (decision `20261222-202333`). Menu: what is rich here (own colonies), market, Show info, copy/download template, Open in EVE.
- **Opened row** (`ColonyDetail.tsx`): columns that stack on a phone (`DetailColumns` in `page/parts.tsx`). To do: the steps as tick boxes (restart, storage, remove idle factories, add heads, extractors or factories) with gains, and "Mark as expected". Extractors: each one's raw, heads and stop. Factories: each product and when it runs dry, on which input (no status once the extractors have stopped). Storage and load: what fills when, Command Center level, CPU and power. Customs office stock when there is any. Below: "What else could it make?" (Plan) and "How is it made?" (Map), or "Switch to <alt>", and the data age.
- **Ticks** share `piPlanTicks`. A restart tick carries the extractor's end time, so an old one never marks a later cycle done. A planned factory step is the shared choice (3.5).
- **Factory supply run** (`SupplyRunPanel.tsx`, `supplyRunModel.ts`, `engine/pi/haulManifest.ts`): shown when a factory colony needs inputs hauled in. Days picker (starts at the haul cadence), per-move units, volume and how long they last, tick to leave a host out, Copy Multibuy, warnings for missing or unread colonies. Every other colony of the character that makes the input is named as a source; the amount is the total to move, not a split.
- **Who is shown** (`usePiScope.ts`): the page header's Character picker, the active Character or All characters, remembered for the page. It shows on every tab; for Plan and Map see section 3. A pilot who had the old "Show alts' colonies" on starts on All characters. Under All characters each other character's planets and skills are read, `altAdvice.ts` prices their colonies with their own skills (unknown when not readable), and the headline, minutes and tab count include them. The totals wait until every character is in. Notes list characters whose planets did not load (with Switch), with no colonies, and skipped for no planetary access; the first and last also mark the picker as partial.
- **Richness panel** (`ColonyRichnessPanel.tsx`, `map/ColonyRichness.tsx`): from the row menu or `?planet=`. `FilterChip` per raw the planet type yields; narrows advice only (decision `20261006-001359-planet-richness-override-narrows-a-colonys-advice`).
- `?colony=<planetId>` opens and focuses that row; closing it drops the param. `?highlight=<planetId>` opens and pulses it.

## 6. Engine (`src/engine/pi`, pure; TDD) - formulas and thresholds

Rules: no fetch/DOM/Dexie/`Date.now()` in the engine; `nowMs`, prices, rates, budgets arrive as parameters. Unknown is never zero: a missing price gives `needs-price`/`null`, a missing radius throws (`linkCost.ts`). Tests sit beside each module (`*.test.ts`).

Two rules apply before any figure:

- **Unfed factories are ignored.** A factory whose raw material nobody extracts on that planet makes nothing (`workingPins` / `withWorkingFactories`, `src/features/pi/feedableColony.ts`). Colonies count it as idle.
- **Surplus is what is left after your own hauls.** `committedSupply` (`src/engine/pi/committedSupply.ts`) gives each importing colony its inputs from your other planets first (same system first); only the rest can be sold, offered to another factory or counted toward a goal.

### 6.1 Extractor decay (`extraction.ts`; CCP guide https://developers.eveonline.com/docs/guides/pi/)

- Per-cycle yield (`cycleYield`, `extraction.ts:26`): `t=(cycle+0.5)*barWidth` (bar = 900 s, so barWidth = cycle_time/900); `decay = qty/(1+t*0.012)` (`EXTRACTOR_DECAY_FACTOR`, dogma 1683); `phase = qty^0.7`; `sinStuff = max((cos(phase+t/12)+cos(phase/2+0.2t)+cos(0.5t))/3, 0)`; `height = decay*(1+0.8*sinStuff)` (noise 0.8, dogma 1687); yield = barWidth*height. Not monotone (cosine ripple). Test pins CCP's 14-day example: total 1,874,985; day 1 513,262; day 14 45,254.
- Whole cycles only: `floor((expiry-install)/cycle)`; a partial trailing cycle yields nothing. `sustainedRatePerHour` = program total / hours = the figure fed to chain cost and pin budgets (never `qty_per_cycle`, which overstates a 14-day program by ~150%, 2.5x). A program with no baseline (`qty`, `cycle_time`, `install_time` all finite) returns nothing, never a default.
- `yieldBankedBy`: cycle banks only on completion. `fractionOfPeak`: current cycle / first cycle (noisy). `fractionOfFirstDayRate`: trailing 24 h output / first 24 h; reports 1.0 until a full day has elapsed (else 4 h in reads 0.256, decay that has not happened). `pastEfficientWindow(threshold)` strict `<`.
- **Decayed flag**: threshold `EFFICIENT_WINDOW_FRACTION = 0.35` (`colonyStatus.ts:7`). A display judgement, not a game rule: CCP's example hits 0.38 on day 3, 0.30 on day 4; 3-day resets yield 2.46x a 14-day program over a fortnight; 14-day program banks 53% in first 3 days. Colony `decayed` only when EVERY projectable program is past it; programs without a baseline are skipped; none projectable = flag absent (not false).
- **Restart cadence** (`restartCadence.ts`): reprices a counterfactual program of exactly N hours off the same install baseline (never the real expiry). Documented as a FLOOR: EVE Uni reports longer programs also start lower per cycle (~30k vs ~20k at 1 h vs 24 h); no published formula so unmodelled (research doc section 4).

### 6.2 Status and batches

- `extractorState`: expired when `now >= expiry`; expiring-soon when within the window (pilot's 1/6/12/24 h, default 24); else active. Colony `idle` if ANY program expired. Attention rank: idle 0, expiring-soon 1, decayed 2, healthy 3 (`colonyStatus.ts`). Colonies tab uses its own five-state `checkStatus` (`coloniesModel.ts:46`): stopped, expiring, needs-look (decayed OR fills before haul OR idle factories > 0), unknown, healthy. `STATUS_RANK` stopped 0 .. healthy 4 (unknown sits above healthy).
- `colonyBatches.ts`: Reset Run = colonies whose expiries are within `BATCH_WINDOW_MS = 90 min` of each other; kinds expired / running / idle; row names the soonest deadline; a past deadline on an expired batch is a fact, not a schedule. Used by the Overview, not the PI page. Why generous: splitting one run in two is the failure that matters.

### 6.3 CPU / Powergrid budget (`pinBudget.ts`, `linkCost.ts`, `colonyBudget.ts`; ADR 0011; research doc)

- No pin-count cap: CPU and Powergrid are the two ceilings. Colony budget = row of `pi.infrastructure.commandCenterUpgrades` at the colony's own ESI `upgrade_level` (`colonyBudgetModel.ts:12`, clamped 0..5); skill (Command Center Upgrades, type 2505) is only a ceiling for planets not yet built (`maxColonyBudget`; unread skill = level 0 with `assumed` flag). Reading the skill as the budget would overstate headroom of un-upgraded colonies, the direction the app must not err in.
- Table (CPU tf / PG MW): L0 1,675/6,000; L1 7,057/9,000; L2 12,136/12,000; L3 17,215/15,000; L4 21,315/17,000; L5 25,415/19,000 (`public/data/pi.json`). Only L0 is asserted against the SDE dump; L1-5 are hand-maintained from EVE University (`scripts/build-sde.mjs` `CC_UPGRADE_LEVELS`); L0 and L1 independently match ESI type data (types 2254, 2129). Command Center itself draws no CPU/PG.
- Pin costs from the SDE dump (CPU/PG): ECU 400/2,600; basic 200/800; advanced 500/700; high-tech 1,100/400; storage 500/700 (12,000 m3); launchpad 3,600/700 (10,000 m3); extractor head 110/550 each; max 10 heads per ECU (`EXTRACTOR_HEADS_MAX`, secondary source, used only as an upper bound).
- Links (`linkCost.ts`): per link `(15 + 0.2*km) CPU`, `(10 + 0.15*km) PG`, times `1.4^level` CPU / `1.2^level` PG (level modifier as a power is the natural reading but UNVERIFIED; all checked links were level 0). km = great-circle distance on the planet's own radius (ESI latitude is a polar angle 0..pi; cosine clamped before acos to avoid NaN). Radius is its own SDE payload (`pi-planet-radius.json`; 121 km to 159,270 km; one pilot saw 255 MW vs 1,708 MW for near-identical layouts). A new, unbuilt link is priced at the colony's LONGEST existing hop at level 0 (`newLinkLoad`, `linkCost.ts:42`; a floor on what fits, not a coin flip); null with no links or no radius. Planning charges one link per planned pin except the launchpad (a tree of N pins has N-1 links, `colonyCapacity.ts`).
- `fitColony`: repeats a ratio block beside fixed overhead (launchpad/storage), reports which axis binds (`limitedBy`); empty `limitedBy` with 0 blocks means the overhead alone overruns (needs a higher CC level, not fewer factories). Throws on heads outside 0-10, non-finite or negative budget, empty block.
- `checkThroughput`: second budget. Whole-colony flow vs ONE link's capacity and a buffer cycle vs launchpad + storage; deliberately over-reports pressure. Never uses `contents[].amount`. Needs positive block count (throws otherwise).
- Hours-to-full comes from the forecast (`forecast.ts`) when the colony has one. The fallback (`colonyThroughput.ts:120`): two chains per colony (sustained mean and each extractor's own peak) because a fresh program runs far above its mean; `fillsBeforeHaul(h, haulHours)` = `h !== null && h < haulHours` is the single gate every fill-time surface uses (`colonyFillModel.ts:1`).
- Unbuilt planets (`unbuiltPlanModel.ts`): assume 10 heads per ECU, overhead 1 launchpad + 0 storage, link = median of the pilot's own hops by CPU (middle element, not per-axis median), fallback link `{cpu 25, pg 18}` (~50 km) for rankings (`planAdvice/ranking.ts:29`). Statuses: advised / needs-pick / needs-measured-extraction / needs-link-cost / needs-skill (an assumed skill never drives advice).

### 6.4 Money

- `CUSTOMS_TAXABLE_VALUE` by tier P0..P4: 5 / 400 / 7,200 / 60,000 / 1,200,000 ISK per unit (`chain.ts:33`; NOT SDE basePrice; reproduced to the ISK by `chain.test.ts` against ticket #304 tables). Import taxed at 0.5x (`IMPORT_TAXABLE_FRACTION`). Default NPC rate 10% (`DEFAULT_CUSTOMS_TAX_RATE`). Customs are charged per PLANET boundary, not per tier: two tiers on one planet pay nothing between them; the host feeding itself pays nothing.
- Customs rate (`customsRate.ts`): highsec = 10% - 1 point per level of Customs Code Expertise (type 33467; 10% untrained, 5% at V); null skill reads as untrained (cannot understate). Outside highsec default 0 (player POCO; owner tax is not in ESI); vestigial NPC lowsec office at 17% is a manual override. Unresolved security = highsec. Wormhole reads as nullsec. Overrides per system and per colony (the colony's wins; `colonyCustoms.ts`), max 1.0.
- Sales tax = 7.5% x (1 - 11% x Accounting level) (`engine/industry/fees.ts`; 3.375% at V); `salesTaxRate.ts` loads the level, unknown skill treated as 0 (highest). Sale priced at the hub bid; no bid falls back to the ask (and is flagged `valuedAtAsk`); buyback pays the chosen % of that.
- **Baseline** (`colonyBaseline`, `baseline.ts:46`): for each colony every fitting extraction option (one P0 at 1 or 2 ECUs, or two P0s at one each) scored `sum p1PerHour*(bid*(1-salesTax) - taxRate*400)`; best wins; ties by sorted P1 ids then fewer ECUs. Any option's P1 unpriced => `needs-price` (never skip it: it may be best). No option fits => `nothing-fits`. Best <= 0 => ok with no slots and 0 (pilot would idle it).
- **A colony's own earnings** net off what it hauls in from elsewhere (`planAdvice/analyseColony.ts`, `inputCosts` in `engine/pi/colonyEarnings.ts`). An input your other planets supply costs what selling it would have earned (bid less sales tax) plus import customs; the rest is bought at ask plus import customs. The split is by quantity, with every extractor restarted, so an input keeps its price while its source is stopped.
- **Plan economics** (`planEconomics.ts`): per flow leg: leaving a colony pays export customs at that colony's rate x tier value; arriving at a colony pays import at host rate x value x 0.5; arriving at hub = sale at bid with sales tax; leaving hub = purchase at ask. `net = revenue - salesTax - buys - all customs`; `lift = net - Baseline` where Baseline sums ALL enabled colonies (a colony the plan ignores nets out). A goal bought outright loses spread + tax. Any missing bid/ask or Baseline price => `needs-price` with every missing type.
- Hauling: m3/week = units/h x volume x 168 over every leg between two places once (`goalPlanSteps/flows.ts`); effort = m3 x jumps per hour (`haulEffort.ts`). Ship hold approximations: Frigate 400, Industrial 5,000, Epithal 45,000 m3 (`planHaul.ts:6`; round figures, not a fit calc); industrial trips = ceil(m3/5,000), min 1. Route exposure counts lowsec/nullsec jumps; unknown route is null, never "0 lowsec".

### 6.5 Plan advice (`planAdvice.ts`, `planAdviceModel.ts`)

- One model feeds Plan, Map and Colonies. Wins add to today; a rebuild is quoted against today, and quick wins come first (decision `20261222-202333`).
- Quick win kinds: restart (stopped, decayed), storage, idle-factories (remove, or add heads), spare-room extractors / factories. Estimated in-game minutes (`QUICK_WIN_MINUTES`, `planAdvice.ts:67`): restart `ceil(1+1*extractors)`; idle `ceil(2+0.5*pins+1 if heads to add)`; storage 3; extractors `ceil(2+2*extraEcus)`; factories `ceil(2+1*factories)`. Rebuild step minutes (`STEP_MINUTES`): upgrade 2, remove pin 0.25, place pin 0.5, set 0.5, route 0.5 (routes = one per production pin, an estimate: ESI does not say which pin feeds which).
- Ordering: ISK/minute desc; unpriced after every priced one; tie-break gain desc then id. A storage win is a SAVING: shown, minutes counted, ISK left out of totals (`isSaving`, `totalQuickWins`). `spendRoomOnce`: one colony's room (heads / extractors / local-factories / network-factories claims) is spent once; the claim adding the most ISK wins (a figure beats none); losing heads claims degrade to unpriced "remove idle factories".
- Storage win gain = `nominal * stall * 24` where `stall = 1 - max(0,hoursToFull)/haulHours` when `hoursToFull < haulHours` (`planAdvice/analyseColony.ts:181`). Decayed restart added only if the restart rate beats the current rate AND the program is past the 0.35 window.
- `pickRebuild` (`planAdvice.ts:353`): candidates are P1/P2 one-planet recipes with finite ISK > 0. Preference isk: sort ISK desc, tier asc, id. Preference haul ("Least hauling"): keep recipes earning >= 50% of the best (`LEAST_HAUL_MIN_SHARE`), sort by m3/day asc. Keep reasons: `already-best`, `gain-too-small`, `no-candidates`, `no-haul-saving`. Minimum gain: 5% of today (`REBUILD_MIN_GAIN_SHARE` = `NET_TOLERANCE`) and 100 ISK/h x 24 = 2,400 ISK/day (`REBUILD_MIN_GAIN_PER_DAY`). Alternative = best of the other preference, else next candidate.
- Recipe ranking assumes Command Center level 4 when the skill never loaded (`ASSUMED_RANKING_CC_LEVEL`, `planAdvice/ranking.ts:27`); fit of a ranked layout is ONE source, `RecipeLayout.fit` (decision `20261006-085250`); heads stepped down per P2 until it fits.
- Planet slots = `1 + Interplanetary Consolidation level`, max 6 (`planetSlotsModel.ts:8`, hand-maintained; unread skill = 1 slot with `assumed`). Free slots = max(0, allowed - used).

### 6.6 Best to build (`planRecipes.ts`, `planAdvice/ranking.ts`)

- Recipe = a P1 or P2 one planet makes from its own ground (never raw P0, never P3+). Each recipe is scored per hosting planet type; the pilot's owned type when one hosts it, else best host. ISK/day is after customs and sales tax at the sell market.
- Verdict vs the best P1 the same planet type sells: better / same (within 5%, `NET_TOLERANCE`) / worse; the reference product itself is flagged `isReference`.
- Rank order: fits the pilot's CC first, then lowest needed CC level, then ISK desc, tier asc, type id (`byFitThenValue`). Unpriced recipes are dropped from ranking and counted. `bestAnywherePerDay` counts fitting rows only.
- Store: filter any/p1/p2 (`?fb.filter`), Show more (`?fb.mode=all`).

### 6.7 Chain estimates and whole-account plan

- `chainEstimate.ts`: capacity search over goal rate: start 0.25 units/day, double up to 20 times (`MAX_DOUBLINGS`) while `reachesInFull` (no shortfalls, every goal >= 1-1e-9), then 6 bisection steps (`BISECT_STEPS`); keeps the best rate reached (greedy solver is not monotone). Figure = plan `netPerHour` x 24 (absolute, not Lift: hypothetical colonies have no Baseline). Nothing bought unless `allowBuy`. Statuses: estimated / needs-price / no-plan. 2 raws per planet assumed for a hypothetical planet (`RAWS_PER_PLANET`).
- `accountPlan.ts:191` (generator, yields after each solver search so UI can slice at 30 ms, `runSliced.ts`): stage 1 apart (each colony on its best pick), stage 2 buying (each colony may run any candidate from bought inputs; best of stage 1/2), stage 3 hauling (greedy rounds: candidate chain over free colonies; gain = what used colonies earn under it minus what they earned after stage 2; take the biggest positive gain, lock its colonies, repeat). A chain with non-positive gain is never taken. Candidates narrowed to 4 per tier (`CANDIDATES_PER_TIER`, `accountPlanModel.ts`). The haul stage runs only with "I will haul between my planets" on. Unknown colonies counted as 0, never guessed.

### 6.8 Other engine modules

- `stopTier.ts`: best tier for ONE planet; candidate = products whose whole P0 closure the planet yields (a P2 needing a P0 the planet cannot extract is never recommended); raw selling (tier 0) is itself a candidate; extra ECUs on the same P0 scaled by 0.8 (flat conservative placeholder, issue #957). Score is colony ISK/h = blocks x chain.targetPerHour x per-unit margin (forgetting `blocks` once reported one factory's earnings for twelve). No link charge in this module (caller passes an honest budget).
- `network.ts` (ADR 0012): colonies together; supply allocated greedily by ISK/h per factory until an input runs out (not provably optimal; an exact solve is a small LP, not worth a simplex); returns `unallocated`; margin from `chainCost` (P1 floor, single-planet) so customs stay in one place. P3+ not in it; bigger chains cover those.
- `colonyCapacity.ts`: extraction slots = ECUs on one P0 + basics refining to P1 on the spot (one basic eats 6,000 P0/h: 3000 per 1800 s); raw P0 never leaves the colony; `runningToday` accepts what a colony already runs without a model check. `factoryBalance.ts`, `colonyEarnings.ts`, `extractionUpgrade.ts` (feed an idle factory vs remove, Powergrid fit), `nearestPlanetTypes.ts` (BFS over gates).

## 7. Notifications, alerts and other surfaces tied to PI

| Surface | Detail | Code |
| --- | --- | --- |
| Alert `planetaryExtractionDone` | Edge-triggered when a colony newly reads idle (soonest `expiry_time` passes); feed + scheduled push; push copy hedged ("Extraction due to stop"; may have been restarted); alert group `watch`; default channels both; scope `getCharacterPlanets`; link target `/planetary-industry`; retracted when programs were replaced before expiry | `src/features/notifications/eventEntries.ts`, `pollDomains/copy/colonies.ts`, `engine/notificationDiffs/pi.ts`, `alertGroups.ts` |
| Alert `planetaryExtractorExpiring` | Per-program, lead time chosen in Settings (24/12/6/1 h, `eventThresholdFields.ts`); alert group `warning`; delivered up to 72 h ahead via Projection even with the app closed ("always shows the real expiry" hint) | `eventThresholdFields.ts`, `events.ts`, `en.json` `extractorExpiringHint` |
| Overview Planetary widgets | Status and next extractor runs across characters | `src/features/overview/widgets/data/planetaryModels.ts`, `data/boardData.ts`, `data/boardSeverity.ts` |
| Characters table `pi` column + card attention chip | Per-character PI status from cached colonies; expired always wins over a stale cache | `src/features/character/rosterAttention.ts`, `characterColumns.ts` |
| Character row context menu | "PI" jumps to `/planetary-industry` for that character | `CharacterRowContextMenu.tsx` |
| Calendar board | One row per running extractor program (clock source) | `calendarBoardSources.ts` |
| Item menu "PI Plan" | On plannable PI items; opens Plan (`?type=`) or adds a goal when already on Plan | `ItemContextMenu.tsx`, `piPlanLink.ts` |
| Item detail modal | Planetary commodity also shows its schematic (`pi.json`) | `ItemDetailModal.tsx` |
| Build Plan make-or-buy marker | Planetary recipes (decision `20260902-202708`, `20260904-230515`) | `features/industry/recipes.ts` |
| Settings | Industry section holds `PiSettingsForm showSellAt`; Notifications section holds the expiring lead | `routes/Settings.tsx` |

## 8. Cross-cutting UI rules

- Design: `docs/design/pi-redesign.md`. Interaction grammar: `docs/DESIGN.md` §6c.
- A colony row is one button. Product names that are links open the Map's product; system names that stand on their own open Place Info (`PlaceLink`).
- Item actions not drawn as buttons (market, Show info, Open in EVE) sit in the row menu.
- One side panel or dialog at a time, except Place Info, which opens over a panel.
- A figure with no honest source is left out, not estimated (decision `20261222-202335`).

## 9. Tests and e2e (behaviour hints)

Unit tests beside each module (`*.test.ts[x]`); route test `src/routes/PlanetaryIndustry.test.tsx`. e2e: `e2e/piColonies.spec.ts`, `piPlan.spec.ts`, `piMap.spec.ts`, `piStates.spec.ts`.

## 10. Persistence, sync and scopes (one place)

| Data | Key / store | Scope | Default / values | Read by |
| --- | --- | --- | --- | --- |
| Colony list + per-colony pins | ESI cache rows `planets`, `planet:<id>` (`data.ts`) | per character, Dexie | 403 = reauth, no cache fallback (`skipCacheOnAuthFailure`); detail fan-out 3 on `char-industry` | all tabs |
| Sell market (hub and sell percent), buy tiers P1-P3, haul-between-planets opt-in, `hubChosen` | Dexie setting `piSettings` (`piSettings.ts`) plus the PI entry of the page hub and percent stores (`features/market`) | device | hub = default Trade Hub; percent 100 (any other is treated as buyback); no buy tiers; opt-in off. Legacy `piMarketSourcing` / `piGoalPlanner.priceHub` migrated on first read | every tab |
| Restart cadence, haul cadence | `piCadence` | device | 1/2/3/7/14 days; 1 and 1. One record, rejected whole if invalid | Plan, Colonies, Show me how |
| Assumed extractor rate (P0/h), raw types per colony | `piGoalPlanner` | device | 6,000 /h; 1 or 2 (default 2). Set in the PI settings form | advice on every tab |
| Rebuild preference (most ISK / least hauling) | `piPlanPreference` | device | `isk` | Plan, Map |
| Colony step + rebuild ticks | `piPlanTicks` | device | none; pruned when a step vanishes (not while prices are down) | Colonies, Plan |
| Planned extra factories | `piPlannedFactories` | device | none | Colonies, Plan, Map |
| Idle factories marked as expected | `piColonies.idleExpected` | device | none; cleared when the idle count changes | Colonies |
| Characters shown on Colonies | `characterFilterPicks.planetaryIndustry` (first visit seeded by the old `piColoniesShowAlts`), `?scope=` | device | the Settings default | Colonies |
| Expiring-soon window | `sync.piExpiringSoonHours` (legacy `piExpiringSoonHours`) | synced | 1/6/12/24 h, default 24 | Colonies |
| Customs rate override per system and per colony | `sync.piCustomsRates`, `sync.piColonyCustomsRates` | synced | none | Plan, Map, Colonies |
| Planet richness pick per colony | Dexie `planetRichness` (Firestore `planetRichness`) | synced | none = every resource counts | Plan, Map, Colonies advice |
| Goals, off-colonies, tab, question, product, planet, colony | URL (`goals`, `off`, path, `q`, `fb.*`, `product`, `planet`, `colony`, `highlight`) | per tab/URL | `type` is a one-shot seed | route |
| Planet / schematic names | global static cache (`names.ts`, stale after `STALE_AFTER.static`) | device | public endpoints, no scope | all tabs |
| Hub prices | Fuzzwork via `loadMarketSnapshot`, 15 min TTL (`planPrices.ts`) | device |  | Plan, Map, Colonies |

The supply run's days and left-out colonies are not saved.

Missing scope -> page banner, Colonies "log in again", Plan/Map keep working off SDE + market (scope and cites: section 1). Skills used (read via `loadCorrectedSkills`, queue-corrected, min of trained and active, #1236): Command Center Upgrades (2505), Customs Code Expertise (33467), Interplanetary Consolidation (2495), Accounting. Skill read needs `esi-skills.read_skills.v1`; without it every skill reads null and is shown as assumed, never as fact.

## 11. States per surface

| Surface | Loading | Empty | Error / refused | Stale / cached |
| --- | --- | --- | --- | --- |
| Route | spinner until hydrated and the default tab is chosen | no active character -> `/characters` | 403 -> `GrantBanner` above tabs | `DataAgeBadge`, `CachedNotice` |
| Colonies | spinner | "No colonies yet" + link to Plan | "log in again"; `EsiDidntAnswer` + Retry; "can't work out quick wins" line | data age in each opened row; alts cache-only |
| Plan / Improve, Best to build | spinner | no colonies -> button to Best to build; none-fit lines | "needs prices"; load failed |  |
| Plan / Make a product | spinner | no goals | plan failed `EmptyState`; ISK hidden without prices |  |
| Map | spinner | "no match" in the list | failed / `PricesUnavailable` / `EsiDidntAnswer` |  |

Phone: the Map stacks the product list over the detail and draws the chain as a list; the whole map scrolls sideways.

## 12. Why (decisions to link)

- ADR 0005 (`docs/adr/0005-planetary-scope-consent-wording-and-pi-v1-scope.md`): state the scary consent wording plainly where the scope is chosen (the Planets caption in the custom-permissions dialog); v1 trusts only install-fixed fields; superseded in part by 0011 for the payload.
- ADR 0011 (`docs/adr/0011-pi-advisor-cpu-powergrid-budget-and-throughput.md`): CPU/PG not pin count; per-colony `upgrade_level`; infrastructure block in `pi.json`; throughput as a second budget, shipped without `contents[].amount`.
- ADR 0012 (`docs/adr/0012-pi-advisor-advises-across-colonies.md`): `network.ts`, material is shared supply, greedy and says so.
- Research: `docs/research/pi-cpu-power-mechanics.md` (base CC 1,675 tf / 6,000 MW identical on all 8 planet types; per-level table from EVE Uni; ECU 400/2,600; head 110/550).
- `20261222-202333` (one question per page; replaces the Plan-first tab order, Plan listing quick wins, colony status filters, row links and the Map drawer and board), `20261222-202334` (one shared planned factory), `20261222-202335` (figures with no source are left out).
- Earlier decisions (`docs/context/decisions/`), some replaced in part by the above: `20261004-231402-pi-plan-tab-becomes-a-goal-planner-measured` (Lift over Baseline), `20261005-114103-pi-section-becomes-plan-map-and-colonies-tabs`, `20261005-123211-pi-recommendation-model-stoptier-scorer-absolute-income-stalled`, `20261005-183720-retire-the-pi-advisor-accepted-feature-drops`, `20261005-210502-pi-route-is-ungated-one-banner-above-the`, `20261005-220209-pi-map-follows-plan-preference-plan-filters-not`, `20261005-235706-pi-hubchosen-flag-gates-nearest-hub-suggestion`, `20261006-001359-planet-richness-override-narrows-a-colonys-advice`, `20261006-085250-pi-fit-has-one-source-the-rankings-own`, `20261006-094549-pi-quick-wins-spend-a-colonys-room-once`, `20261006-095530-pi-p3-and-p4-get-a-multi-planet`, `20261006-154532-pi-plan-bigger-chains-p3-and-p4-recommended`, `20261006-170236-pi-find-best-lists-p3-and-p4-chains`, `20261006-181246-find-best-ranks-what-the-pilot-can-make`, `20261006-194428-pi-find-best-plans-the-whole-account-chains`.

## Interview Q&A

1. **What are Baseline and Lift now?** Baseline is every colony selling its best P1; Lift is a plan's net minus that, so raw material is never priced at zero. The engine still uses them (`goalPlan.ts`, `accountPlan.ts`, `planBest.ts`). The pages no longer headline a Lift.
2. **How is Baseline computed and when is it 0?** Best fitting extraction option per colony scored `p1/h x (bid x (1 - salesTax) - taxRate x 400)`. If even the best nets <= 0 it is ok with no slots = 0. An unpriced P1 in any option makes it `needs-price`. `baseline.ts:46`.
3. **Does the app trust `contents[].amount`?** Only in the forecast, which simulates forward from the colony's `last_update`, and not at all after 14 days. Extractor rates and budgets come from install-fixed fields (ADR 0005).
4. **What exactly is the decay model?** CCP's `calculateExtractorValues`: per 900 s bar `qty/(1+0.012t)` times `1+0.8*max(mean of three cosines,0)`; whole cycles only. A 14-day program's last day is 8.8% of its first; `qty x cycles` overstates by ~150%. `extraction.ts`.
5. **What makes a colony "Needs a look"?** Trailing-24h output under 35% of first-day output on EVERY projectable program; or storage fills before the haul; or idle factories. A judgement threshold, not a game rule. It is shown as a group only when there is something to do.
6. **Where does the CPU/Powergrid budget come from, and why not the skill?** Its own `upgrade_level` indexes a 6-row table (`pi.json`, hand-maintained L1-5). The skill is only the ceiling; using it would overstate headroom. `colonyBudgetModel.ts`, ADR 0011.
7. **How are links charged and why the longest hop for a new link?** `(15+0.2km, 10+0.15km)` at level 0 per link, km from pin lat/lon on the planet's own radius; a new link uses the colony's longest existing hop so "what fits" is a floor. `linkCost.ts:42`.
8. **How does Make a product decide a goal can't be met?** One `planGoals` solve across all goals names the shortfalls; each is put to the goal that needs that raw. A solo solve only separates "can't be made" from "doesn't fit beside the others".
9. **Why is a Quick win's ISK missing for "storage"?** It is a saving (income lost to a full launchpad), shown as "keeps" and excluded from the adds total. `planAdvice.ts` `isSaving`, `totalQuickWins`.
10. **How do Plan, Map and Colonies stay consistent?** One `buildPlanAdvice` model, one set of factory offers and one saved planned-factory choice.
11. **Why do P3/P4 show an estimate?** One-planet recipes are P1/P2 only. P3/P4 come from `estimateChain`'s capacity search over goal rate, net ISK/day, nothing bought. `chainEstimate.ts`.
12. **What does "I will haul between my planets" change?** It lets Best use of all your planets haul between colonies (`piSettings.haulBetweenPlanets`, off by default). The bigger chains list on Best to build does not depend on it.
13. **How does the whole-account plan avoid recommending worse than today?** Three stages (apart, buying, hauling); a chain is taken only when its gain over the previous stage is positive; greedy, biggest gain first. `accountPlan.ts`.
14. **How are customs computed for a chain?** Per planet boundary: export `units x colonyRate x tierValue(5/400/7,200/60,000/1,200,000)`, import 0.5x on the receiving colony; same-planet hops free. Rate default 10% highsec minus 1 point per Customs Code Expertise level, 0 in player space. `chain.ts`, `customsRate.ts`.
15. **Why is a factory counted idle though it has a schematic?** Nothing on that planet extracts its raw material, so it can never run (`feedableColony.ts`).
16. **Why is a colony row one button?** Decision `20261222-202333`: names in the row are not links; opening it gives the steps, facts and the links to Plan and Map.
17. **What is a "Reset Run"?** Colonies whose expiries fall within 90 minutes of each other (one sitting); used by the Overview. `colonyBatches.ts:6`.
18. **What is the default for planet slots when skills are unread?** 1 (`1 + level`), flagged `assumed`. `planetSlotsModel.ts`.

## Improvement ideas

- Sync sell hub, buy tiers, haul opt-in, cadences and planned factories (currently device-local) through `syncedSettings.ts`.
- Verify the unverified link-level modifier (`1.4^level`, `1.2^level`) against a colony with upgraded links; replace the hand-maintained CC L1-5 table when CCP exposes it.
- Model the longer-program-starts-lower yield effect (research doc section 4) once a primary source exists.
- Remove the dead `/planetary-industry/advisor` plumbing once the redirect has aged out.
- Optimal (LP) allocation for `network.ts` and `accountPlan.ts`, to measure the greedy gap on real accounts.

## Observed gaps (facts from code/docs only)

- Storage fill and starvation are estimates: rates from install-fixed fields, stock from the colony's last opened state. Throughput check compares whole-colony flow to one link, over-reporting by design.
- Network engine (ADR 0012): greedy allocation; P3+ out of scope; routes inside a colony are not modelled there.
- CC upgrade table levels 1-5 are hand-maintained from EVE University, not derived from the SDE (`scripts/build-sde.mjs`, ADR 0011).
- Hub prices only (Fuzzwork, 15-min cache); an unpriced type is absent, not zero.
- Customs: POCO owner tax is not in ESI; player-owned space assumes 0%; unknown skill assumes 10% highsec.
- Alt colonies are cache-only and can be days old; their ISK is estimated with skills unknown.
- Sell market and cadences are device-local while customs overrides, richness and expiring window are synced.
- Extractor-expiring push is hedged and may fire for programs already restarted in game.
- `EXTRACTOR_HEADS_MAX = 10` and the 12,000 / 10,000 m3 storage figures come from a secondary source / SDE dump.
- Make a product's solver is greedy; a P1 rationed by a scarcer input is not reported as a gap.
- A sale with no buy order is valued at the ask.

## What viewers ask

### How do I keep track of my PI?

Go to PI, then **Colonies**. It shows what needs doing now, which extractors are ending, and quick wins on the planets you already have.

- Page: `/planetary-industry/colonies`
- Login: needed
- Also asked as: pi, planetary, planets, colonies, extractor
- Answer id: `pi-colonies`

### What should I make with PI?

Go to PI, then **Plan**. Choose to improve your planets, see what is best to build, or start from a product. The **Map** tab shows which planets and materials each product needs.

- Why: It compares everything with simply selling your raw output, so it only suggests a change that beats what you do today.
- Page: `/planetary-industry/plan`
- Login: not needed
- Also asked as: pi plan, what pi to make, best pi, p4, p2, new to pi
- Answer id: `pi-plan`
