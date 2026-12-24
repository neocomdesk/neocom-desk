# Scope decisions — Show Info reports a corporation's or alliance's recent combat

_Recorded 2026-12-24._

- **It sits at the end of the Corporation and Alliance tabs of Show Info**, not on a page of its own: that
  window already opens from every corporation and alliance name in the app.
- **The daily kill index job works the report out**, one small file per shard
  (`kills/index/corporations-reports/`, `kills/index/alliances-reports/`). The largest alliances' own shards
  are 4 to 6 MB packed (measured 2026-12-24), too much to open in a window; a report shard is about 2 KB.
  It costs 1,280 more R2 writes a day, about 38,000 a month. NPC corporations get none.
- **It covers 90 days, without pods**: kills and losses in the last 30 days beside the 30 before, the eight
  ships used most, the five systems with most kills and losses, and hours by weekday.
- **"Common fit" is a condition, never a doctrine claim.** It needs three losses of that ship alike, by two
  pilots, and at least one in five of the latest 300 compared. The line beside it states the count, and the
  link opens the newest of those killmails. Fits are alike at 70% of modules, as on the pilot profile.
- **A kill counts once for each kind of ship the group flew on it**, so ship counts add up to more than the
  kills.
- **It replaces zKillboard's all-time ships** on those tabs when it has ships to show. Without a report the
  tabs stay as they were.
- Left out: a likely fleet commander and likely alts, which would name people on a guess.
