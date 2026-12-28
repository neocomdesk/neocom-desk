# Scope decisions — Sell plan reprocesses and lists the minerals

_Recorded 2026-12-28._

- **Each stack takes whichever pays most after fees**, out of: listed as it is (the undercut less sales tax and broker fee), reprocessed with the minerals listed (less the same two), reprocessed with the minerals sold to buy orders (less sales tax), sold now (the buy total less sales tax), or turned in. Reprocessed values are after reprocessing tax. Ties go to selling now, or to listing as it is.
- **The plan ignores the Price Basis.** It prices both sides itself, so a pilot has nothing to set before opening it.
- **Minerals a build uses come out of To buy** and need no order. The rest are listed or sold now. A listed mineral takes one order slot however many stacks yield it, and a slow mineral makes its stacks slow.
- **A listing that would net nothing or less is never offered**, so a broker-fee minimum cannot turn a cheap stack into a loss. Stacks with no route are named under Left out of the plan rather than dropped.
- **The assumptions sit in the plan's header** (hub, yield, tax, minimum gain, free slots) and are the same stored settings the rest of the app reads, not copies of them.
