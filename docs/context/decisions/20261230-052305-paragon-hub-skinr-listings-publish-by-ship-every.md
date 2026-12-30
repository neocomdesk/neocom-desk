# Scope decisions — Paragon Hub SKINR listings publish by ship every hour

_Recorded 2026-12-30._

- **A public-data job keeps the index by hull, because ESI has none.** `GET /paragon-hub/skinr`
  names only a `skinr_id`; the hull is in `GET /cosmetics/skinr/{id}`. Browsing one hull from the
  browser would mean reading every listing (52 pages) and about 3,900 designs.
- **Hourly, on GitHub's own schedule, with no dispatch Worker cron.** Measured 2026-12-30: 224
  listings were added, changed or ended in 24 hours (nine an hour) with 4,039 on sale, and a listing
  can stay up 90 days, so a run that starts two hours late is still nearly right. The rate limit is not what sets the interval: listings
  allow 150 tokens per 15 minutes per caller, a normal run spends 4 to 6, and a full read spends 106.
- **The job follows ESI's cursor, and reads everything again once a day.** A full read takes over two
  thirds of a 15-minute budget, and runner IPs are shared, so it is not done hourly. The cursor, live
  listings and their designs are kept in `paragon-hub/state.json`. The daily read clears a listing whose
  ending the cursor missed, and keeps every read inside the 7 days ESI reports an ended listing for. It
  asks for no design again.
- **Names are cleaned before they are published.** Players write design and line names, so control and
  bidirectional characters and stacked accents are taken out, each stops at 100 characters, and one with nothing visible
  is empty. The app cleans them again as it reads a file.
- **The whole design is in the ship file, not only its id.** Packed as number rows it takes the median
  ship file from 0.9 KB to 1.4 KB gzipped (0.4 MB to 0.7 MB for all ships), and saves one ESI request
  for every design previewed. Numbers keep seven digits, as much as the 32-bit floats behind them
  hold. The reader gives the design back in ESI's own shape, which the ship viewer takes.
- **One object per ship, rewritten only when its content changes.** That is a handful of R2 writes an
  hour, so the cost that made contract offers use shards (`20261104-065346`) does not apply.
- **Seller and creator are published as Character ids.** ESI's public listing and design carry
  both. The seller is left out when it is the creator, which is about nine in ten.
- **Nothing is published from a partial read.** The index and ship files stay as they were when a
  listing page fails, when over 2% of listings have no design, or when the total falls below half of
  the last published total. The run fails so it is seen, and the next one carries on from its cursor
  (or, after a fall, reads everything again). The app hides an index older than a day.
