# Scope decisions — Hauling is one global ISK per m3 rate on bought volume (issue #7901)

_Recorded 2026-12-26 · issue #7901._

- **The pilot types one ISK per m³ rate, in Settings › Industry.** It is global, synced and off by default. No per-plan rate, rate card, collateral percent or courier-contract price: those differ for every pilot and the app cannot prove them.
- **It charges the packaged volume of what is bought.** Owned units and parts built here carry none; a built part is charged for the inputs bought for it, only for the share of its runs the plan uses, as its material cost is. Blueprints carry none.
- **It applies wherever a plan's cost shows**: the plan, groups, Compare, break-even, Ranked and Market-Wide. Make-or-buy advice and Auto Build compare delivered prices, so they agree with the plan.
- **Hauling the product is a separate opt-in.** "Buying it instead" and the products a group buys carry no hauling.
- **Production Log, Invention Plans and LP store offers do not use it.** The log records what was paid.
