# Scope decisions — Every description and dogma-attribute reader goes baked first (issue #3884)

_Recorded 2026-10-16 · issue #3884._

Extends `20261015-203512-item-detail-reads-baked-type-info-from-sharded.md`.

- **Every reader of only a type's description, dogma attributes or volume goes through one loader, `src/features/skills/typeDetail.ts` (`loadTypeDetail`), which reads the baked typeInfo shard first and cached ESI second.** That covers Item Detail, a Fitting's required skills, Compare Attributes, the order row's required skills, the clipboard fit import, clone implant details and every implant-bonus sum (Skills, Clones' training verdict, the What-If jump-clone presets, `loadImplantBonuses`). Offline, these now work for any published type, not only for types fetched online before. One loader, not a baked check per caller, so a new reader gets the offline path by using it.
  - **Baked-first is not pushed into `loadUniverseType`.** A baked record has no `name` or `group_id` (effects and packaged volume are baked since `20261016-080830`), so returning it from the general ESI loader would hand those callers a silently short type. `loadTypeDetail` returns a narrow type holding only baked fields, so typecheck stops a caller that reads a field the shards lack.
  - **A baked value wins over ESI, online too.** After a CCP patch changes a requirement or bonus, these readers show the build's value until the next SDE rebuild, as Item Detail already did. ESI is only asked for a type no shard carries.
  - **The ESI fallback keeps each caller's retry.** Callers that resolve one type at a time (required skills, implants) pass `retry: true` and get `loadUniverseType`'s one paced retry; Item Detail, Compare and the order row keep the single read.
