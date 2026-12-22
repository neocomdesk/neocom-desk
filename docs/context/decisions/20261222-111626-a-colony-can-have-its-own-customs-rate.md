# Scope decisions — A colony can have its own customs rate per Character and planet (issue #7746)

_Recorded 2026-12-22 · issue #7746._

- **<Decision>.** <Why, and what it rules out.>

- **A colony exception sits above the system rate.** Order: Character + planet
  exception, then the system override, then the derived or assumed rate. 0% is a
  real value.
- **It is a second synced key, `sync.piColonyCustomsRates`**, a
  characterId-to-planetId-to-rate map. `sync.piCustomsRates` keeps its shape, so
  older clients still read it and ignore exceptions.
- **The PI snapshot re-reads both keys live**, so every PI tab shows a saved or
  synced rate without a reload.
