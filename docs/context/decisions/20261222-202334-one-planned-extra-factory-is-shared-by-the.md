# Scope decisions — One planned extra factory is shared by the PI pages

_Recorded 2026-12-22._

- **Adding a factory to a colony is one saved choice.** It is kept per Character, planet, product and how many of that factory the planet already has, on this device, so building the factory retires the tick. Ticking it on Colonies, Plan or the Map changes the supply run, the goal and the Map together. Three separate ticks would disagree.
- **The offer comes from the same network opportunities as Quick wins.** It uses the colony's spare Command Center room and inputs no other colony already uses. The whole-account plan is never re-run for it.
- **An offer that no longer fits is ignored, not kept as a promise.** The pages read current offers, so a saved id with no offer has no effect.
- **Restart ticks carry the extractor's end time.** An old tick cannot make the next cycle look done.
- **A tick means the whole offer on every page.** Plan and the Map do not shrink it to what the goal needs. A smaller count on one page would make the supply run and the goal disagree.
