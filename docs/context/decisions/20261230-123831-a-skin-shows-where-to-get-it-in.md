# Scope decisions — A SKIN shows where to get it, in one line

_Recorded 2026-12-30._

- **The price is on the picked SKIN, never on the tiles.** A strip under the grid gives the name, the cheapest way to
  get it and one **Open**; "+n more" reveals the rest. No price sort: it would need a price for every SKIN of the hull.
- **Three sources, read only for the picked SKIN.** The price hub of Fittings, and only when it has
  none the five empire hubs (Manifest is skipped, as in `20261101-173810`); a stored price is no answer for today; public contracts; every LP store. A contract counts only if it sells one licence alone for ISK: no auctions,
  bundles, swaps or PLEX.
- **LP is ranked by the app's own LP value, turn-in items at hub prices.** LP that cannot be valued comes after every ISK
  price, never ahead on a guess. The pilot's own LP and items are not looked at.
- **A source that did not answer is said, with Try again.** "Not for sale right now" appears only when all three did.
- **Prices are the asking prices.** The Fittings price percent is for valuing a fit, not for what a SKIN costs today.
- **Timed licences count only for a SKIN with no permanent one**, and carry their days. A few pirate SKINs are like that.
- **`public/data/skinLicences.json` links hull and material set to licences**, baked with the SDE
  (`scripts/lib/skinLicences.mjs`), published licences of Tranquility's SKINs only. It is about 26 KB on the wire, not
  precached, as only this strip reads it.
