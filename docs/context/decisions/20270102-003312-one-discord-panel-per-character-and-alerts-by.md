# Scope decisions — One Discord panel per Character and alerts by DM through a server link (issue #8049)

_Recorded 2027-01-02 · issue #8049._

- **One Discord panel per Character.** It shows which Discord account gets alerts and how it was linked, the linked servers, and one Unlink.
- **A server's Discord Link is enough for alerts by DM.** The server takes the account from that link and sends with that server's bot. The client never names an account. Choices stay off until ticked.
- **`/link` names the account when the pilot uses it.** Without it, servers naming different accounts get no alerts until `/link` picks one.
- **Server-link choices belong to one account.** If the links come to name another account, nothing is sent and the choices show as off.
- **Unlink removes alerts by default and a server only when ticked.** Removing a server takes its roles; turning alerts off never does. Role sync, officer views and corporation DMs never read or delete the alert link.
