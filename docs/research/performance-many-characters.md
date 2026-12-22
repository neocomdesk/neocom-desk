# Performance with 1, 20 and 50 characters (#7703)

Measured 2026-12-22. App: production `dist` from CI run 51030058916, commit 5e05b5d60. No request reached the real ESI.

## Method

- Spec: `scripts/dev/video/captures/perf-measure.video.ts`. Roster: `scripts/dev/video/scenes/perf/roster.ts`.
- Each character: 600 asset stacks, 27 orders, 10 industry jobs, 4 colonies; skills, queue and wallet copied from the video cast.
- Run: `gh run download <run> -n dist -D <dir>`, `npx vite preview --outDir <dir> --port 5297`, then `VIDEO_VITE_PORT=5297 PERF_SIZE=50 [PERF_PROFILE=mobile] npm run video:smoke -- perf-measure -g "perf pages"` (also `perf requests`, `perf languages` with `PERF_LONG_NAMES=1`).
- Desktop 1440x900. Phone 390x844, touch, 4x CPU slowdown.
- Times are warm opens (data already cached), median of 3. "Usable" is the last change in element count. A cold first visit was not timed.
- Block is the longest main-thread task. 0 means none over 50 ms. Scroll, sort, picker and switching were done once per run.

## Pages (1 / 20 / 50 characters)

### Desktop

| Page                  | Usable ms        | Block ms  | DOM nodes         | Heap MB      |
| --------------------- | ---------------- | --------- | ----------------- | ------------ |
| Overview              | 690 / 733 / 736  | 0 / 0 / 0 | 553 / 565 / 565   | 25 / 26 / 28 |
| Characters cards      | 709 / 809 / 892  | 0 / 0 / 0 | 359 / 1028 / 2078 | 16 / 22 / 32 |
| Characters table      | 709 / 840 / 1042 | 0 / 0 / 0 | 413 / 1025 / 1985 | 17 / 25 / 37 |
| Assets                | 910 / 810 / 810  | 0 / 0 / 0 | 526 / 541 / 541   | 23 / 25 / 27 |
| Notification settings | 508 / 510 / 511  | 0 / 0 / 0 | 637 / 649 / 649   | 13 / 14 / 15 |

### Phone

| Page                  | Usable ms          | Block ms        | DOM nodes         | Heap MB      |
| --------------------- | ------------------ | --------------- | ----------------- | ------------ |
| Overview              | 1415 / 1819 / 2330 | 135 / 130 / 140 | 547 / 559 / 559   | 25 / 26 / 28 |
| Characters cards      | 736 / 1420 / 2321  | 151 / 138 / 174 | 352 / 1021 / 2071 | 16 / 23 / 32 |
| Characters table      | 858 / 1493 / 2733  | 144 / 132 / 173 | 406 / 1018 / 1978 | 17 / 25 / 37 |
| Assets                | 1223 / 1318 / 1417 | 136 / 133 / 140 | 511 / 525 / 525   | 23 / 25 / 28 |
| Notification settings | 716 / 720 / 817    | 134 / 137 / 141 | 481 / 485 / 485   | 13 / 14 / 14 |

Interactions at 50: longest block while scrolling the Characters table on a phone 263 ms (112 ms at 20); sorting it 120 ms; switching character up to 206 ms. Desktop: no block in any interaction.

Assets was timed with its 4 locations collapsed, so no item rows were drawn. Opening one location on a phone at 50: 71 ms block.

Phone picker at 50: 0.5-1.2 s from tap to open (block up to 100 ms). This includes the More tap and test-driver waits.

### German and Japanese, 50 characters (usable ms / block ms)

| Page             | Desktop de | Desktop ja | Phone de   | Phone ja   |
| ---------------- | ---------- | ---------- | ---------- | ---------- |
| Overview         | 612 / 0    | 612 / 0    | 2328 / 136 | 2428 / 138 |
| Characters cards | 633 / 0    | 638 / 0    | 2899 / 175 | 2819 / 179 |
| Characters table | 756 / 0    | 746 / 0    | 2624 / 163 | 2819 / 163 |

Phone table scroll block: 264 ms (de), 262 ms (ja).

## ESI requests

| Characters | Cold start (Overview) | Heavy check (every 10 min) | Light check | One hour, hidden |
| ---------- | --------------------- | -------------------------- | ----------- | ---------------- |
| 1          | 34                    | 28-29                      | 2-3         | 175              |
| 20         | 245                   | 342-485                    | 40-79       | 2,968            |
| 50         | 575                   | 869-1,205                  | 100-200     | 7,395            |

Decision `20261109-220510` recorded about 380 per check for 20. Today's average is 247 per 5 minutes, peak 485.

Against the limits (calculated, the mock sends no limit headers):

- Rate limit buckets are per application and character ([ESI docs](https://developers.eveonline.com/docs/services/esi/rate-limiting/)), so more characters do not share one.
- The error limit (100 non-2xx/3xx per minute) is shared. One endpoint failing for all 50 characters uses about half of it in one check; two would reach it.
- The app sends at most 12 requests at once (`src/esi/budget.ts`) and polls 3 characters at a time.

The mock sends no `Expires` or `ETag`. Real traffic may be lower (longer cache times, 304 answers) or higher (contracts, mail and notifications are empty in the mock, so no follow-up reads happen).

## Languages and layout

All eight languages, 50 long names, both sizes: no sideways page scroll (the phone table view does scroll sideways inside the table). Names are clipped in every language. Japanese phone table headings break one letter per line. The languages were checked by an overflow script plus a few screenshots, not by reading all 80.

## Worst three

1. Background requests: 7,395 per hour at 50 characters. #7725 (re-counted 2026-12-22 on the dev server after the change: 5,389; colony detail 0, location 300.)
2. Phone with 50 characters: Characters table opens in 2.7 s with 263 ms blocks on scroll; Overview opens in 2.3 s. #7726
3. Long names are cut so characters look the same. #7727

Also: the character picker has no search. #7728

Nothing else was slow.
