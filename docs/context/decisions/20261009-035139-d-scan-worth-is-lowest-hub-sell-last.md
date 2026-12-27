# Scope decisions — D-Scan worth is lowest hub sell; last scan is device-local (issue #3151)

_Recorded 2026-10-09 · issue #3151._

- **Worth is hulls only, priced at the lowest sell order at the app's market hub.** Fittings and cargo cannot be seen on a D-Scan, so the total is a floor; a hull with no price reads "price unavailable" and is left out of the total, never 0. Drones and structures are not hulls and are left out.
- **The last scan lives in Dexie `settings` under `dscan.lastScan`, one record, device-local**, holding the scan's rows, time and system. No `sync.` prefix, so it never reaches Firestore. Only your own report compares and saves; a shared one never overwrites it.
