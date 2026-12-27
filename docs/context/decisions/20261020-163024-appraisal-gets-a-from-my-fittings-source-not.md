# Scope decisions — Appraisal gets a From my Fittings source, not a Fit set page (issue #4550)

_Recorded 2026-10-20 · issue #4550._

- **Several Fittings with hull counts are a second source for the Appraisal list, not a page, tab or new result view.** Appraisal already nets owned stock (Minus owned, a station or all locations), reads an EFT fit on its own (see [20260914-180533-appraisal-reads-an-eft-fit-on-its-own.md](./20260914-180533-appraisal-reads-an-eft-fit-on-its-own.md)) and copies a multibuy. The picked Fittings flatten into one item list (each fit's lines times its hull count, merged) and go through the same Appraise flow. This rules out a "Fit Value"/"Fit set" tab, a Doctrine concept, and any second result table.
- **The picked set is a device-local setting keyed by Character (`20261221-234111`).** This rules out a new synced collection (it needs a hand-deployed Firestore rules clause and one denied collection breaks the sync pass), named or shared sets, and corp hangars.
- **On a phone the Appraise and Clear buttons sit side by side** in the paste card (Appraise is no longer full width).
- **"Send to Build Group…" is deferred (`20261221-234111`).**
