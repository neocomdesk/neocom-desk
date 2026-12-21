# Scope decisions — Officer checks read the current corporation

_Recorded 2026-12-21._

- **`esiIdentityReader` takes the corporation from `/characters/affiliation/`, not from `/characters/{id}/`.** The public character record is cached for up to 24 hours while the roles read is at most an hour old. A pilot who had just founded a corporation was read as a Director of their old one, and connected a Discord server to an NPC corporation. The same pairing guarded every officer check: Corp Tax Book, SRP, vetting, fleets, Discord and Collectors.
- **A character in an NPC corporation has no officer roles,** whatever the roles read says.
- **A gap of about an hour remains,** the cache time of the affiliation and roles reads themselves.
