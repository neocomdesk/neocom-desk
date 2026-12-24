# Scope decisions — A fleet boss invites from the waitlist and sign-ups with their own EVE login

_Recorded 2026-12-23._

- **Invite sends the real EVE invite from the boss's own device.** `POST /fleets/{fleet_id}/members` runs with the boss's token in the browser. No token goes to Firebase: the server only hears which pilot of which op was invited.
- **`esi-fleets.write_fleet.v1` is the seventh write Permission, off by default.** It is asked for the first time the boss presses Invite, never at login. Without it, or outside a live op, Copy name stays.
- **The invite names no wing or squad.** EVE puts the pilot in any squad with room, so the app never needs the fleet's structure.
- **The same button serves the waitlist and the sign-ups.** Only a pilot who is not in fleet gets one.
- **The server pushes "Waitlist invite sent" or "Fleet invite sent" to the pilot.** Only the op's fleet boss may ask for it, not a creator who handed the fleet over, and the pilot must be on a list. A boss whose start has not reached the server yet is accepted; a finished op is not. No push goes to a pilot already in fleet, a second press within 2 minutes sends EVE's invite again but no second push, and a pilot gets at most 5 pushes per op, however often they leave and rejoin the lists.
- **Only the first push per pilot per op ignores Quiet time.** An EVE invite lapses within minutes, and the pilot asked to fly; later ones wait like any other alert, so an op can't be used to wake someone again and again.
- **An invite EVE never answered reads "No answer", not "Invite failed".** It may have been sent.
- **A push that fails is not counted, and the boss is told.** The app tries again a few times, then says the pilot was invited in EVE but got no pop-up.
- **An invite is spent once the pilot has been in fleet since.** After that the row shows Left, and the pilot no longer sees the invite.
- **Private ops invite without the server.** They never leave the device, so there is no push.
- **Only the op's creator, its boss and the invited pilot see that a pilot was invited.** Other pilots see the list as before.
- **A waitlisted pilot who was invited and never came is a no-show**, not "Waitlisted, not invited".
