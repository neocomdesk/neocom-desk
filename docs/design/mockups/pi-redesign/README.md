# Planetary Industry: three calmer pages

Source: `src/mockups/PiRedesign.stories.tsx` (`mockups-piredesign--*`). Sample pilot with six colonies. Most ISK figures come from the app's engine at Jita prices; Command Center load, rebuild step wording, alt colonies, least-hauling totals, the rebuild alternative, the price spike, thin sales, every figure under Best use of all your planets, customs office stock, the dry-out and fill forecasts, some storage details and Tanoo I's existing Coolant factory (and so the supply run and its hours left) are illustrative. Recipe amounts and volumes are the game's.

Not chosen yet. This is the fourth version, with the features the third left undrawn. The second combined the first with ideas from a separate `PiClarity` mockup, which is not in this repo (supply run, blocker with its fix, have against need, clock times).

## The idea

Each page answers one question. Everything else is one click away.

| Page | Question |
|---|---|
| Colonies (now first) | What do I do when I log in? |
| Plan | What should my planets make? |
| Map | How is it made? |

## What is wrong today

- **The same fact appears many times.** One restart shows in the tab badge, the hero, "Log in next", the row button and the expanded fixes.
- **Two names for one thing.** Colonies says "Small fixes", Plan says "Quick wins", and both list them.
- **Buttons that do not do what they say.** RESTART and FIX only open the row (`ColonyRowView.tsx`).
- **Plan lists the same planets three times.** Specific product repeats the same customs editor once per colony.
- **Find best shows everything at once.** It is 4,429 px tall on a desktop and 13,123 px on a phone.
- **The Map draws every link faintly.** Following one product means tracing wires that cross.

## Size, before and after

| View | Height 1440 | Words 1440 | Height 390 |
|---|---|---|---|
| Colonies | 1156 to 900 | 397 to 182 | 2186 to 1222 |
| Plan, Improve my planets | 1208 to 900 | 384 to 85 | 2198 to 900 |
| Plan, Best to build | 4429 to 1140 | 1852 to 213 | 13123 to 1510 |
| Plan, Make a product | 2634 to 900 | 1109 to 130 | 6482 to 920 |
| Map | 1221 to 900 | 284 to 315 | 1619 to 1173 |

900 is the test window, so a view at 900 needs no scrolling. Most of the Map's words are its product list. The mockup hides detail behind rows, "Show more" and closed sections; it is not all deleted. The mockup shots also have the permission banner dismissed. Checked at 1440, 1024, 768 and 390 with no sideways page overflow.

## Where everything went

| Today | Proposed |
|---|---|
| Hero, "Log in next", status counts, row button | One headline and three groups: Do now, Quick wins, Running |
| RESTART / FIX button | Plain text saying what to do; the row opens the steps |
| Small fixes (Colonies) and Quick wins (Plan) | Quick wins, on Colonies only; Plan links there |
| Storage, extractor, Command Center, data age | In the opened row |
| "Needs a look" for an idle factory with no ISK to gain | Running |
| Haul frequency picker | Page settings; Plan's Hauling section says what it is set to |
| "Nearest hub: Rens", Sell at Rens, Keep Jita | In the hub picker, opened from the price line |
| "What we can't see" footer | Removed; each opened row says how old its figures are |
| Extractor and storage bars | Text. Every row shows when the extractor stops; storage shows only when it fills first |
| Alts' colonies | "Show alts' colonies", off by default |
| Unchanged planets on Plan | Closed "Leave as they are" |
| Most ISK / least hauling | A toggle beside the headline; it changes which planets to rebuild |
| Hauling numbers | Closed "Hauling" section |
| Find best table | Top 5 rows, then Show more; the P1 / P2 filter stays |
| What if I add a planet?, planet slots | One row per planet type you lack: what it unlocks and what you gain. A click opens the planet finder |
| Bigger chains, "I will haul between my planets" | Three rows on Best to build. A click shows where each raw material comes from |
| Factory supply run | On Colonies, shown only when one planet feeds another. Copy Multibuy is for buying the inputs instead of hauling them |
| Customs editor per colony | One "Planets and customs" section |
| Sell at strip | The hub in the price line at the foot of each page |
| Map wires | One product's chain; "Whole map" keeps the overview in five columns |
| ISK figures on the Map | P1 and P2 show one only when one of your planets can make it alone; P3 and P4 show theirs marked "Est., multi-planet, needs hauling" |
| Map planet filter | One select: what my planets can make, what I make now, everything, or one planet type |

## How the pages connect

The second Coolant factory is one choice shared by all three pages. Ticking it on Colonies or Plan updates the supply run, the goal and the Map. In a real build it would be saved with the plan.

## What opens where

| Opens as | Used for |
|---|---|
| In the row | A colony's steps and facts, a rebuild checklist |
| Side panel | Reading or setting something beside the page: a bigger chain, adding a planet, Show me how, planets and customs, what is rich on a planet, New to PI? |
| Dialog | One pick or the settings: Add a product, the gear |
| Place Info | Any system name that stands on its own, such as a planet finder result or Jita in a hauling row (`PlaceLink`: accent text, underlined on hover) |
| Another tab | A product's chain opens the Map; "Plan this product" opens Plan |

Only one opens at a time, except Place Info, which opens over a side panel and returns to it. The Jita in the price line keeps its dashed underline because it changes the hub, not because it opens a place. Colony names such as Tanoo I still open their row.

Escape closes Place Info first, then the side panel. That needs the shared `SlideOver` fix, which ships in its own PR (#7779).

To fix before building: on a phone, the shared side panel can hide a dialog opened over it from screen readers. It marks the page behind it `aria-hidden`, and the dialog sits in that page.

## Features checked against today

Every feature of today's three pages was listed from the code and given a verdict.

**Drawn again after the check:** tickable rebuild steps with progress and Command Center load, price warnings, what is rich on a planet, copy and download template, idle factories on purpose, customs per planet, leaving a planet out of the plan, the planet finder, the settings dialog, New to PI?, the made mark.

**Restored in this version:**

| Feature | Where | When it shows |
|---|---|---|
| Best use of all your planets | Improve my planets, a closed section that says how much more it makes | Most ISK is on and a mix beats each planet on its own |
| Thin sales | Beside the price warning, in Best use of all your planets, and (like the price warning) under a goal | You would sell a large share of what the region trades |
| Extractor alert offer | One line at the foot of Colonies | Until accepted or dismissed |
| Fill and dry-out forecast | "What happens next" in an opened colony | Something fills or runs dry before the extractors stop; otherwise one line says nothing does |
| Customs office stock | An opened colony | The pilot has stock there |
| Copy Multibuy | Factory supply run header | Always; it follows the days picked |
| Hauling per leg, everything a product needs, CSV and Excel export | Closed sections of Make a product | On opening the section |
| Your own layout as a template | Show me how | One of your colonies already makes it |
| Skyhook note | Add a planet | A system found is nullsec |
| Alt not loaded | Under the colonies | Alts are shown |
| Logged out, no colonies, ESI failed, no prices, loading | In place of the page content | As needed |

Without prices, every ISK figure is hidden; the to-do list and Make a product still work. Today's banner also says haul volumes are hidden, but volumes don't need prices, so that wording should change. Offline uses the same banner with its own line. With no colonies, Best to build still ranks one-planet setups and the Map shows every product without "yours" marks.

**Kept in the build, not drawn:**

- Supply run with several factory colonies: the tick list that leaves a colony out, and the "no details" and "not loaded" warnings. The sample pilot has one.
- The customs office "could not be read" line, the planner's own load and plan errors, "colonies can't be measured yet", and the lines for alts with no colonies or no access.
- Old links and `?product=` links keep working.

**Dropped on purpose:**

- Colony status filters: the three groups do that job for six planets.
- The Map's planet toggles, trying several missing types at once, pick ranks and wires on the whole map.
- Route facts strip (lowsec and nullsec chips, jumps). Route risk belongs in Hauling, but is not drawn there yet.
- "Better or worse than the simplest pick" lines and per-product Command Center badges in the list; Show me how has the level.
- "What we can't see" footer; each colony says how old its figures are.

## UI/UX pass on the combined version

- Each blocker sits under its goal with its fix. The separate "What to change" panel repeated it, so it is gone.
- "What if I add a Lava planet?" opens the Lava side panel.
- The Map marks Water as stopped when Tanoo I's extractor is, so it agrees with Colonies.
- Storage shows in a row only when it fills before the extractor stops. It stays dim if your haul comes first.
- ISK sits top right on every phone card. Chain items can be tapped on a phone as on a desktop.
- The Map list scrolls to the selected product. An empty goal asks for a number.

## New components

`Headline`, `Tier`, `OpenRow`, `Facts`, `PriceLine` (`piRedesignParts.tsx`), `SupplyRun`, `GoalRow`, `AddPlanet`, `PickRow`, `ChainDiagram`, `BestMix`, `Forecast`, `AlertOffer`, `RebuildChecklist` (in the page files and `piRedesignRebuild.tsx`), the two tables in `piRedesignTables.tsx`, the empty states in `piRedesignStates.tsx` and the panels in `piRedesignOverlays.tsx`. The smaller rows, pickers and lists inside those files are mockup code too, built from the app's own primitives. They have no dashed "New component" frames: nearly every row would carry one, which would hide the density this mockup is about.

## Decide before building

1. **Which product is best for a planet?** Today's Plan and Map pick Viral Agent for Tanoo VI; Find best ranks Biomass higher. Plan and Map score the pilot's own colony, Find best a generic planet. The mockup still shows both.
2. **How much can the pilot gain?** Make more says one planet is worth changing (+698.5K a day). Specific product says switching every colony to its best P1 gives +7.9M a day. The mockup leaves out the second figure, and today's "less than selling P1" comparison that rests on it.
3. **Older decisions this changes:** where Quick wins live, tab order, idle-factory status, and where the hub and hauling settings sit. Each needs a new decision file.

## Screens

| | Today | Proposed |
|---|---|---|
| Colonies | ![](today-colonies-1440.png) | ![](new-colonies-1440.png) |
| Colonies, 390 | ![](today-colonies-390.png) | ![](new-colonies-390.png) |
| Improve my planets | ![](today-plan-1440.png) | ![](new-plan-improve-1440.png) |
| Improve my planets, 390 | ![](today-plan-390.png) | ![](new-plan-improve-390.png) |
| Best to build | ![](today-find-1440.png) | ![](new-plan-best-to-build-1440.png) |
| Best to build, 390 | ![](today-find-390.png) | ![](new-plan-best-to-build-390.png) |
| Make a product | ![](today-goal-1440.png) | ![](new-plan-make-product-1440.png) |
| Make a product, 390 | ![](today-goal-390.png) | ![](new-plan-make-product-390.png) |
| Map | ![](today-map-1440.png) | ![](new-map-1440.png) |
| Map, 390 | ![](today-map-390.png) | ![](new-map-390.png) |

Opened states: [goal covered](new-plan-make-product-planned-1440.png), [a colony](new-colony-open-1440.png), [alts shown](new-colonies-with-alts-1440.png), [a rebuild under way](new-plan-improve-progress-1440.png), [least hauling](new-plan-least-hauling-1440.png), [whole map](new-map-whole-1440.png), [a bigger chain](new-panel-bigger-chain-1440.png), [add a planet](new-panel-add-planet-1440.png), [Show me how](new-panel-show-me-how-1440.png), [planets and customs](new-panel-planets-and-customs-1440.png), [what is rich](new-panel-richness-1440.png), [add a product](new-dialog-add-product-1440.png). Each has a `-390` twin.

Restored features: [best use of all your planets, opened](new-mix-open-1440.png), [hauling and needs tables](new-tables-open-1440.png), [forecast and customs office stock](new-office-open-1440.png), [your own template](new-panel-show-me-how-own-layout-1440.png), [Skyhook note](new-panel-add-planet-nullsec-1440.png), [no colonies](new-state-no-colonies-1440.png), [no colonies on Plan](new-state-no-colonies-plan-1440.png), [logged out](new-state-logged-out-1440.png), [ESI failed](new-state-not-read-1440.png), [no prices](new-state-no-prices-1440.png), [no prices on Plan](new-state-no-prices-plan-1440.png), [Map with no colonies](new-state-no-colonies-map-1440.png). `state-loading` is a story only. Each has a `-390` twin. System links: [Place Info over the planet finder](new-place-panel-add-planet-1440.png), with a `-390` twin.
