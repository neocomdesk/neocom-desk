# Scope decisions — Local and D-Scan are one report of facts

_Recorded 2026-12-26. Replaces the danger read of 2026-10-09._

- **A Local paste and a D-Scan paste make one report, not two views.** The pilot needs both at once, and pasting one must not throw the other away.
- **Facts, never verdicts.** No danger level, no headline sentence, no "leave" tripwires, no target list. The report says what can pin, what can bring more, what changed since the last paste and who in Local is dangerous, and the pilot decides.
- **A ship missing from a scan is "not on this scan", never "left".** D-Scan has a range and an angle, so absence proves nothing.
- **Pasted fleet members are removed before anything is counted or shared,** and the fleet is kept for the session only.
- **The share keeps the `dscan` type and its `text` field.** Local names, times and system are optional extras, so the Firestore rules and older links stay as they are.
- **When the two pastes name different systems, celestials are proof and location may lag.** A Local tagged by location that disagrees with a scan read from celestials is read again after 10 seconds before the older half is dropped; one pasted at most 30 seconds before the scan is kept and moved to the scan's system. Two celestials, or two locations, that differ drop the older half.
- **A damage hull whose size is not pinned counts as a threat,** never as harmless: a new hull group should over-warn until it is pinned in `dscanDanger.ts`.
- **"Hurt" depends on your ship.** A damage ship threatens a hull one size smaller than itself or larger; frigates, destroyers and every industrial or transport hull fear any damage ship. With no ship known it counts cruiser-size and larger.
- **A hull picked by hand for "Your ship" is device-local** (Dexie `dscan.ownShip`, no `sync.` prefix) and overrides the ship the Character is flying.
- **A fleet you are boss of is hidden without asking; a member is asked to paste it.** ESI lists the pilots only to the boss. A pasted fleet wins over the one from ESI.
- **A fleet removes a member's ship only when the member is known to be in the report's system and not docked,** and never your own ship. The member's name is always left out of Local.
- **The comms line after a Local paste with arrivals names the new pilots** and drops the "On scan" list and the corporation names, to stay short.
