# Scope decisions — Discord structure alerts and timer reminders (issue #7637)

_Recorded 2026-12-20 · issue #7637._

- **Structure alerts ride the alerts poller, like applications.** Attack, fuel low (StructureFuelAlert), fuel out (StructureServicesOffline), low power and reinforced (shields or armor down) notifications from any polled Alerts Grant are relayed to the structures channel. The relaying Character's Corporation is read from public ESI; a Corporation with no structures channel is skipped. The post key is the structure id, kind and notification time, which every officer's copy shares, so two officers post once.
- **A reinforcement stores a timer and reminds one hour before it ends.** `discordTimers/{corporationId}_{structureId}_{endMs}` holds the end (notification time plus `timeLeft`). The 15-minute `dispatchProjections` run posts a reminder (at-most-once, key `timer-...`) for timers ending within an hour and deletes timers more than an hour past their end. Reminders are only posted for structures an officer's Alerts Grant has reported.
- **Posts name the structure type and system, never the structure.** Player structure names need a docking-rights token; the post links to `/corp/structures`.
