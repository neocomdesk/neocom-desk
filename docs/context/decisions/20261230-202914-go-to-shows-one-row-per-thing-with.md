# Scope decisions — Go to shows one row per thing, with its actions

_Recorded 2026-12-30._

- **A ship or item is one row.** The Assets, Ships and Market items groups became "Items & ships". Its other destinations are actions on the row: Fit, Show info, Market, Assets, Corp assets and Build, each only when it applies.
- **Enter opens, first that applies: the pilot's setting, the page they are on, then Fit for a ship and Show info for an item.** Two synced settings, one for ships and one for items, default Automatic. There is no per-page setting and no ranked list.
- **A Build action says "New Build Plan" or "Open Build Plan",** because the first one writes a plan.
- **A ship opened from Go to lands on the Ship Info window's Fitting tab.** Opening a hull on the tree still starts on Attributes.
- **The actions are options of the same listbox, not buttons inside a row,** so focus stays in the search box. Right and Left move between them.
- **Enter waits while a group that can outrank the top row is loading.** Pilots, corporations, alliances and LP Stores load late, rank last and are not waited for.
- **Corp assets counts come from the active Character's cached Corp Assets only,** and only with the role that reads them.
