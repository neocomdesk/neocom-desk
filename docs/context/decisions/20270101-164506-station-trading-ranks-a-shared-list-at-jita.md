# Scope decisions — Station trading ranks a shared list at Jita, Amarr and Dodixie (issue #8046)

_Recorded 2027-01-01 · issue #8046._

- **A shared ranked list is the approved exception to "per-user consumers, not a global top-N list"** (owner, issue #6891, lifted for #8046). The pilot's budget, free order slots, skills and standings shape it: 2 slots an item, the budget split evenly over the items the slots can carry, and no rows with fewer than 2 free slots. With no budget entered the ranking differs between pilots only by fees. This also overturns the earlier rejection of a station trading finder (`docs/research/competitors.md`): regional history could not split buy from sell, the hub fill series can. Jita, Amarr and Dodixie only, on the go in `20270101-162434`.
- **The app reads a 7-day rollup, `hub-fills/<stationId>.json`, not the day files** (a Jita day is 735 KB). The hauling-books GitHub Action writes it once a UTC day from the newest seven days that each cover at least 12 hours, looking back 14; fewer than seven writes nothing. The app drops a rollup whose last day is more than 5 days old.
- **Both prices are clamped to what the week traded at.** Buy is one tick over the best buy order but never under the week's average buy fill; sell is one tick under the cheapest sell but never over the average sell fill. Agent judgment: on the five-hub books of 2027-01-01 the unclamped list was led by stink bids (a 0.06 ISK buy against a 4.7M sell).
- **A sell price over ten times the buy price drops the row as bait** (`STATION_TRADE_MAX_PRICE_RATIO`). Agent judgment: after the clamp, the rows left above it were salvage rigs and firework charges at 40 to 700 times.
- **PLEX is left out.** Its orders match across New Eden, so a station book is not its competition.
- **Known limits.** Profit a day assumes the pilot takes the whole slower side, so it is a ceiling. Relisting fees are not counted. Items that fill less than once a day stay listed, with that rate shown.
