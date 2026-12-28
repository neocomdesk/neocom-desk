# Scope decisions — Sell plan reprocesses and lists the minerals

_Recorded 2026-12-28._

- **Each stack takes whichever pays most after fees**, out of: listed as it is (the undercut less sales tax and broker fee), reprocessed with the minerals listed (less the same two), reprocessed with the minerals sold to buy orders (less sales tax), sold now (the buy total less sales tax), or turned in. Reprocessed values are after reprocessing tax. Ties go to selling now, or to listing as it is.
- **The plan ignores the Price Basis.** It prices both sides itself, so a pilot has nothing to set before opening it.
- **Minerals a build uses come out of To buy** and need no order. A mineral from the rest is listed only when that nets more than selling it now (or the pasted stack of the same type is already listed), at the pasted stack's prices when there is one; otherwise it is sold now. A listed mineral takes one order slot however many stacks yield it. A mineral no stack reserved a slot for takes a spare one if it clears the minimum gain on its own.
- **Slots go to the biggest gain per order first**, since a reprocessed stack can need several.
- **A stack that yields nothing is never reprocessed.** Units left under one portion stay in the hangar and are on no list.
- **The Reprocess step shows no ISK total.** Its minerals are counted in the steps that sell or keep them. Reprocessing Tax is ISK, so mineral quantities and sale proceeds are not reduced by it; it lowers the Reprocess figures that routes are chosen on.
- **A listing that would net nothing or less is never offered**, so a broker-fee minimum cannot turn a cheap stack into a loss. Stacks with no route are named under Left out of the plan rather than dropped.
- **The assumptions sit in the plan's header** (hub, yield, tax, minimum gain, free slots) and are the same stored settings the rest of the app reads, not copies of them.
