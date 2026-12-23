# Planetary Industry · review and fourth iteration

[Previous design and audit](https://github.com/neocomdesk/neocom-desk/blob/0f751a34e182cc68d994237e8a6bc75588cc941e/docs/design/mockups/pi-clarity/README.md)

Run `npm run storybook` and open **mockups → PiClarity → Colonies**. Switch tabs inside the story to carry your changes across pages.

## What a returning pilot needs

| Question | Visible immediately | On demand |
| --- | --- | --- |
| When should I log in? | Affected colonies, next action, reset deadline and time until storage fills | Filter by pilot or preview [reminder timing](alerts.png) for each pilot. |
| What should I haul? | Next run and delivery quantities | Change the interval and check [cargo volume for each leg](haul.png). |
| What changes my income? | Current and proposed daily estimates next to goals | Adjust [customs for one colony](customs.png), exclude a supplier or inspect the effect of extra inputs. |
| Can I build something else? | Focused recipe and its inputs | [Try a product](trial.png) on [phone](trial-mobile.png) or desktop, test one extra planet, find nearby systems and expand factory requirements. |

## Try it

1. Open **Reset alerts** and set the main pilot to 30 minutes. The reminder falls at 13:45 EVE for the 14:15 expiry. Switch to Mira to isolate her next reset.
2. Search for **Viral Agent** in Map and choose **Try this product**. Set 100 units a day. Add an oceanic planet to cover Planktic Colonies and find nearby systems. Turn on **All stages** to inspect the production chain. The trial leaves the active plan intact.
3. In Plan, enable extra inputs to raise Robotics from 54 to [72 units a day](scenario.png). Open **Supply run** and switch to two days. Check the load for each leg before picking a ship. Return to Plan and exclude IV to see what depends on it.

## Scope for design review

- The sample roster, reminders, checklists and refresh stay local. No alerts are sent and no EVE actions are performed. Pilot filtering changes the roster. Hauling and finances use the main pilot.
- Trial recipes, factory counts and system searches use the app's PI data. Planet types indicate possible sources. Actual yield, power, routing and available factory space still need checking in EVE.
- The financial example covers Robotics and Coolant. Prices, P1 comparisons and rankings are illustrative. Full rebuild optimization, saved multi-product scenarios and live market integration are outside this mockup.
- Before shipping, check empty and stale accounts, larger rosters, unavailable prices, in-game links and existing row actions.

The left column uses the existing route fixtures with placeholder images. The right uses the sample scenario. Phone shots show the first viewport. The dashed outline identifies the proposed chain component in Storybook.

## Plan

Keep both product targets and colony assignments beside the daily comparison. Improve ranks changes to existing colonies. Best to build compares alternative one-planet products. Fees, prices and haul frequency stay one level down.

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
