# Scope decisions — A loss is priced at the end of the day it happened

_Recorded 2026-12-27._

- **The Killmail dialog prices hull, modules and cargo at the hub's lowest sell at the end of the kill's
  EVE day** (the saved `open-prices` day), not at today's offers. The ISK lost no longer changes every
  time the dialog opens.
- **A day not saved yet, or without a seller, uses the latest earlier day**, 30 days back at most, never
  a later one. The line under the heading names the newest day used.
- **An item with no saved price uses today's offer, and the line says so.** A loss older than the saved
  days is priced at today's offers, as before, and the line says that too.
- **Battle reports, kill lists and Pilot Lookup keep zKillboard's value.** It is already set from the day
  of the kill, and their data carries no items to price.
- **SRP and fleet claims still price at the live Jita sell** when the claim is filed. That amount is a
  payout, so changing it is a separate decision.
