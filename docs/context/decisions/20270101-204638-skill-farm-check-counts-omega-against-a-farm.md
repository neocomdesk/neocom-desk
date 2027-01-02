# Scope decisions — Skill farm check counts Omega against a farm character (issue #8044)

_Recorded 2027-01-01 · issue #8044._

- **The farm verdict counts Omega.** 30 days of a farm character is injectors sold after fees, less extractors, less Omega's PLEX at the PLEX sell price (500 by default, editable). Without it a farm that loses money looks profitable (the ticket's amendment).
- **An extra training slot is shown separately and counts only the slot's PLEX** (350 by default, editable): that account already pays Omega.
- **The PLEX amounts are device-local** (`skillFarm.omegaPlex`, `skillFarm.slotPlex`), not synced: a price the pilot got on a sale, nothing another device needs to agree on.
- **The training rate is the skill being trained now**, from the queue, so attributes, implants and boosters are already in it. Nothing training = no monthly figure. Only SP above the 5,000,000 floor counts.
- **"vs 90d" is each day's region-average profit per extraction against its 90-day median**, with the pilot's fees, through `priceVsMedianPct`. A median at or below zero shows nothing.
