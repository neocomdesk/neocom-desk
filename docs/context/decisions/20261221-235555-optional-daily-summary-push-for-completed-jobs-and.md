# Scope decisions — Optional daily summary push for completed jobs and extraction cycles (issue #5747)

_Recorded 2026-12-21 · issue #5747._

- **An opt-in daily summary may delay completed industry jobs and first extractor expiry only.** The owner reopened #5747 and asked to revisit #2871; this is a narrow exception to #2871 and to decision `20261008-183930`. Warnings, deadlines and every other event keep their existing path, and nothing changes while it is off.
- **The app picks each row's send time; the server holds it.** No personal alert history goes to the server: snooze stays on the device and the service worker applies it.
- **When every item is snoozed the device still shows one silent line.** Web push requires a visible notification, and WebKit revokes a subscription that shows nothing, which would also stop the urgent warnings.
