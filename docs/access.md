# Cloudflare Access in front of Mint (ops note)

How the live install at `mint.travisvai.com` is gated. No secrets in this file.

## The chain

phone -> Cloudflare Access -> `cortex` tunnel -> access front on `127.0.0.1:8971`
(`scripts/access.mjs`, `lib/accessfront.mjs`) -> Mint on `127.0.0.1:8970`.

The access front checks the `cf-access-jwt-assertion` token on every request: signature
against the team keys, issuer, audience (the AUD tag), expiry and the allowed email. No valid
token is a 403. With `MINT_ACCESS_AUD` empty it refuses everything with a 503.

## The Access application

- Name: `Mint (owner only)`, self-hosted, domain `mint.travisvai.com` (whole host).
- Team: `tiny-firefly-451f.cloudflareaccess.com`.
- Login: One-time PIN only, auto-redirect on, session 24h, hidden from the App Launcher.
- One policy, `Owner only`: Allow, include a single email (the same address as
  `MINT_ACCESS_EMAILS`). No Everyone, domain or group rules, not even briefly.

## Where the AUD lives

`MINT_ACCESS_AUD` in `~/.local/share/mint/.env` (mode 600, read by `mint.service` as its
`EnvironmentFile`). The access front reads it at start-up.

## Rotating the AUD

1. Zero Trust, Access, Applications, `Mint (owner only)`, Overview: regenerate the
   Application Audience (AUD) tag, or delete and recreate the app with the same settings.
2. Put the new tag in `MINT_ACCESS_AUD` in `~/.local/share/mint/.env`; keep the file mode 600.
3. `systemctl --user restart mint`. The journal should read `access front on 127.0.0.1:8971
   for https://mint.travisvai.com` with no "refusing everything" note.
4. Check: `curl -sI https://mint.travisvai.com` is a 302 to the team login, and
   `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8971/` is 403.

Between steps 1 and 3 every request is refused (old tag no longer matches), which is the safe
direction.

## The first passkey owns the book

The fingerprint lock is on. Until someone enrols, the first passkey registered becomes the
owner of the book. That is why the policy admits one email only: the owner must open the site
and enrol before anyone else could. Nobody else, agents included, enrols a passkey.

## Bearer calls are unaffected

Cortex calls `http://127.0.0.1:8970/api/assistant/*` with `MINT_API_KEY` straight on loopback.
That path never touches Access or the front.
