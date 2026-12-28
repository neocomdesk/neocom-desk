# Scope decisions — Sell plan: slow seller threshold, any gain by default

_Recorded 2026-12-06._

- **A slow seller needs more than 7 days of regional sales to clear its quantity** (`SLOW_SELL_DAYS`, Sold/day from the region's 30-day file). An item with no sales there is slow; with no Sold/day data loaded, nothing is. Slow sellers get a slot only after every fast seller and always carry a Slow tag. The 7 days is fixed, not a setting.
- **The minimum gain to list defaults to any gain** (0 ISK), so the copy menu keeps listing every item that pays more listed until the pilot sets one. Its unit (ISK or percent over the next best route) is remembered on the device.
- **Free order slots are the skill limit minus all open orders** (buy orders take slots too) for the active Character. The pilot can type over it for the session; empty goes back to the read figure. Unknown (no grant) means no cap.
- **The copy menu and the Sell plan share one plan**, settings included, so the menu's Sell order list stops at the free slots and Wait items are in no copy list.
- **"Sell everything now" is session-only**, for a jump clone run: it is never remembered, so a later visit does not dump stock by surprise.
- **Wait has no Copy list**: nothing in it can be acted on now.
