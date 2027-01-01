# Scope decisions — Settings groups by what a section changes, Pages replaces Defaults (issue #8022)

_Recorded 2027-01-01 · issue #8022._

- **Four groups.** Preferences (Display, Notifications). Pages, where pages start from (Industry, Planetary Industry, Market, Moon mining tax, Fleets, Travel). Corporation (Corporation, Discord). Account & data (Permissions, Sync & privacy, Backup & removal, App & storage, Activity log). "Defaults" was dropped as a group name: it held settings that are not defaults. Ids `characters`, `device`, `dataAge` and `offline` are gone and redirect; `characters` goes to Discord, because the Discord bot's sent messages link it, or to Display when Discord would be empty. A group with no visible section is not drawn.
- **A setting sits with what it changes.** Default characters shown is on Display; SP extraction monitoring is on the "SP extraction ready" notification event, so a ticked alert can never silently do nothing; analytics is on Sync & privacy; export, import, log out and delete share Backup & removal; updates, install, offline and cached data share App & storage.
- **Paths.** Settings › App & storage › Install this app; Settings › Backup & removal › Delete all data; Settings › Sync & privacy › Analytics.
- **Panel titles.** A section that can hold more than one panel titles every panel; a single-panel section titles none. Device-only panels and fields are marked "This device only.".
- **No tab bar: a grouped rail of sections, each a path segment** (`/settings/<id>`), so a section can be linked and Back works.
- **Corporation is hidden from the rail unless the active Character can reach a corporation, and its URL says so** instead of showing an empty page.
