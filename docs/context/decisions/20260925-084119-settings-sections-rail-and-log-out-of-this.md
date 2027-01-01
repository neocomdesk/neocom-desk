# Scope decisions — Settings sections rail and log out of this device

_Recorded 2026-09-25._

- **The old General anchors still resolve.** `/settings/general` is no longer a section, so `TabRoute` sends it to Display; a `#shortcuts` or `#corp-access` hash on it is then carried on to Shortcuts or Permissions.
- **"Log out of this device" logs out of every Character on this browser and touches nothing remote.** It is `removeCharacter` over the whole roster with the remote purge off, so a Character's local rows, cached game data, notifications and tokens go, while the synced defaults and the sync configuration in `db.settings` stay. Logging a Character back in pulls their plans again. Where sync is configured, it first tries one push per Character (eight seconds at most each), so an edit waiting on its debounce is not lost. Where it is not, the panel says plans stored only here are deleted. With no Character left the app goes to the login page on its own.
