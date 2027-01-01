# Scope decisions — Hub fill series is a go for station trading at Jita, Amarr, Dodixie (issue #8039)

_Recorded 2027-01-01 · issue #8039._

Rerun with `node scripts/verify-hub-fills.mjs --to 2026-12-31 --cache <dir>` (read-only: public day files and ESI history).

- **Verdict for #8046: go at Jita, Amarr and Dodixie; no-go for a ranked list at Rens and Hek.** The bar: at most 2% of type-weeks over ESI volume, and a row shown one week still has a row the next at least 80% of the time. Agent judgment, with the 80% picked after seeing the numbers; Amarr and Dodixie (80% and 81%) only just clear it. Rank order does not separate the hubs: among rows present both weeks, the slower side's week-to-week rank correlation is 0.79 to 0.93 at all five, partly because unit rates differ by orders of magnitude between types.
- **Data.** 29 full UTC days, 2026-12-03 to 2026-12-31, every hub-day covered at least 1,410 of 1,440 minutes. Per hub, 150 types spread evenly over the ISK ranking of types that filled on both sides at some point in the period, so the shares of types below are of that sample, not of all types. Sell plus buy fills against ESI `markets/{region}/history` volume, in the four 7-day windows ending 2026-12-31 (3,000 type-weeks).
- **The error is one-sided.** 6 of 3,000 type-weeks (0.2%) had more fills than the region's volume by over 5%, none above 600 units; single days, 1.9%. How far the series undercounts cannot be measured: ESI is region-wide and includes citadels and other stations. Hub fills were 35% of regional units pooled and 57% at the median type-week (10th to 90th percentile: 12% to 96%). The buy/sell split cannot be checked either, as ESI history has no sides; sell fills averaged at or above buy fills in 99% of type-weeks that had both.

| Hub     | Over ESI | Median share | Both sides filled in the week | Row gone the next week | Slower side, median change | Rank correlation |
| ------- | -------- | ------------ | ----------------------------- | ---------------------- | -------------------------- | ---------------- |
| Jita    | 0.2%     | 53%          | 69%                           | 17%                    | 66%                        | 0.92             |
| Amarr   | 0.2%     | 62%          | 66%                           | 20%                    | 66%                        | 0.93             |
| Dodixie | 0.2%     | 67%          | 67%                           | 19%                    | 83%                        | 0.84             |
| Rens    | 0.3%     | 37%          | 54%                           | 28%                    | 100%                       | 0.79             |
| Hek     | 0.2%     | 66%          | 56%                           | 32%                    | 93%                        | 0.83             |

- **Conditions on the go.** The figure is "filled at least X a day", never exact sales: at the three go hubs a typical slower-side rate moves by two thirds or more the next week. Average at least 7 days, scaled by coverage. 14 days is steadier where it was measured (both sides for 82% to 83% of sampled types at the three go hubs; Amarr loses 11% of rows instead of 20%) but rests on only two windows. A side with no fill gives no row.
- **Vanished is never added to fills, and bounds nothing.** Fills plus all vanished units came to 1.9 times regional volume at Jita and 2.1 at Amarr, so most vanished units are not sales. At Rens they still came to under half of it.
- **PLEX (44992) is compared with its own market region, 19000001, not the hub's.** The hub's region history reports none. Over the same days the five hubs' PLEX fills were 12% of 19000001's volume. The script leaves it out of the sample.
- **Per-user consumers (my orders, my stock) stay the shape, not a global top-N list** (owner, issue #6891). #8046 asks for a list every pilot sees; if it ships, its PR replaces this bullet.
- **Unchanged limits.** 30-minute snapshots hide a fill and relist inside one interval; private structures and ranged buy orders placed elsewhere are not seen.
