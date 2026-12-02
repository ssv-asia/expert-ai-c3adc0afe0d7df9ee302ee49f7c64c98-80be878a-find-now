# Find Now API

Accounts, sync and photo storage for the web app. One Cloudflare Worker (`worker.js`) with a D1 database and an R2 bucket. No email is sent and no third-party service is used.

| | |
|---|---|
| Host | `https://findapi.ssv.asia` (also `findnow-api.arthouse.workers.dev`) |
| Database | D1 `findnow` (schema in `schema.sql`) |
| Photos | R2 bucket `findnow-photos`, keyed `<library>/<node>/<rev>-<photo|cutout>` |

## How it works
- **Sign-in is the Expert AI membership login (Ghost).** No passwords. The Worker asks the Ghost site's public member endpoints (`/members/api/integrity-token`, `send-magic-link`, `verify-otc`; the same ones the Expert AI gateway uses) to email a six-digit code. Existing Expert AI members are signed in with their normal code; a new email is signed up, which also adds them to the Ghost members list. Ghost sends the email, so there is no mail service to run or pay for. The Ghost address is the `GHOST_URL` variable (default `https://ssv.asia`).
- Sessions are random 256-bit tokens, stored hashed, valid 90 days. Codes expire in 10 minutes and lock after 5 wrong tries. Limits: 4 codes per email and 12 per IP every 10 minutes.
- **A library** is the unit of sharing. Each account owns one; others join with the owner's 8-character invite code. Members see and edit everything in it.
- **Sync** is per record (`n:` node, `p:` person, `f:` field, `e:` event). The client pushes records whose hash changed, with a version stamp; the server keeps the newest stamp per record and numbers every accepted write (`seq`). Clients pull everything after the last `seq` they saw. Deletions are tombstones.
- **demo@ssv.asia** is flagged read-only on the server: writes are refused unless the seed key header is present. One tap in the app, or enter the email with code `000000`. It never emails Ghost.

## Costs: free plan only, nothing ongoing
Everything runs inside Cloudflare's free tiers, and the Worker refuses work before it could cost money.
| Resource | Free allowance | What the app does |
|---|---|---|
| Workers requests | 100,000 a day | Sync on change and on focus, plus one light poll every 5 minutes per open tab. Over the limit the Worker simply returns errors until tomorrow; the free plan cannot be billed for it. |
| D1 | 5M reads and 100k writes a day, 5 GB | Only changed records are written. |
| R2 (the only thing that bills past its free tier) | 10 GB, 1M writes and 10M reads a month | Hard caps: 3 MB per photo, 300 MB per library, 8 GB across the service, 800,000 uploads a month. Past a cap, photo uploads are refused with a clear message and everything else keeps working. Replaced photos are deleted. |
| Ghost emails | Sent by the Ghost site, not by us | Rate limited as above. |
No Durable Objects, queues, KV, Workers AI or paid add-ons are used. Counters live in the `meta` table.

## Run and test locally
```bash
npm ci
npm test              # 61 checks against the real Worker on simulated D1/R2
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
- Sign-in needs the Ghost site to be up; if it is down, new sign-ins fail (already signed-in devices keep working for 90 days).
- Anyone can request a code for any email address, so Ghost may email that address once per request (limited as above). A CAPTCHA is not in place.
- Conflicts are last-write-wins per record; two people editing the same item at the same second keep the later one.
- Native iOS/Android builds do not sync yet; accounts are web-only for now.
