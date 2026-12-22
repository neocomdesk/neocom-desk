# Planetary Industry · desktop revision

[First mockups and original comparison](https://github.com/neocomdesk/neocom-desk/blob/b902f4b3eef8625f8ce86a6cc2ba92a350bbfb51/docs/design/mockups/pi-clarity/README.md)

Run `npm run storybook` and open **mockups → PiClarity**. Use the tabs inside a story to keep your changes. Start a fresh story to reset the sample.

The first draft made it easy to spot the next task but hid the evidence behind it. This version keeps related decisions side by side on wide screens, using the same controls in a single column below 1280px.

## Try a supply change

1. In **Colonies**, select Akiainavas IV. Inspect the next reset and available powergrid. Choose **Trace product**.
2. In **Map**, select Heavy Metals, Toxic Metals and Consumer Electronics to see the recipe at each step. Toggle **Supply extra inputs to IV**.
3. In **Plan**, compare 54 with 72 Robotics per day. At the sample Jita prices the extra output adds 1,011,900 ISK per day after estimated sales fees and purchased inputs. Try a lower goal or another market.
4. Open **Supply run**. With the extra inputs and a target of 72, a daily run includes 480 each of Toxic Metals and Chiral Structures. Change the haul interval to see the trip quantities.

The current app uses test fixtures with black image placeholders. The proposed screens use five sample colonies. The dashed outline is a Storybook review marker.

## Plan

Keep both product targets and colony assignments beside the daily comparison. Improve ranks changes to existing colonies. Find setups compares alternative one-planet products. Fees, prices and haul frequency stay one level down.

| Current | Proposed |
| --- | --- |
| ![Current Plan at 1440px](before-plan-1440.png) | ![Proposed Plan at 1440px](plan-1440.png) |
| ![Current Plan at 390px](before-plan-390.png) | ![Proposed Plan at 390px](plan-390.png) |

## Map

Trace two related branches from raw materials to the final product. Inspect any stage without losing the chain. The planet explorer switches recipes and the what-if control shares its state with Plan.

| Current | Proposed |
| --- | --- |
| ![Current Map at 1440px](before-map-1440.png) | ![Proposed Map at 1440px](map-1440.png) |
| ![Current Map at 390px](before-map-390.png) | ![Proposed Map at 390px](map-390.png) |

## Colonies

Keep the entire roster visible beside the Reset Run and the selected planet. Sort by launchpad use or filter to upcoming resets. The supply list reflects the proposed plan while extractor status and the current roster stay fixed.

| Current | Proposed |
| --- | --- |
| ![Current Colonies at 1440px](before-colonies-1440.png) | ![Proposed Colonies at 1440px](colonies-1440.png) |
| ![Current Colonies at 390px](before-colonies-390.png) | ![Proposed Colonies at 390px](colonies-390.png) |

## Scope for review

These are interactive examples with sample prices, recipes, pin budgets, timings and storage. Only the Robotics and Coolant chains are modeled. The comparison excludes customs, fuel and the value of self-produced materials. No data is saved or sent to EVE.

For a production design, retain the existing planners, the full PI network and what-if exploration, arbitrary products, character filters, alerts, freshness and settings. The review question is which of those tools need to remain visible alongside the current task.
