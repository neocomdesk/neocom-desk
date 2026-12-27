# Scope decisions — Login page sells the shipped product, and a test pins the catalog

_Recorded 2026-09-07._

- **The consent list is derived from the registry; the feature catalog is
  not, and the two are pinned differently on purpose.** Both had rotted: the
  catalog's eight rows had fallen behind Moon Mining, Corporation,
  Notifications, the Open Orders worklist, reactions, the Production Log and
  the PI planner, and `permissionsHint` had been omitting four Base Grant
  scopes outright. Only one of them is derivable, so only one gets a real
  guard. `Login.test.tsx` holds `BASE_GRANT_PHRASES`, a scope-to-disclosure
  map asserted equal to `SCOPES` — registering a new ungrouped endpoint now
  fails that test until someone writes how it will be disclosed, which is a
  judgement a person has to make and a test can only force. The catalog's
  twelve rows are pinned as strings: that stops a silent rename or deletion,
  and nothing more. A new route shipping with no row still fails nothing,
  because nothing enumerates the routes and not every route earns a row.
  Claiming otherwise would be the same kind of overstatement this page was
  being cleaned of.

- **The enumeration is derived from the Base Grant, and was wrong before.**
  Checked against the ungrouped entries in `esi/registry.ts`: the old prose
  omitted the mining ledger, blueprints, current location and corporation
  roles, all of which the consent screen has been asking for. Being incomplete
  here is a different class of defect from being thin elsewhere on the page, so
  this paragraph is maintained against the registry, never trimmed for rhythm.
  Corporation reads are in the Base Grant (`20261112-075549`).

- **`app.tagline` and the PWA manifest description stay one sentence.** The
  tagline ("character, skill planning, and industry companion") predated
  market, planetary, moon mining and corp. Both were rewritten together, with a
  comment in `vite.config.ts` pointing at the i18n key, because the login hero
  renders that key and a manifest that disagrees with the page is how the two
  drifted the first time.
