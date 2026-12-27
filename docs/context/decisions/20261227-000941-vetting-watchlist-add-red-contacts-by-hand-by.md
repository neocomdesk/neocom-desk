# Scope decisions — Vetting watchlist: add red contacts by hand, by id (issue #7904)

_Recorded 2026-12-27 · issue #7904._

- **The watchlist takes typed names, or picks from red contacts.** "Add from contacts" in the
  Vetting settings lists the active Character's corporation and alliance contacts with a standing
  below 0. A Director or the CEO picks which to add. It is one-shot: nothing syncs, and a contact
  that later turns blue stays until someone removes it.
- **Personal contacts are never read, and factions are never listed.** The watchlist is shared by
  the corporation; a personal grudge is not the corporation's.
- **The worse standing wins when both lists name an entity**, and a red entry shows even if the
  other list has it blue. Nothing is ticked for the pilot, so the standing shown is only a hint.
- **Picks go to the server as ids.** A character and a corporation can share a name. The server
  names each id itself and skips one ESI does not name as a character, corporation or alliance;
  the client counts what came back and says how many were not added.
- **A failed read of either list shows Retry**, never an empty list.
- **Only the Vetting settings have the button**, not the second editor in Settings.
