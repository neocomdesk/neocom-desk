# Planetary Industry · review and third iteration

[First concept](https://github.com/neocomdesk/neocom-desk/blob/b902f4b3eef8625f8ce86a6cc2ba92a350bbfb51/docs/design/mockups/pi-clarity/README.md) · [Second concept](https://github.com/neocomdesk/neocom-desk/blob/295108cf1d0e1ba7263c9953b13d633ace61e635/docs/design/mockups/pi-clarity/README.md)

Run `npm run storybook` and open **mockups → PiClarity**. Each tab has a phone story. Switch tabs within the story to carry a proposed change across views.

## What a returning pilot would miss

The second concept made side-by-side comparison easy. It also removed familiar ways to check whether data was current, decide when to log in and discover unfamiliar products. This pass keeps the desktop inspector, restores those entry points and puts Colonies first.

| Workflow | What worked | What was lost or confusing | Revision |
| --- | --- | --- | --- |
| Logging in | Deadlines were prominent. | The same restart appeared in the roster, the schedule and the inspector. A storage percentage alone gave no deadline. | Group each colony once by urgency. Show the next Reset Run, estimated time to fill, snapshot age, action and daily output. |
| Managing alts | The roster was easy to scan. | The selected pilot was the only one represented. | Include an alt with an owner label. The badge follows that choice. Financial estimates remain scoped to the main pilot. |
| Choosing what to build | Goal editing and the proposed income stayed together. | The prototype skipped customs, colony exclusions and the opportunity cost of selling P1. A new-planet ranking looked like advice about an existing colony. | Restore controls, separate the P1 alternative and label the generic ranking. The Improve view gives ordered in-game steps. |
| Learning a chain | An inspector exposed quantities and cycles. | Two product buttons replaced the whole catalog. There was no way to discover downstream products. | Search 68 recipes and 15 raw resources, follow inputs or downstream uses, inspect the sample network or open the app's whole map. |
| Trusting the figures | The planning estimate reacted to changes. | The market, refresh, help and settings were missing from most tabs. | Keep them in a shared header. Label the sample snapshot. Refresh changes only the simulated freshness indicator. |

## Try it

1. **Colonies** — include alts, filter to due resets, select IV and check a task. Checkmarks are local notes. They do not reset an extractor or clear its ESI status.
2. **Map** — search Viral Agent, select Biomass, trace its input, then follow a downstream use. Try My production and Whole map.
3. **Plan** — with the default target, enable extra inputs. Inspect the [proposed comparison](scenario.png) and follow Supply run. Each daily delivery includes 480 Toxic Metals and 480 Chiral Structures. Change customs or exclude IV to see the impact.

## Review before implementation

- **Preserve live operations.** Wire the production snapshot, freshness warnings, real refresh, extractor alerts, character switching, reset preferences, row menus and in-game links. Keep unknown data distinct from healthy status. The examples here cover populated states.
- **Preserve planning depth.** Keep arbitrary goals, per-colony customs overrides, planet finding, actual yields, skills, pin feasibility, alternatives, rebuild instructions and the full hauling breakdown. The sample planner demonstrates Robotics and Coolant only. The P1 comparison, prices and one-planet rankings are illustrative.
- **Preserve exploration.** The full board uses the existing map component and PI recipes. Live prices, colony-specific ranking, adding hypothetical planet types and market links still need the production data providers.
- **Validate at scale.** Review many alts, long product names, unavailable prices, empty accounts and loading states before shipping.

The left column uses the existing route fixtures with placeholder images. The right uses the sample scenario. Phone shots show the first viewport. The dashed outline identifies the proposed chain component in Storybook.

## Plan

Keep both product targets and colony assignments beside the daily comparison. Improve walks through a concrete change to IV. Best to build compares alternative one-planet products. Fees, prices and haul frequency stay one level down.

| Current | Proposed |
| --- | --- |
| ![Current Plan at 1440px](before-plan-1440.png) | ![Proposed Plan at 1440px](plan-1440.png) |
| ![Current Plan at 390px](before-plan-390.png) | ![Proposed Plan at 390px](plan-390.png) |

## Map

Use the product list, the selected chain and the recipe inspector together on desktop. The focused view shows up to two input stages at a time. [Open the whole-map screenshot](whole-map.png).

| Current | Proposed |
| --- | --- |
| ![Current Map at 1440px](before-map-1440.png) | ![Proposed Map at 1440px](map-1440.png) |
| ![Current Map at 390px](before-map-390.png) | ![Proposed Map at 390px](map-390.png) |

## Colonies

Sort the grouped roster by launchpad use or filter to upcoming resets. The supply list reflects the proposed plan while current status stays fixed.

| Current | Proposed |
| --- | --- |
| ![Current Colonies at 1440px](before-colonies-1440.png) | ![Proposed Colonies at 1440px](colonies-1440.png) |
| ![Current Colonies at 390px](before-colonies-390.png) | ![Proposed Colonies at 390px](colonies-390.png) |
