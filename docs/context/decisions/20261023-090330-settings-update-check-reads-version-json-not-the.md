# Scope decisions — Settings update check reads version.json, not the worker install

_Recorded 2026-10-23._

- **Settings' update status comes from the build's `version.json`, not from the service worker finishing its install.** The build emits `{ release }`; Settings fetches it (`no-store`) and compares it with the running `__APP_RELEASE__`. Same is `current` with no worker work; different is `available` at once, with `registration.update()` started in the background. Waiting on the install made the check read "Checking…" for the whole precache download (up to 20 s). An unreadable file (offline, dev, a host without it) falls back to asking the worker and waiting on its install, as before.

- **`available` can now precede the worker being installed.** "Update now" (`forceUpdate`) already waits on the install, so it applies correctly; it just may take a few seconds on a slow link. A `version.json` that briefly runs ahead of `sw.js` shows `available` for a build the worker cannot yet find; the next check settles it.

- **`version.json` is deliberately not precached** (`globIgnores`): a precached copy would be served by the worker and never change until the very update it is meant to announce.
