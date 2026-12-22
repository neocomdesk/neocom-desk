# Scope decisions — A customs office is linked to its planet by the pilot (issue #7755)

_Recorded 2026-12-22 · issue #7755._

- **ESI names no planet for a customs office.** Its stock arrives in character assets under an unresolvable `location_id`, so the pilot picks the planet once on Assets. The planet is not guessed from the goods.
- **One synced link per location** (`sync.customsOfficeLinks`, location id to planet id). A location with a resolved name is not offered the action unless it already has a link to remove.
- **The dialog offers only planets where a pilot with items there has a colony,** because the colony card lists only that colony's own pilot's stock.
- **A linked place reads "Customs office, planet" and leaves the Unknown location group.** The CSV uses the same name. A Place Nickname still wins on screen.
- **An empty linked office shows nothing on the colony; unread assets say so.** An emptied office has no Assets row, so its link stays, unseen and harmless, and applies again if stock returns.
- **Not counted in the hauling summary, and no Skyhooks or corporation offices.**
