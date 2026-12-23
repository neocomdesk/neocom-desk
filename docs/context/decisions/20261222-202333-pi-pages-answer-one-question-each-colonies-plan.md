# Scope decisions — PI pages answer one question each: Colonies, Plan, Map

_Recorded 2026-12-22._

Design and screens: `docs/design/mockups/pi-redesign/README.md`.

- **Each page answers one question, and Colonies comes first.** Colonies: what do I do when I log in? Plan: what should my planets make? Map: how is it made? Everything else is one click away. Colonies is the first tab. A pilot with no colonies still lands on Plan. This replaces "Plan is the landing tab" in 20261005-114103.
- **Quick wins live on Colonies only.** Plan links to them and says what they are worth. A rebuild's gain is still quoted against today, and quick wins still come first. This replaces "Plan lists every one before any rebuild" in 20261005-114103, and "Small fixes" is now called Quick wins everywhere.
- **Colonies has three groups instead of statuses and filters.** Do now is a colony that has stopped, is about to stop, or whose storage fills before the next haul. Quick wins is anything else with a gain. Running is the rest, including a colony with idle factories and nothing to gain. "Needs a look" (20261005-145233) stays an internal state, because Mark as expected depends on it. The tab badge counts the pilot's own colonies in Do now. An alt's colonies join the same groups with the pilot's portrait, instead of a block per Character (20261005-235457, 20261222-132404).
- **A colony row is one button.** The planet and product names in it are not links. Opening the row gives the steps, facts, "What else could it make?" (Plan) and "How is it made?" (Map). This replaces 20261006-093301. Item destinations (20261005-212941) stay in the menu.
- **What is rich on a planet is set in a side panel on Colonies**, still at `?planet=<id>`. An old Map link with `?planet=` goes there. This moves the drawer of 20261006-001359.
- **The Map draws one product's chain.** The whole map stays as an overview in five columns without wires. Planet toggles, trying several missing types at once and pick ranks are gone (20261006-162120, 20261006-210121, 20261005-220209).
- **Best to build shows the top five, then Show more.** Bigger chains and the planet types a pilot lacks are rows that open a side panel with the planet finder (20261006-154532, 20261006-170236, 20261006-194428, 20261203-120737).
- **The market picker is in one line at the foot of the page**, with the customs rate. It names a rate only when every colony pays the same, and says "assumed" when any rate is a guess. The nearest hub is a note inside the picker and never a prompt (20261005-235706, 20261121-093336). How often the pilot hauls is in the page settings.
