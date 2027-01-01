# Scope decisions — Hub fill series is a go for station trading at Jita, Amarr, Dodixie (issue #8039)

_Recorded 2027-01-01 · issue #8039._

Rerun with `node scripts/verify-hub-fills.mjs --cache <dir>` (read-only: public day files and ESI history).

- **Verdict for #8046: go at Jita, Amarr and Dodixie; no-go for a ranked list at Rens and Hek.** The bar is at most 2% of type-weeks over ESI volume, and a week-to-week rank correlation of the slower side's rate of at least 0.65. Agent judgment, and the 0.65 was picked after seeing the numbers; Amarr (0.654) only just clears it.
- **Data.** 29 full UTC days, 2026-12-03 to 2026-12-31, every hub-day covered at least 1,410 of 1,440 minutes. Per hub, 150 types spread evenly over the ISK ranking of types that filled on both sides. Sell plus buy fills against ESI `markets/{region}/history` volume, in 7-day windows (3,000 type-weeks), fills scaled by covered minutes.
- **The error is one-sided.** 6 of 3,000 type-weeks (0.2%) had more fills than the region's volume by over 5%, all on tiny counts; single days, 1.9%. How far the series undercounts cannot be measured: ESI is region-wide and includes citadels and other stations. Hub fills were 35% of regional units pooled and 57% at the median type-week (10th to 90th percentile: 12% to 96%). The buy/sell split cannot be checked either, as ESI history has no sides; sell fills averaged at or above buy fills in 99% of type-weeks that had both.

| Hub     | Over ESI | Median share | Both sides filled in the week | Slower side, median week-to-week change | Rank correlation (top third) |
| ------- | -------- | ------------ | ----------------------------- | --------------------------------------- | ---------------------------- |
| Jita    | 0.2%     | 53%          | 69%                           | 66%                                     | 0.83 (0.95)                  |
| Amarr   | 0.2%     | 62%          | 66%                           | 66%                                     | 0.65 (0.78)                  |
| Dodixie | 0.2%     | 67%          | 67%                           | 83%                                     | 0.69 (0.76)                  |
| Rens    | 0.3%     | 37%          | 54%                           | 100%                                    | 0.51 (0.64)                  |
| Hek     | 0.2%     | 66%          | 56%                           | 93%                                     | 0.50 (0.57)                  |

- **Conditions on the go.** The figure is "filled at least X a day", never exact sales, and the list ranks better than any one number predicts: a typical slower-side rate is two thirds higher or lower the next week. Average at least 7 days, scaled by coverage. 14 days shows both sides for 83% of types at Jita and Amarr (69% and 66% at 7) and lifts Amarr's correlation to 0.80, but rests on only two windows. A side with no fill gives no row.
- **Vanished is never added to fills, and bounds nothing.** Fills plus all vanished units came to 1.9 times regional volume at Jita and 2.1 at Amarr, so most vanished units are not sales. At Rens they still came to under half of it.
- **PLEX (44992) is compared with its own market region, 19000001, not the hub's.** The hub's region history reports none. Over the same 29 days the five hubs' PLEX fills were 12% of 19000001's volume. The script leaves it out of the sample.
- **The one outlier of the 4-day check did not recur.** Lifetime fills booked on reappearing orders (#7173) showed in no sampled type-week.
- **Per-user consumers (my orders, my stock) stay the shape, not a global top-N list** (owner, issue #6891). #8046 is a list every pilot sees and conflicts with this; it must replace this bullet when it ships.
- **Unchanged limits.** 30-minute snapshots hide a fill and relist inside one interval; private structures and ranged buy orders placed elsewhere are not seen.
