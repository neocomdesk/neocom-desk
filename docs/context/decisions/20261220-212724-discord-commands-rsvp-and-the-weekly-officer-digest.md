# Scope decisions — Discord commands, RSVP and the weekly officer digest (issue #7640)

_Recorded 2026-12-20 · issue #7640._

- **`/tax`, `/srp`, `/pops` and `/ops` are top-level commands open to everyone in the server, answered only to the asker.** They need a Discord Link. `/pops`, `/ops` and `/srp` also need the Link's role to be corp member, so a linked outsider never sees the corporation's schedule. `/tax` takes any Link, because a Guest Miner owes tax too.
- **Commands answer straight from Firestore within Discord's 3 seconds and call no ESI or SDE.** A v2 HTTP function is throttled once it has answered, so a deferred reply finished later is not reliable. That is why `/pops` shows arrival times and the schedule link but no moon names, and `/srp` names the pilot but not the hull.
- **`/ops` lists the corporation's own corp-audience ops.** Alliance ops are left out, because their audience key names the alliance, not the corporation. For the same reason, the start reminder covers only corp-audience ops.
- **RSVP buttons change an existing app sign-up and never create one.** A sign-up needs a ship, which Discord cannot pick. Coming and Maybe set the sign-up's answer and keep its ship. Not coming removes the sign-up. A pilot with no sign-up gets a link to the op to pick a ship. The buttons appear only on posts for ops that take sign-ups. Any Character in the asker's proven group counts.
- **The start reminder posts once, about 15 to 30 minutes before the op starts, and only for ops whose first post went out.** It runs in `dispatchProjections` with key `fleetop-start-<op>`.
- **The weekly officer digest is posted to the officer channel on Monday (UTC), once per week (key `digest-<Monday>`), from `dispatchProjections`.** It runs on every tick that Monday, and the key keeps it to one post. It carries counts and links only: no names and no amounts per pilot (ADR 0037).
- **Unlinked corp members is ESI's public `member_count` minus the server's corp-member Links.** No member list is stored and no grant reads one. The figure is approximate: it counts Characters against Discord users, and alts lower it.
- **Fuel is the number of structures whose fuel-low or fuel-out alert the structures feed relayed in the past 7 days.** No fuel expiry is stored. A structure no officer's Alerts reported is missed.
- **Overdue taxes counts Miners whose oldest unpaid day is older than the book's `overdueDays`, read from the running accounts.** It is left out when the corporation keeps no active book. Open SRP is left out when SRP is off.
- **Fleet Op participation is the ops of the corporation that ended in the past 7 days and the distinct pilots ESI saw in them (`attendeeIds`).**
- **No new Cloud Function export.** Commands and buttons are handlers in `discordInteractions`. The reminder and the digest run in `dispatchProjections`, which already holds `DISCORD_APPS`.
