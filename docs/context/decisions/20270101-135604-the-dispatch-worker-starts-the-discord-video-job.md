# Scope decisions — The dispatch Worker starts the Discord video job every 30 minutes

_Recorded 2027-01-01._

- **`workers/public-data-dispatch` starts `public-data-discord-videos.yml` on its 30-minute cron.** GitHub started the daily schedule hours late. The schedule stays as a fallback.
