# Scope decisions — Appraisal shows net-of-fees totals, listing one tick under best sell (issue #1426)

_Recorded 2026-09-24 · issue #1426._

- **The listing net undercuts the best sell by one legal price tick, via the
  price-tick engine's `undercutPrice` (issue #1421), not the raw best-sell
  price itself.** Listing at the exact best-sell price does not win the sale;
  listing one tick under it does, so that is the number fees should apply to.
- **Broker fee is charged once per row, at its 100 ISK minimum, on the listing
  net only.** One pasted type is one listing, the same "per stack listed" rule
  `ownedStockSale` already applies to a Build Plan material and
  `20260914-213119-lp-offer-profit-nets-market-fees-one-redemption.md` already
  applies to an LP offer redemption. The instant-sell net charges sales tax
  only: filling a standing buy order lists nothing.
- **The app always has an active Character, so there is no gross/net toggle
  and no base-rate fallback** — the two net chips render only once
  `AppraisalOutcome.accountingLevel`/`.brokerRelationsLevel` resolve
  (non-null), which happens on the same `appraisePaste` round trip that
  already loads Character Modifiers. While that is in flight the whole result
  panel is still in its existing loading state, so the chips are never shown
  computed off an untrained (level 0) skill that just has not loaded yet. The
  share page (`AppraisalShared.tsx`) has no Character at all and stays gross,
  unchanged, per the ticket's explicit out-of-scope list.
