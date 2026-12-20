# Scope decisions — Discord settings live on their own Director-only corp page (issue #7633)

_Recorded 2026-12-20 · issue #7633._

- **Discord settings are their own page, Corporation › Discord (`/corp/discord`), shown only to Directors.** The connection is corp-wide, so it fits under no one feature's settings tab (SRP, Vetting), and Settings › Corporation holds device defaults, not shared corp configuration. A Members tab would have inherited Members' `track_members` scope gate, which a Director's roles alone do not need. The gate is a new `canConfigureDiscord` capability (Director, roles scope), like `canConfigureSrp`.
- **A reopened page with a live code shows the code but not the bot link.** `getDiscordInstallCallable` keeps no install URL, and Cloud Functions are not deployed with the app, so step 1 offers New code (which drops the old one) rather than a server change.
- **The page polls every 5 seconds while a code is live, and stops at connection or expiry.** Each poll re-checks the Director role live; a faster poll would spend ESI for nothing over a 15-minute code.
- **With no `VITE_DISCORD_APPLICATION_ID` in the build, the page says Discord isn't available instead of offering Start connecting.** Local dev and the e2e build have none.
