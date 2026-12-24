# Scope decisions — Improve starts from the fit's own price

_Recorded 2026-12-24._

- **An empty budget no longer means no limit.** Improve starts at the fit's price plus 25%, and at least 5M ISK on top, rounded up to three figures, so a 100M ship is not turned into a 5B one. A cap at the exact price would refuse almost every upgrade.
- **The suggested budget is shown in the field, never stored.** It is worked out per fit. A typed budget is still remembered for every fit. Clearing the field means no limit, for that fit only; the next fit starts from its own price again.
- **Applying swaps does not raise it.** The suggested budget is held while the drawer stays open on a fit, so repeated applies cannot ratchet it up. It moves only when the fit itself comes to cost more than the budget.
- **No price, no limit.** A fit whose price cannot be loaded, or with no priced part, is searched without a budget and says so. Parts without a price are left out of the total and the field says so. A swap out of such a part counts the full price of the new one against the budget. If the search's own prices fail to load, a suggested budget does not block the search but is not applied, and the results say so; a typed one still fails the search.
- **A bare hull gets no suggested budget.** There is no fit price to start from, and a quarter of the hull price would stop Improve from fitting it.
