# Scope decisions — Screenshots and shipped mockups do not live in the repo

_Recorded 2026-12-23. Request from Shawn._

- **No screenshot is committed to `develop`.** Review and mockup PNGs go to a `shots/<name>` branch with `node scripts/push-shots.mjs`, which is never merged; PRs and tickets link the commit. The folders under `docs/design/` had grown to about 2,000 images that nobody read after the PR merged. `.gitignore` blocks new ones.
- **A mockup story is deleted by the PR that builds it, or when its ticket closes unbuilt.** This replaces the last line of `20261212-121117`, which kept mockups whose folder named no issue. `src/mockups/Wallet.stories.tsx` stays as the worked example, and `MoonMiningAtScale` stays because its per-pop tax adjustment is not built.
- **The design text of Fleets and the PI pages is kept**, as `docs/design/fleet-ops.md` and `docs/design/pi-redesign.md`, because the feature docs cite it. The older `docs/design/pi-tabs/` spec is deleted; `20261222-202333` replaced it. Decisions a mockup settles belong in this folder.
- **Every component `src/components/ui/index.ts` exports has a story.** The allowlist of components without one is gone.
