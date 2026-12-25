# Scope decisions — The Discord kill feed posts only the corporation's losses

_Recorded 2026-12-21._

- **The feed reads zKillboard's losses for the corporation and posts nothing else.** Kills are dropped. The victim's corporation is still checked against the Install.
- **A post ends with a link that opens the killmail window in Neocom Desk,** not zKillboard, and carries no File SRP line.
- **The stored feed key stays `kills`,** so existing Installs keep their channel.
- **EVE's corporation killmail endpoint is not used.** It needs a Director's `esi-killmails.read_corporation_killmails.v1` stored on the server. A loss nobody uploaded to zKillboard is not posted. **Changed 2026-12-24 by ADR 0038 (`docs/adr/0038-a-director-may-lend-a-login-that-reads-corporation-killmails.md`):** a Director can opt in to it, and the losses it finds are posted too.
