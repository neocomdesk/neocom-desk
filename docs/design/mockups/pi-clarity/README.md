# Planetary Industry · three starting points

Design proposal for review. Run `npm run storybook` and open **mockups → PiClarity**. Each tab has a desktop and phone story. Use the tabs inside a story to carry the goal across views.

Try **Plan → View chain → Review plan → Set goal to 54 → Colonies**. At 72 Robotics per day the factory needs 240 of each input. Only 180 Consumer Electronics are available, enough for 18 batches of three. At 54 the extra delivery disappears. Expand a planet for the in-game action.

The left column uses the app's test fixtures, which replace item art with black placeholders. The right uses an illustrative five-colony scenario. Compare the order of information, not the figures. The dashed outline marks a proposed component for review.

## Plan

The mode picker, goals, colony controls and assumptions separate the target from the answer. Put attainable output directly under the target. Give the pilot two choices when supply falls short, inspect the chain or lower the goal. The other two planning modes remain in the selector.

| Current | Proposed |
| --- | --- |
| ![Current Plan at 1440px](before-plan-1440.png) | ![Proposed Plan at 1440px](plan-1440.png) |
| ![Current Plan at 390px](before-plan-390.png) | ![Proposed Plan at 390px](plan-390.png) |

## Map

The full network asks pilots to read prices, planet types and five tiers together. Start with the selected product and the two inputs that determine output. Stack them on a phone. Keep upstream recipes and exploration by planet type one level deeper.

| Current | Proposed |
| --- | --- |
| ![Current Map at 1440px](before-map-1440.png) | ![Proposed Map at 1440px](map-1440.png) |
| ![Current Map at 390px](before-map-390.png) | ![Proposed Map at 390px](map-390.png) |

## Colonies

Today’s check and the colony rows repeat timers. Show the next resets in deadline order once, with the action and planet together. Keep healthy colonies and hauling separate. On an all-clear day, show the next Reset Run and its time in place of the urgent list.

| Current | Proposed |
| --- | --- |
| ![Current Colonies at 1440px](before-colonies-1440.png) | ![Proposed Colonies at 1440px](colonies-1440.png) |
| ![Current Colonies at 390px](before-colonies-390.png) | ![Proposed Colonies at 390px](colonies-390.png) |

## Questions for review

- Would pilots without an active goal prefer to start Map in the full planet explorer? Keep the existing network and what-if tools accessible there.
- Is the next reset enough on a quiet day, or should estimated daily ISK stay visible?
- Should the last-used planning mode open by default?

The stories cover the main decision on each populated tab. They use local sample data, fixed Robotics targets and illustrative rankings. Production work would retain the existing planner, multi-goal editing, full map, character filters, freshness and settings controls. No live calculations, saved preferences or EVE actions change here.
