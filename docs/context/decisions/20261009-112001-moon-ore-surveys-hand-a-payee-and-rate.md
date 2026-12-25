# Scope decisions — Moon-ore Surveys hand a Payee and rate to the Mining Tax tab

_Recorded 2026-10-09._

- **A Survey that shows a moon ore asks who taxes it and at what rate.** On the creator's Survey tab only (the public page has no pilot to tax), a row with a Payee name and a percent. The name completes from the pilot's existing Payees (a datalist) and picking one fills in its `defaultTaxPct`. The creator can change either at any time; each Survey starts blank (`20261009-174000`), and the Payee itself is the ordinary synced Payee record. How it reaches Mining Tax: `20261021-184224`.
- **Moon ore is detected by the scanner's ore name** against the SDE's moon ore types (`useHasMoonOre`).
