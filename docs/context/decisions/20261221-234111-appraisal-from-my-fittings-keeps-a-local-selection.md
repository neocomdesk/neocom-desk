# Scope decisions — Appraisal From my Fittings keeps a local selection and defers Send to Build Group (issue #4550)

_Recorded 2026-12-21 · issue #4550._

- **The picked Fittings are a device-local setting keyed by Character (fit id, name, hull count), not a synced one.** This replaces the synced account-wide array in [20261020-163024-appraisal-gets-a-from-my-fittings-source-not.md](./20261020-163024-appraisal-gets-a-from-my-fittings-source-not.md) until the shopping workflow is validated. The name is kept only to say which Fitting was deleted.
- **Send to Build Group and cross-device selection sync are deferred.** This rules out both in the first version.
- **A hull is priced as hull, modules, loaded charges, drones, fighters and cargo; implants and boosters are left out,** so one hull matches the pasted EFT appraisal of the same Fitting.
- **While owned stock is loading or unreadable, or the picks no longer match the appraisal, Multibuy is held.** This rules out presenting an unread inventory as zero stock.
