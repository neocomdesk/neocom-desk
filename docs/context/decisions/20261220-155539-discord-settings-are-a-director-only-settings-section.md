# Scope decisions — Discord settings are a Director-only Settings section (issue #7633)

_Recorded 2026-12-20 · issue #7633._

- **Discord settings are a Settings section, Settings › Discord (`/settings/discord`), shown only to Directors; there is no Corporation › Discord page or nav entry.** Shawn's review of PR #7646 placed the connection with the app's other setup rather than as a corp page of its own. The section sits beside Corporation in the Defaults group, is hidden (not locked) unless Corp Access is `ready` with the new `canConfigureDiscord` capability (Director, roles scope alone, like `canConfigureSrp`), and is hidden from a Visitor. Opened by URL without the role it says only Directors connect Discord. In the command palette the tab is listed only with that capability.
- **A reopened section with a live code shows the code but not the bot link.** `getDiscordInstallCallable` keeps no install URL, and Cloud Functions are not deployed with the app, so step 1 offers New code (which drops the old one) rather than a server change.
- **The section polls every 5 seconds while a code is live, and stops at connection or expiry.** Each poll re-checks the Director role live; a faster poll would spend ESI for nothing over a 15-minute code.
- **With no `VITE_DISCORD_APPLICATION_ID` in the build, the section says Discord isn't available instead of offering Start connecting.** Local dev and the e2e build have none.
