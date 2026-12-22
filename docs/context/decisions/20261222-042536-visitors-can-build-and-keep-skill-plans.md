# Scope decisions — Visitors can build and keep Skill Plans (issue #7700)

_Recorded 2026-12-22 · issue #7700._

- **<Decision>.** <Why, and what it rules out.>

- **Replaces one clause of `20261216-192447`: Skills is no longer character-bound for Plans.** A Visitor creates and edits Skill Plans under `VISITOR_OWNER_ID`; the first Character added adopts them and they sync. Trained, Compare and Certificates stay character-bound.
- **Visitor plans assume default attributes, no trained skills, no implants.** Anything that reads a Character is absent. Paste, file import, Certified Plans and Community plans are left for a follow-up.
