# Scope decisions — Discord channel price alerts and daily report (issue #8048)

_Recorded 2027-01-01 · issue #8048._

- **`/alert price`, `daily`, `list` and `remove` need Manage Server,** checked on every use because a server can override a command's default permission. Replies are shown only to the caller.
- **Alerts belong to the server and bot, not to a corporation.** They live in `discordChannelAlerts`, server-only, and no Discord Install or Discord Link is needed. A server holds at most 20, price and daily together.
- **A price alert reads the hub's lowest sell from Fuzzwork** on the `dispatchProjections` tick, as Scheduled Push price alerts do. There is no fallback source: with no price the alert keeps its state.
- **It posts once per crossing,** with the app's crossing rule. A new alert already past its target posts at the next tick. A send that fails is retried; a missing channel or missing permission counts as posted.
- **The daily report reads the Open Price snapshot,** posts per channel once per UTC day from 12:00, one line per item: latest sell, change from the day before, and where it sits between the 90 day low and high (0% is the low). It says the snapshot's date.
- **The job stops after two minutes** and starts at a different server each tick, so it cannot starve the jobs after it.
- **Posts mention nobody.** No new Cloud Function export.
