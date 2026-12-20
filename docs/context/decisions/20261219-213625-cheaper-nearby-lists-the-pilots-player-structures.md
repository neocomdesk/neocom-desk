# Scope decisions — Cheaper nearby lists the pilot's player structures (issue #7624)

_Recorded 2026-12-19 · issue #7624._

- Sources: corporation structures with an online manufacturing service (needs the role; silent without it), then structures any Character on the device ran a manufacturing job in during the last 90 days (longer than the 30-day service window, so a pause does not hide a structure). Nothing new is synced.
- Corporation data vetoes job data: a corporation structure that is offline for manufacturing or not standing is never listed. No `online` structure state exists in ESI, so anchoring and unanchored states are excluded instead.
- The ISK figure for a structure row is the index fee only (the job's gross cost scaled by the two indices). Facility tax is never guessed.
- Build there on a structure row sets the facility and Build Location and clears the facility tax and rigs. Only a Raitaru, Azbel or Sotiyo gets the button: the app has no manufacturing preset for any other hull, and moving only the system could leave an NPC station where there is none. Those hulls also win a shared system.
- A job-proven structure is named from the shared structure cache, so one that was destroyed or closed to the pilot can stay listed until its last job leaves the window.
- The Star Map's Cheaper nearby line shows the same mark.
- The hull's preset still has a 0% default tax, so a plan at a named structure with no typed tax says "unknown, counted as 0%" with the same mark, instead of "Tax 0%". This also covers structures picked in plan setup.
- Structure lookups are reused for 5 minutes, so stepping through systems does not repeat a failing one.
