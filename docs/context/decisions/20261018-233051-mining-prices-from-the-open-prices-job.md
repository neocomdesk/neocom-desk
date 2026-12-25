# Scope decisions — Mining prices from the open-prices job (issue #4277)

_Recorded 2026-10-18 · issue #4277._

> The mining pages read `open-prices/<typeId>.json` (`20261019-091155`); the `mining-prices/` month
> objects, their migration and their client read are retired.

- **`captureMiningPriceSnapshot` is retired; `syncMarketOpenPrices` produces
  the mining prices.** The open-prices job already streams EVE Ref's final
  daily order snapshot once a day, and that file holds every order for every
  mining type. A second job reading Fuzzwork every 6 hours bought nothing the
  snapshot lacks. The station fold (`functions/src/miningHubPrices.ts`) rides
  the same single pass over the download (`marketOrdersArchive.ts` feeds both
  folds from each row), so the 540 s job gains only a few R2 round trips, not
  a second download. The deployment drops to ten scheduled functions.
- **Station level, not region level.** Billing names a station ("Jita 4-4
  sell"), so the fold keeps the highest buy and lowest sell among orders whose
  `location_id` is the hub station, for the 555 `MINING_TYPE_IDS`. A side with
  no order is `null`; a type with neither side is left out; a hub with no
  priced type at all writes no day.
- **A buy order's `range` is ignored.** A region- or system-range buy order
  placed elsewhere does not count as a station buy, even though it would fill
  an order sold at the hub. This matches Fuzzwork's station aggregate, which
  groups orders by the station they are placed in and which the retired job
  read, and the repo's own rule (`orderBook.ts`'s `filterOrdersByLocation`,
  decision 20260929-235337). A range buy placed _at_ the station counts.

- **The `saved` tier is now the end-of-day price, not a day average.** The
  old job folded up to four Fuzzwork captures into a running mean for the
  day; the new day is the book standing at ~23:45 UTC. Moon Mining Tax and
  Corp Tax Book amounts for days published from now on can differ slightly
  from what the old average would have given. Late notices already sent keep
  their stored amounts: nothing here reprices them. Older days keep their
  migrated values.

- **A day the open-prices guards skip has no Hub Station Price either.**
  When `implausibleReason` or `shrunkRegion` stops a run, nothing is
  published for that day, mining included, and the tier chain falls back
  (live buy / sell for Tax). The open-prices backfill script does not pass a
  station fold, so it does not fill those days; adding that is a later change
  if such gaps show up. The old Adam4EVE gap-fill is gone with the job.
