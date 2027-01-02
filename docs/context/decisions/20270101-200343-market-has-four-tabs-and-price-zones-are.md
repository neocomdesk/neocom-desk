# Scope decisions — Market has four tabs and price zones are marks and an alert, not a page (issue #8045)

_Recorded 2027-01-01 · issue #8045._

- **Four tabs: Browse, My trading (Orders, History, Stock), Find ISK (Station, Hauling), Appraisal** (owner). A tab with more than one view carries a compact switch inside that view's own toolbar row; a second strip under the tabs read as tabs in tabs (owner). Every view keeps its own path, `/market/<view>`, so links, notifications and the command palette are unchanged. Seven tabs in one row was the rejected alternative.
- **No Price zones page** (owner). A Quickbar row 20% or more under its 90-day median shows that figure in place of "vs paid" (one percentage a row) and the list can be ordered by it; Assets has a "vs 90d" column, amber from +20%. The Overview Price watch card gets no rows.
- **A Price Zone is the item panel's rule.** 20% or more from the 90-day median, with 30 traded days.
- **The zone alert is off until ticked in Settings > Notifications, runs only in the open app, and follows the active Character.** It fires when a Quickbar item moves low, or a held one high, and opens that item in the Browser. Held items stay on the device; assembled items and blueprint copies are left out. Closed-app zone alerts belong to the Discord DM ticket.
- **Ready to sell is a chip in Assets, not a tab or widget** (owner). It checks held types 100 at a time, most ISK first, and always says how many of how many it checked.
- **At most 100 history reads per list, each cached for a day.** The alert reads the Quickbar first, then holdings by value; Assets reads the most valuable stacks in view.
