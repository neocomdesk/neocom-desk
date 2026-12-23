# Mockups

## Workflow: a mockup is a story

Hand-written HTML and copied token CSS are not the default. A mockup is a page-level Storybook story built from the real components, so it looks like what will ship.

1. Look up primitives: `npm run ui:catalog` (list) and `npm run ui:catalog <Name>` (props, story ids). Read `docs/DESIGN.md` §6c.
2. Create `src/mockups/<Page>.stories.tsx`. Title `mockups/<Page>`, `tags: ['!manifest']` (keeps it out of `/manifests/components.json`; `src/mockups/mockups.test.ts` enforces both). Add `@summary` to each story.
3. Render the real page: `parameters: { shell: { path: '/wallet/balance' } }` puts it in the real shell with fixtures from `src/storybook/sampleData.ts`. Add proposed pieces in `render`. Example: `src/mockups/Wallet.stories.tsx`.
4. Anything that is not an existing primitive: wrap it in `<NewComponent name="X">` (`src/mockups/NewComponent.tsx`). The dashed "New component: X" label shows in the screenshot. List every such component in the story's JSDoc description, under "New components in this mockup".
5. Phone variant: a second story with `globals: { viewport: { value: 'mobile1', isRotated: false } }`.
6. Screenshots: `npm run ui:shot -- mockups-<page>--<story>` (1440 and 390 by default; PNGs land in `.cache/ui-shot/`). Today: `npm run ui:shot -- pages-<page>--<story>` from the real page story, or an e2e-seeded page if no page story exists.
7. Publish: put the chosen PNGs in one folder under `.cache/` with a `README.md` that shows today vs proposed in a table, then run `node scripts/push-shots.mjs <name> <folder>`. It pushes them to the branch `shots/<name>`, which is never merged, and prints the commit. Link `https://github.com/neocomdesk/neocom-desk/blob/<sha>/README.md` from the ticket. **No screenshot is committed to `develop`** (`.gitignore` blocks images under `docs/design/`).
8. Mockup stories are excluded from the manifest (`!manifest`) and from coverage (`src/mockups/**` in `vite.config.ts`). They are not smoke-rendered (`src/storybook/smoke/*.test.tsx` skips them: a mockup is a throwaway); typecheck and `src/mockups/mockups.test.ts` still run on them.
9. The PR that builds the mockup deletes its story. A mockup that is not chosen is deleted when its ticket closes. Git history keeps both. `Wallet.stories.tsx` stays as the worked example.

Decisions a mockup settles go in `docs/context/decisions/`, not in a README here.
