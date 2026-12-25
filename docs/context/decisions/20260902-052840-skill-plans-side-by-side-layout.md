# Scope decisions (round 21) — Skill Plans side-by-side layout

_Recorded 2026-09-02._

- The Skill Plan editor converts from vertically-stacked master-detail to
  a real side-by-side pane, mirroring Mail's shipped two-pane shape
  (round 18): list left, detail right, each with its own independent
  scroll, `useIsDesktop`-driven `hidden`-class toggling on narrow screens,
  and a back control shown only when narrow.
- **The list and the editor are separate routes, laid out differently.** `/skills/plans`
  and `/skills/plans/:planId` stay separate routes — this round is purely
  about how the two are presented together, not about merging them. The editor route renders `PlanListPane` (data + create/duplicate/delete/rename) in the left column beside the full `PlanEditor`; the list route leads with the in-game Skill Queue (`20261014-082132`).
  Navigating between the two routes still unmounts/remounts that pane like
  any other route change; only switching which plan is open _within_ the
  editor route (`:planId` changing on the same route element) keeps it
  mounted.
- The desktop-breakpoint media-query hook (`DESKTOP_QUERY` + the
  `isDesktop` state/effect pair) was identical in `Mail.tsx` and
  `Market.tsx` already; adding a third copy for SkillPlans was the trigger
  to extract it to `src/lib/useIsDesktop.ts` instead, adopted by all three.
