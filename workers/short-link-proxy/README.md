# api.neocomdesk.com Worker

Serves two paths: `/short` (below) and `/discord` (the Discord bot's interactions
endpoint, see "Discord" at the end).

Puts the `shortStartLink` Firebase function (`functions/src/shortStartLink.ts`)
behind our own address, `https://api.neocomdesk.com/short`, so the
`cloudfunctions.net` address is never shown or called by the app. It serves only
`/short`, passes `GET` (query string) and `POST` (JSON or form body) through to
the function and returns the function's answer, status and `Retry-After`
unchanged, and answers the CORS preflight itself (any origin: a script has none).

## Who is calling

The function limits new short links per caller (an IP, hashed). From here every
request reaches it from Cloudflare, so the Worker tells it who the caller is in
`x-short-link-client` (`cf-connecting-ip`) and signs that with a shared secret in
`x-short-link-proxy`. The function believes the claim only when the secret
matches `SHORT_LINK_PROXY_SECRET` in `functions/.env`; anyone calling the function
directly is identified by their own address. The Worker rebuilds the headers it
sends, so a caller can't pass either one through.

The Worker also caps each IP at 10 requests a minute itself (`LIMITER` in
`wrangler.toml`), answering `429` before the request reaches the function, and
gives up on the function after 15 seconds with a `502`.

## Setup (Shawn)

Pick one long random secret (for example `openssl rand -hex 32`) and use it twice.

1. Function side: add `SHORT_LINK_PROXY_SECRET=<secret>` to `functions/.env`
   (gitignored), then redeploy:

   ```
   FUNCTIONS_DISCOVERY_TIMEOUT=120 FIREBASE_FUNCTIONS_DISCOVERY_OUTPUT_PATH=true \
     npx firebase deploy --only functions:shortStartLink --project neocom-desk
   ```

2. Worker side:

   ```
   cd workers/short-link-proxy
   npx wrangler@4 secret put PROXY_SECRET     # paste the same secret
   npx wrangler@4 deploy
   ```

`wrangler deploy` creates the `api.neocomdesk.com` DNS record and certificate (a
custom domain in `wrangler.toml`; Cloudflare manages the zone). The address is
`SHORT_LINK_ENDPOINT` in `src/features/survey/shortStartLink.ts`.

Check it:

```
curl -i -X POST https://api.neocomdesk.com/short -H 'Content-Type: application/json' -d '{"rate":500}'
```

answers `400 {"error":"rate must be a number from 0 to 100"}`.

## Discord

`/discord` passes Discord's POST (the exact body bytes plus `x-signature-ed25519` and
`x-signature-timestamp`) to the `discordInteractions` function, which checks the signature
itself. It adds no secret and is not rate limited, because every click in every server
arrives from Discord's addresses. Discord wants an answer in 3 s and a sleeping function
takes longer than that to start, so after 2 s the Worker answers a command or button with
an ephemeral "thinking" (type 5) and, when the function replies, edits that reply in with
the interaction token. A PING is never deferred: it gets the function's answer or a `502`
after 2.8 s.

One-time setup (Shawn), for the dev and production Discord applications:

1. In the Discord developer portal create two applications. Note each Application ID and
   Public Key, and from each Bot page a bot token.
2. Store the applications as one secret, a JSON list with an entry per application
   (`firebase functions:secrets:set DISCORD_APPS --project neocom-desk`, paste):
   `[{"id":"<application id>","publicKey":"<public key>","botToken":"<bot token>"}]`
3. Deploy the function and the Worker:
   `firebase deploy --only functions:discordInteractions --project neocom-desk`, then
   `cd workers/short-link-proxy && npx wrangler@4 deploy`.
4. In each application's General Information, set **Interactions Endpoint URL** to
   `https://api.neocomdesk.com/discord`. Discord sends a signed PING and only saves the URL
   if the answer is right.

The first time a server is linked, try renaming its owner: Discord's docs do not say whether a
bot may, and the answer decides whether an owner's name can follow their Character.
