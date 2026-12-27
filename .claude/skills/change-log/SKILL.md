---
name: change-log
description: Write the release entry for everything on origin/develop since the last one, then publish it to the Help change log tab, Discord and the EVE forum thread. Use only when the user invokes /change-log, normally just before a develop to main promotion.
---

# Change log

One entry, reviewed once, published in three places. The record is
`src/features/help/changelog.md`, newest entry first.

## 1. Draft

1. `git fetch -q origin develop`. Read the newest entry from
   `git show origin/develop:src/features/help/changelog.md`; its `through` marker is the
   start commit. A period given in the arguments replaces it.
2. Note `git rev-parse origin/develop` as `<head>`, then list the commits:
   `git log <through>..<head> --no-merges --pretty='%s'`.
3. Drop anything not user-facing: `test`, `chore`, `ci`, `docs`, `build`, `refactor`, `perf`
   commits, plus fix-ups of an unreleased feature (review fixes, test fixes).
4. Find the new features: anything that did not exist at `<through>`. Check against that
   commit (`git ls-tree` / `git grep`), not only commit subjects. Give each its own section,
   headed `**New: <Feature>**`, and describe it as it stands now, as a first announcement.
   Every later commit to it is folded into that description. These sections go first.
5. Group the remaining changes by app area (Fittings, Market, Overview and so on). Fold
   related commits into one bullet. Small leftovers go under a final **Everything Else**.
6. Show the draft in a single code block and wait for the user to edit or approve it.

## Format

- Title: `<Mon D> – <Mon D>, <YYYY>`, unique in the file.
- Each section header is bold on its own line, followed by `- ` bullets.
- English. No icons, no emoji, no video links.
- About 20 bullets across 4-6 sections (up to about 40 for a long period), one short
  sentence each, in player-facing words. No ticket numbers, commit prefixes or internal
  terms (never "feeder" or "Collector"; do not mention hidden rules).
- Stay under 4000 characters, keeping the highest-impact items.

## 2. Record

After approval, on a branch off `origin/develop` in a worktree, add above the newest entry:

```
## <title>

<!-- through: <head> -->

<approved sections>
```

Run
`npx vitest run src/features/help/changelogEntries.test.ts`, open a PR into `develop` and
arm auto-merge. Before any promotion, confirm with `gh pr view` that it merged, so the tab
ships with the release.

## 3. Publish

Ask whether to post now or after the promotion is live. Then, from a checkout whose newest
entry is this one (the entry branch, or `develop` after a fetch and fast-forward):

1. `node scripts/post-changelog.mjs --dry-run` and check it matches the approved text.
2. `node --env-file=<main checkout>/.env scripts/post-changelog.mjs` posts to Discord
   `#change-log`. If a later message fails, rerun with the `--from=<n>` it prints. It needs `DISCORD_CHANGELOG_WEBHOOK`; if unset, give the dry-run text to
   paste. Never print or commit the webhook URL.
3. Give the user the entry, with its bold title, in one code block to post as a reply on the
   forum thread:
   https://forums.eveonline.com/t/neocom-desk-eve-online-app-tool-for-web-android-and-ios-browser-install/517950
