# Scope decisions — Deletion markers are kept and rewrites wait for a recent pull (issue #7626)

_Recorded 2026-12-19 · issue #7626._

- **Remote deletion markers are never purged by the client.** Supersedes the
  TTL purge in the incremental-sync decision. A device idle longer than the TTL
  would otherwise push a deleted record back. This rules out inferring deletes
  from a record's absence, which could erase real data after a server purge.
  The 90-day inactivity purge and "Delete all data" still remove them. Local
  markers still expire, and the 30-day full reconcile stays.
- **Markers purged before this are gone.** A device that never saw them can
  still push those records back.
- **Mining Tax background rewrites need a pull from this page session, at most
  30 minutes old.** A stored pull cursor only proves a pull happened once, and a
  rewrite of a stale record beats a deletion. The gate is per Character, so one
  that cannot sync does not block the others. A browser that goes offline can rewrite for up to 30 minutes after its last pull.
- **A skipped pass counts as current.** The unchanged sync marker is the proof.
- **The Tax tab asks for the pulls it is waiting on.** Only the leader tab
  sweeps other Characters, and its sweep times outlive a reload.
- **Known gap.** A deletion marker carries the time of the delete, so one pushed
  late or from a slow clock can sit below another device's cursor until its next
  full reconcile.
