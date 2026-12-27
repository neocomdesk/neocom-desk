# Scope decisions — Price history draws daily open buy and sell prices from a daily snapshot

_Recorded 2026-10-18._

- **The history chart gets separate Buy and Sell lines, not one daily average.**
  ESI's `/markets/{region}/history` only records trades (average, high, low,
  volume, order count), so it cannot say what the buy and sell orders stood at.
  A new series of daily _open_ prices does: the highest buy order and the lowest
  sell order standing at the end of each UTC day. ESI history stays the source
  of the volume bars, the per-day tooltip and the table; the open series adds
  the lines. Where a region or item has no open series (an untracked region, or
  before the backfill reaches it) the chart falls back to ESI's average line as
  today.
- **Source: EVE Ref's twice-hourly market order snapshots**
  (`data.everef.net/market-orders/`, every order in every region). Fuzzwork has
  no history endpoint (only current aggregates), and ESI's own order endpoint
  is the live book, not a past day. One snapshot per UTC day is read: the last
  one of the day, so the figure is that day's final price.
- **A scheduled function `syncMarketOpenPrices` (daily) folds that snapshot into R2 (`20261018-201511`), at the hub station rather than region-wide (`20261019-004148`); a one-off backfill script seeds the past.** The five Trade Hubs are tracked. A region outside them still draws on the chart from ESI history alone. The
  backfill script is deleted once it has run (it lives under `scripts/` with a
  header saying so).

- **The history panel gets a series select, "Buy / Sell", "Buy", "Sell".** With
  several regions compared, two lines per region quickly crowds the chart;
  picking one side halves it. The Market tab in Show info and the Market
  Browser's Price History are the same component, so both get it.
- **Item Detail's Market tab has no hub picker.** Compare regions picks the
  regions outright: the first pick is the main line and the summary, the rest
  overlay it.
- **Cost:** `syncMarketOpenPrices` is one more Cloud Scheduler job past the free
  three (eleven scheduled functions in the deployment).
