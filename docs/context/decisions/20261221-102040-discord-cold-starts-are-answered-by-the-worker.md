# Scope decisions — Discord cold starts are answered by the Worker

_Recorded 2026-12-21._

- **When `discordInteractions` has not answered a command or button after 2 s, the `/discord` Worker answers Discord with an ephemeral deferred reply and later edits the function's reply in.** A sleeping function took about 3.5 s to wake and answer, so the first command after a quiet spell showed "The application did not respond" although the work was done. A deferral sent from inside the function cannot help, because the function is not running yet.
- **No always-warm instance.** `minInstances` stays unset.
- **The function is unchanged.** If it also tries to defer through Discord's callback endpoint and loses the race, that call fails and it returns the finished reply, which the Worker edits in. If it wins, it returns 202 and the Worker edits nothing.
- **The Worker does not verify signatures.** The function still does, and a refused request is never edited. A forged command carrying signature headers, sent to a cold function, gets the deferred reply. A PING or a request without those headers is never deferred.
- **Every command and button reply must stay ephemeral and be a new message**, since that is what the Worker's deferral promises.
