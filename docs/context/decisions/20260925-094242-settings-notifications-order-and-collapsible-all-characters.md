# Scope decisions — Settings sections: Mobile tabs, This device, and the phone select

_Recorded 2026-09-25._

- **Mobile tabs is part of Display, not a section of its own.** The rail is one entry shorter. A `/settings/mobileTabs` link now lands on Display, the default.
- **"This device" is no longer a section. Its one action, Log out of all characters, is a card at the bottom of Data & storage,** titled "Log out". Behaviour is unchanged (`20260925-084119`). A `/settings/device` link, which nothing in the app makes, lands on Display too.
- **On a phone the section select sits on the right of the page header, on the title's line,** not in a row of its own under it.
