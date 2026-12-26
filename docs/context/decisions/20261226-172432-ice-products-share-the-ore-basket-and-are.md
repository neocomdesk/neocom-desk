# Scope decisions — Ice products share the ore basket and are topped up direct (issue #7903)

_Recorded 2026-12-26 · issue #7903._

- **Minerals and ice products share one dialog and one buy list.** No separate ice view or toggle. The wording is the same for every plan ("Get materials from ore or ice", Compressed or Direct), because a plan can need both.
- **Ice covers only the ice products it pays to cover.** Strontium comes one or a few units per ice, so covering all of it from ice would buy hundreds of times too much. The planner tries each set of ice products to cover, buys the rest direct, and keeps the set with the lowest spend, tax included (under Lightest, the lowest volume). Leftovers do not count in that choice, so it never buys extra ice to resell the spare. A product with no sell order must come from ice. Minerals still come wholly from ore, as before.
- **In a mixed plan each side is judged alone.** Ore never gives ice products and ice never gives minerals. If only one side costs more compressed (under Cheapest), or its hub lists too few, that side is bought direct and the dialog says why. Otherwise dear ice would hide a good ore basket. Compare hubs judges the sides again at each other hub.
