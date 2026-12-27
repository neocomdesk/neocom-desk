# Scope decisions — The Help change log tab replaces "no in-app release notes"

_Recorded 2026-12-27._

- **Release notes are back, as the Change log tab under Help.** The old modal died
  because nobody appended entries. `/change-log` now writes the entry, and the same
  text goes to the tab, Discord `#change-log` and the EVE forum thread.
- **`src/features/help/changelog.md` is the one record.** The newest entry carries a
  `through` marker naming the last `develop` commit it covers; the next run starts there.
- **Entries describe `develop`**, because they are written just before the promotion
  to `main`, and they are English only. The tab label is translated.
- **No modal, badge or "new since last visit" state.**
- **The old `whatsNew.lastSeenVersion` settings row is left on existing devices**
  rather than migrated away; it never leaves the device.
- **`__APP_VERSION__` stays**: `src/instrument.ts` tags every Sentry release with it.
