# Scope decisions — Corp industry jobs return to Industry, listed by installer (issue #2302)

_Recorded 2026-09-29 · issue #2302._

- **Industry's Active Jobs panel lists corp-owned jobs again, picked by
  `installer_id`.** The character filter answers "whose jobs", whoever owns
  them: with All characters selected the list shows every job any of this
  account's Characters installed, personal or corp. A corpmate outside the
  account is never "mine", so their jobs are not listed. The reason: the
  2026-09-12 decision removed corp jobs on the grounds that the Corporation
  page already lists them, but it does not. `/corp` uses them only for the
  ops board's `jobDelivery` items, which appear once a job is ready. A pilot
  who only runs corp jobs saw an empty Industry page, because ESI's character
  jobs endpoint never returns a corp-owned job.
- **Each corporation is read once, through any account Character that can**
  (the corp jobs grant plus `canReadIndustry`), preferring the active
  Character so the read shares its cache row with `/corp` and the poller. The
  installer does not need the Factory Manager role: an alt's corp jobs show
  as long as some Character here can read that corporation. The scope is
  checked from the stored token before any call, and the role gate mirrors
  the poller's `corpContextFor`. The loader never rejects, so a failed corp
  read cannot blank the personal list.
- **Rows are badged Corp and deduplicated by `job_id`**, with the personal
  copy winning.

- **`corpIndustryJobReady` routes to `/industry?highlight=<job_id>`, not
  `/corp`.** Since the alert fires for every corp job its reader can see,
  including a corpmate's, the panel always keeps the job `?highlight=` names,
  whoever installed it. Otherwise the alert would land on a list that had
  filtered out the very job it named. The panel also expands itself when the
  highlighted job is in its list, for personal alerts too; a pulsed row
  inside a folded panel is a pulse nobody sees. A job that has already been
  delivered is not listed, same as the personal alert.
- **The job-slot readout counts corp jobs against their installer.** EVE
  does, and without it a corp-only pilot's header read every slot open beside
  a list full of running jobs. The Characters page's slot column is still
  personal-only; bringing it in line is a follow-up, not a reason to undo
  this.

- **Out of scope, unchanged:** "Log production…" stays personal-only (the
  production log has no corp dimension,
  `20260905-181537-production-log-row-per-allocation-sync-accept-wallet.md`).
  Delivered job history is not fetched for either owner.
- **Do not move corp jobs back off Industry, or the corp alert back to
  `/corp`, without superseding this decision.** Both were tried (#952), and
  that change is what hid corp-only pilots' jobs from them.
