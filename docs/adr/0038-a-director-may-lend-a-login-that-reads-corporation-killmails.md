# 0038 — A Director may lend a login that reads the corporation's killmails

## Status

Accepted (2026-12-24, issue #7870). Adds a fourth named exception to ADR 0001's
"refresh tokens live in Dexie only", after ADR 0020 (Alerts Grant), ADR 0025
(Corp Tax Book sync grant) and ADR 0036 (fleet-read scope).

## Context

Detected Losses come from two places: zKillboard, which has only the killmails
someone posted there, and members' apps, which report only the members who use
Neocom Desk. A loss that is in neither is never seen by an SRP officer.

EVE has the whole list at `/corporations/{corporation_id}/killmails/recent`. It
needs the scope `esi-killmails.read_corporation_killmails.v1` and the in-game
Director role. An earlier decision
(`docs/context/decisions/20261221-120746-*`) kept this endpoint out of the app;
the maintainer lifted that for this opt-in.

A browser could read it when a Director visits, but the list would then be as
stale as the last visit. A scheduled read needs a token on the server.

## Decision

Add an opt-in **corporation killmail grant**, off by default, that the server
uses every 15 minutes to add losses to the corporation's Detected Losses.

- **Who and how many.** A Director or the CEO turns it on for their own
  Character, from SRP > Detected losses. SRP itself need not be on. One holder per
  corporation: a new opt-in replaces the previous holder and revokes that token.
  The holder can turn it off, and so can any Director (live role check).
- **A separate SSO authorization, device untouched.** As ADR 0025: a second PKCE
  round trip with only this grant's scopes. The callback never stores that token
  on the device. The callable redeems the refresh token at SSO, stores the
  rotated one, and checks the role live before it accepts.
- **Scopes (exactly these, both required):**
  `esi-killmails.read_corporation_killmails.v1` and
  `esi-characters.read_corporation_roles.v1` (the role check on every run). A
  leaked token can read the corporation's killmails and one Character's roles,
  and nothing else.
- **Custody.** `corpKillmailGrants/{corporationId}`, function-only: the rules
  deny every client, the holder included. AES-256-GCM under `ALERTS_TOKEN_KEY`,
  with the additional authenticated data bound to a `corpKillmailGrant` purpose
  and the Character. Rotation, the dead-token re-check and revocation are the
  same code the Corp Tax Book sync grant uses (`functions/src/grantToken.ts`).
- **What officers may see** comes with the Detected Loss list: off, on or
  stopped, the holder, the last read and why it stopped. No token, ever.
- **What a run does.** It refreshes the token, checks the role and corporation,
  reads the killmail list, and opens each killmail it has not seen through the
  public killmail endpoint. A loss by the corporation inside the 30-day window
  becomes a Detected Loss with `source: 'corporation'`. A kill is dropped and
  nothing about it is stored. One record per killmail: whichever source finds it
  first creates it and the others skip it.
- **Bounds.** At most 40 killmails per corporation per run, newest unseen ones
  first in order, then older ones back to 30 days. A run has a time budget and
  starts with the corporation read longest ago. It ends on an ESI back-off. At
  most 5 pages of the list are read; a longer list is logged.
- **A killmail ESI could not serve is never given up.** The run goes on past it and
  keeps its ID; later runs try it again until ESI serves it, says it does not
  exist, or drops it from the list. Three failures end the corporation's run.
- **Discord.** A loss this read finds first is posted through the same code as a
  member's report (`recordAndPostLoss`): only with the bot and a losses channel,
  only when it is under a day old, and once per killmail, whichever source came
  first. A loss from before the grant was turned on is never posted, so the first
  backfill is silent.
- **Members' apps stop reporting** while the grant is on and reading. `getSrpStatus`
  answers `takesLossReports: false`, and `reportLosses` records nothing. When no
  read has worked for 3 hours, members' reports are accepted again and officers
  see that the reads are late.
- **When it stops.** The Director role is gone, the Character left the
  corporation, SSO answers `invalid_grant`, the stored token cannot be read, or ESI
  refuses the role check or the list twice in a row. The token is deleted and
  revoked, and the reason stays on the document for the officers. A transient
  failure skips the run. Turning it off deletes the whole document.
- **No new function.** The read runs at the end of the existing 15-minute
  `dispatchProjections`. Save and revoke are actions of the Corp Tax Book router.
- **Disclosure.** What We Store, `public/privacy.html` and
  `public/delete-data.html` name the grant and how to remove it.

## Considered Options

- **Read it in the browser when a Director visits.** Rejected: the list goes
  stale between visits, and officers without the role could never refresh it.
- **Add the scope to the Corp Tax Book sync grant.** Rejected: an Accountant may
  hold that grant, the endpoint needs a Director, and each token would then read
  more than its feature needs.
- **Keep members' apps reporting as well.** Rejected: the corporation list
  already has every loss, so the reports would only repeat it.
- **Keep these losses off Discord.** Rejected: members' reports already posted
  losses that are not on zKillboard, so turning this on would have lost them.

## Consequences

- A compromised backend can read the killmails of corporations that opted in,
  including those never posted publicly.
- Losses of members who do not use the app, and that nobody posted publicly, now
  reach the corporation's Discord losses channel. The opt-in dialog says so.
- `esi-killmails.read_corporation_killmails.v1` must be enabled on every EVE
  application the app signs in with, or SSO refuses the authorization.
- Functions and rules deploy manually, after merge.
