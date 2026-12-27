# Scope decisions (round 41) — corp assets are registered, and Assets gets no switch

_Recorded 2026-09-03._

- **The corp assets endpoint was an omission, and it is now registered.**
  `/corporations/{corporation_id}/assets` and
  `esi-assets.read_corporation_assets.v1` join the `corp` group, and
  `canReadAssets` joins `engine/corpRoles.ts`. Round 38 recorded that Assets was
  dropped from the Personal / Corporation switch because there was nothing to
  gate on or read; that half is fixed regardless of what the page does.
- **Its role is `Director`, and only `Director`.** Verified against
  `x-required-roles` on https://esi.evetech.net/meta/openapi.json rather than
  taken from the issue's prose — the same check that caught `Structure_manager`
  in round 39. So `canReadAssets` sits beside `canReadMembers` with an empty
  role list, satisfied by the Director clause alone: the in-game
  Hangar_Take/Hangar_Query roles open a division in the client and open nothing
  in ESI.

- **Growing the `corp` group after users have granted it costs them a re-grant,
  and there is no prompt to tell them.** This is the first addition since round
  37 shipped the group, and it is a property of that design rather than of this
  endpoint: `beginEveLogin` requests the whole group, so a Character who granted
  seven scopes is missing the eighth, `missingCorpScopes` reports it, and
  `useCorpAccess` moves them from `ready` to `roles-without-grant` — which hides
  every corp surface. The grant prompt is offered once per Character per device
  and will not re-offer, so the only way back is the Settings Corp access row.
  Claiming the scope in `corpScopes.ts` anyway is the honest choice: that
  module's entire job is to say which scopes a capability needs, and an empty
  entry would be a lie in the one place nobody could catch it. The missing
  re-offer is filed as #331.
- **`/assets` has no corporation view; corp assets live at `/corp/assets` (`20261021-163150`).**
