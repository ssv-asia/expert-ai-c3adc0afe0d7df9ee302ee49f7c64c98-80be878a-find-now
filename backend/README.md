# Find Now API

Accounts, sync and photo storage for the web app. One Cloudflare Worker (`worker.js`) with a D1 database and an R2 bucket. No email is sent and no third-party service is used.

| | |
|---|---|
| Host | `https://findapi.ssv.asia` (also `findnow-api.arthouse.workers.dev`) |
| Database | D1 `findnow` (schema in `schema.sql`) |
| Photos | R2 bucket `findnow-photos`, keyed `<library>/<node>/<rev>-<photo|cutout>` |

## How it works
- **Passwords never reach the server.** The browser stretches the password (PBKDF2-SHA256, 310,000 rounds, salted with the email) and sends the 64-hex result; the server stores a salted SHA-256 of that. Sessions are random 256-bit tokens, stored hashed, valid 90 days.
- **A library** is the unit of sharing. Each account owns one; others join with the owner's 8-character invite code. Members see and edit everything in it.
- **Sync** is per record (`n:` node, `p:` person, `f:` field, `e:` event). The client pushes records whose hash changed, with a version stamp; the server keeps the newest stamp per record and numbers every accepted write (`seq`). Clients pull everything after the last `seq` they saw. Deletions are tombstones.
- **demo@ssv.asia** is flagged read-only on the server: writes are refused unless the seed key header is present. Password `finddemo`.
- Abuse limits: 8 failed logins per email+IP per 15 minutes, 10 sign-ups per IP per day.

## Run and test locally
```bash
npm ci
npm test              # 44 checks against the real Worker on simulated D1/R2
node dev.mjs 8787     # local API for the web app: open the app with ?api=http://localhost:8787
```

## Deploy
```bash
CF_ACCOUNT_ID=... CF_ZONE_ID=... CF_API_TOKEN=... node deploy.mjs
```
Token scopes: Workers Scripts Edit, D1 Edit, Workers R2 Storage Edit (account), Workers Routes Edit, DNS Edit (zone). It creates the database and bucket if missing, applies the schema, uploads the Worker with its bindings and a generated seed key (kept in `.seed-key`, git-ignored), and attaches the custom domain.

## Seed the demo account
Load `?demo=1` in the built app, run `await window.__seed.export()` in the console, save the JSON, then `node seed-demo.mjs dump.json`.

## Not built (honest list)
- No password reset by email (there is no mail service). Keep a backup.
- Conflicts are last-write-wins per record; two people editing the same item at the same second keep the later one.
- Native iOS/Android builds do not sync yet; accounts are web-only for now.
