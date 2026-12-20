# Scope decisions — Cheaper nearby lists the pilot's player structures (issue #7624)

_Recorded 2026-12-19 · issue #7624._

- Sources: corporation structures with an online manufacturing service (needs the role; silent without it), then structures any Character on the device ran a manufacturing job in during the last 90 days (longer than the 30-day service window, so a pause does not hide a structure). Nothing new is synced.
- Corporation data vetoes job data: a corporation structure that is offline for manufacturing or not standing is never listed. No `online` structure state exists in ESI, so anchoring and unanchored states are excluded instead.
- The ISK figure for a structure row is the index fee only (the job's gross cost scaled by the two indices). Facility tax is never guessed.
- Build there on a structure row clears the facility tax and rigs. A Raitaru, Azbel or Sotiyo also sets the facility and Build Location; any other hull sets only the system and leaves the facility.
- The Star Map's Cheaper nearby line shows the same mark.
