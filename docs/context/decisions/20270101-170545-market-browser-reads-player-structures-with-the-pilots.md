# Scope decisions — Market Browser reads player structures with the pilot's own login (issue #8055)

_Recorded 2027-01-01 · issue #8055._

- **The order book adds orders from player structures the active Character can use.** ESI's region book leaves out structure sell orders (0 of them in Heimatar on 2027-01-01, when EVE Ref's snapshot held 9,778 at one Amamake Keepstar). `/markets/structures/{id}` answers only for a Character with access, and that access is what makes an order buyable, so no other Character's access is borrowed.
- **Structures to ask come from three lists:** ones the pilot added by name, ones the app has already resolved (assets, orders, clones, pins), and `marketStructures.json`, baked from EVE Ref's public structure list. ESI has no list of structures a pilot can use, so the page never claims to have checked them all. The bake keeps the old file when EVE Ref does not answer.
- **Only structures in the chosen region or Jump Range are asked, at most 20: added ones, then ones the pilot has used, then public ones, each nearest first.** ESI returns a structure's whole book, with no item filter. A book is reused for 5 minutes; after that the page waits for the live answer, and falls back to the old book only when that fails and it is under an hour old.
- **A refusal (403 or 404) is remembered for a day per Character**, so it does not spend ESI's limits. "Check again" forgets it.
- **Results arrive together, not one structure at a time**, so the tables move once.
- **The public region list still decides "No orders in {region}" in the item tree.** It cannot see structure orders.
- **Nothing is checked for a visitor, at a single Trade Hub station, with "NPC stations only" on, or for an item that trades in a Global Market Region.** Variations, Compare, Appraisal, Hauling and Build Plans do not read structures, and neither does the line that compares this book with another place.
