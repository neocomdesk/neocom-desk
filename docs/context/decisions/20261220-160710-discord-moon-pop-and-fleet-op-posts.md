# Scope decisions — Discord moon pop and Fleet Op posts (issue #7638)

_Recorded 2026-12-20 · issue #7638._

- **A moon pop posts once, when its chunk arrives, from the corporation's own extractions.** It does not need Pop Sharing and never reads `sharedPops`. A pop that arrived more than a day ago is not posted, which keeps every post record inside the 30-day purge. Moons owned by another corporation are left out.
- **A pop post shows the moon, when it breaks up by itself and a link to the schedule.** Ore names (never quantities) appear only when the Install's `popOre` is on. ISK is never shown.
- **A Fleet Op posts when it is published with a corporation or alliance audience, once per op.** The creator's "Post to Discord" box (on by default) is the header's `discordSkip`; a Private op never reaches the server, a link op never posts, and an ended op does not post. A Community op posts only to that Community's own Discord connection (#8050).
- **An alliance op posts to the creator's corporation Install.** An alliance has no single Discord server (one server serves one corporation), and the creator's corporation is the one place we can name without guessing.
- **The setup note for pops** ("anyone who can see the channel sees the schedule") is not built here: the Install settings page does not exist yet and the note lands with it.

_Changed by "Moon pop Discord posts include the ore's ISK value" (2026-12-21): with `popOre` on, a pop post shows an estimated ISK value._

_Changed by "Discord bot posts carry details in their own card" (2026-12-21): the post's link and details are on its card, not in the message text._
