# Scope decisions — New YouTube uploads are posted to Discord by a job

_Recorded 2026-12-30._

- **New @neocomdesk videos, Shorts and finished streams are posted to the Discord #youtube channel by a GitHub Actions job (`public-data-discord-videos.yml`), not a third-party bot.** It reads the uploads playlist with the YouTube API key the help-videos job already uses, because the channel's RSS feed returned a 503 when tried. A live or scheduled stream is posted only once it has ended. What has been posted is a list of video ids in R2 rather than a publish-time window, since a stream can finish long after its timestamp.
- **The dispatch Worker starts it every 30 minutes.** GitHub started the daily schedule hours late; the schedule stays as a fallback.
