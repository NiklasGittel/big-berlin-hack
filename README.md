# Referral Shelf

A two-sided marketplace for referral codes from apps like Revolut, N26 or Trade Republic.
One side posts a code, the other side browses by company and copies one before signing up.

## Stack

- Next.js 16 (App Router, React 19, Server Actions)
- Tailwind CSS v4 + shadcn/ui (`radix-nova` style)
- ClickHouse via `@clickhouse/client` — `codes` in a ReplacingMergeTree, copies as append-only events

## Design

Pinterest layout, Apple typography, light mode only. Text is set in the system stack, so
Apple devices render San Francisco and everyone else falls back to Inter; headings get
Apple's tighter tracking and semibold weights rather than heavy ones. White chrome,
`#e60023` on the one red call to action, `#efefef` fills instead of borders, and pill-shaped
controls throughout. Codes are a single centred list: each row carries the company's real
app icon, the perk, the code and a copy button. Red is reserved for "Share a code" in the
header so the list stays quiet. The palette lives in
`src/app/globals.css`; `.dark` holds the same values as `:root`, so no stray class can flip
the page into a dark theme.

## Run it

```bash
pnpm install
docker compose up -d   # ClickHouse on :8123, data in a named volume
pnpm seed              # optional: six demo codes so the grid has something in it
pnpm dev               # http://localhost:3000
```

The database and both tables are created on first use, so there is no migration step. Copy
`.env.example` to `.env.local` to point at ClickHouse Cloud instead of the local container:

| Variable | Default |
| --- | --- |
| `CLICKHOUSE_URL` | `http://localhost:8123` |
| `CLICKHOUSE_USER` | `default` |
| `CLICKHOUSE_PASSWORD` | empty |
| `CLICKHOUSE_DATABASE` | `referral_shelf` |
| `TAVILY_API_KEY` | empty — research section hidden |
| `VONAGE_API_KEY` | empty — "send to my phone" hidden |
| `VONAGE_API_SECRET` | empty |
| `VONAGE_FROM` | empty — sender shown on the handset |
| `VONAGE_API_HOST` | `api-eu.nexmo.com` |

The seeded codes are examples, not working referrals; the NeoTaste and Revolut entries posted
through the UI are real.

### App icons

`pnpm logos` pulls each company's icon from the App Store (matched on publisher name, saved to
`public/logos/`) and regenerates `src/lib/logos.ts`. A company with no icon falls back to a
coloured monogram, so adding one to `src/lib/catalog.ts` and re-running the script is all it
takes.

### Why these two tables

```sql
codes       ReplacingMergeTree(version) ORDER BY id   -- one row per code, re-posts collapse
code_events MergeTree PARTITION BY toYYYYMM(at)       -- one row per copy, never updated
```

ClickHouse is built for appends, not for `UPDATE … SET copies = copies + 1`. So taking a code
writes an event and the shelf aggregates it in the read query, which also leaves a real funnel
to query later — most-taken companies, copies per day, which perks convert:

```sql
SELECT c.company, count() AS taken
FROM code_events AS e
JOIN codes AS c FINAL ON c.id = e.code_id
WHERE e.kind = 'copy'
GROUP BY c.company
ORDER BY taken DESC;
```

Reads use `FINAL` so a replaced row never shows twice; copy events go in with `async_insert`,
so a burst of clicks batches server-side instead of one part per click.

## How it works

| Path | Purpose |
| --- | --- |
| `src/lib/catalog.ts` | Categories and the list of apps with public referral programmes (autocomplete + category pre-fill) |
| `src/lib/clickhouse.ts` | ClickHouse client, database and table bootstrap |
| `src/lib/codes.ts` | Read, validate and write codes |
| `src/app/actions.ts` | Server actions: `submitCode`, `trackCopy` |
| `src/app/page.tsx` | Per-request read of the shelf, streamed into a Suspense boundary |
| `src/components/shelf.tsx` | Search, company chips, category and sort filters, masonry grid |
| `src/components/code-card.tsx` | One list row: app icon, perk, link to the deal page |
| `src/app/c/[id]/page.tsx` | The deal page: the code itself, conditions, Tavily research, stats |
| `src/lib/tavily.ts` | Company research through Tavily, cached in ClickHouse for a week |
| `scripts/seed.mjs` | `pnpm seed` — demo rows for the list |
| `scripts/fetch-logos.mjs` | `pnpm logos` — downloads app icons, writes `src/lib/logos.ts` |
| `docker-compose.yml` | Local ClickHouse 25.8 |
| `src/components/submit-code-dialog.tsx` | The submission form |
| `src/app/api/codes/route.ts` | JSON API, so another client can read or post codes |

### Codes are behind the deal page

A listing never carries the code or the referral link — not in the HTML, not in the RSC
payload, not in the list endpoint. `toListing()` in `src/lib/codes.ts` strips both, and
`/c/<id>` is the only place that hands them over. That is also what makes the funnel real: a
deal page records a `view` event, the copy button a `copy`, and the confirmation buttons a
`worked` or a `failed` — four event kinds in one `code_events` table.

### The paywall is fake, and the gate is not

Taking a code costs €1.49, or €4.99 a month for Shelf Pro — except nothing is charged, no
card details are asked for, and picking a plan only writes a flag to localStorage. It is a
prototype of the business model, labelled as such in the dialog.

What is real is the gate: the code is not in the page until `revealCode()` hands it over, so
"unlocking" is a server round trip rather than a blur you can delete in devtools. That round
trip writes an `unlock` event, which sits between `view` and `copy` in the funnel.

**Posting is free and stays free.** The submit dialog has no gate, and the paywall points at
it twice — contributing supply is the thing the marketplace is short of, so charging for it
would be backwards.

### Did it work?

A referral code is only worth anything if it still pays out, so the deal page asks after the
fact: **It worked** / **Didn't work**. Each answer is an event, counted back into the list as
"N confirmed" and into the deal page's tiles. The browser remembers that this visitor already
answered (localStorage, so the page stops asking); the count itself lives in ClickHouse. It is
a trust signal, not an authentication — one person with two browsers can answer twice.

```sql
-- which companies' codes are still paying out
SELECT c.company,
       countIf(e.kind = 'worked') AS worked,
       countIf(e.kind = 'failed') AS failed
FROM code_events AS e
JOIN codes AS c FINAL ON c.id = e.code_id
GROUP BY c.company
ORDER BY worked DESC;
```

### Research with Tavily

`src/lib/tavily.ts` asks Tavily what each company's referral programme actually gives both
sides, and shows it on the deal page with its sources. Answers are cached in the
`company_research` table for seven days, so a popular company is researched once rather than
once per visit. Set `TAVILY_API_KEY` in `.env.local` to switch it on; without a key the
section simply does not render.

### Send to my phone with Vonage

An unlocked code gets a **Send to my phone** button: `src/lib/vonage.ts` posts one SMS to the
[Vonage Messages API](https://developer.vonage.com/en/api/messages) (`POST /v1/messages`, Basic
auth with the key and secret, so there is no application private key to carry around). Numbers
go out as E.164 digits with no leading `+` or `00`, which is what the API wants.

The `textCode` server action takes only a code id and a phone number — the code itself is read
back out of ClickHouse on the server, so the action cannot be used to put arbitrary text into
an SMS — and sending is capped at three texts per number and thirty per instance per hour,
because an action that spends money on a client-supplied number is otherwise an SMS pump. Each
send is also an `sms` row in `code_events`, between `copy` and `worked` in the funnel.

Set the three `VONAGE_*` variables to switch it on; without them the button is not rendered. On
a Vonage trial account the recipient has to be on the dashboard's approved-number list, which
the error path reports back as its own message.

### API

```bash
# list, with optional company / category / q filters (no codes in the response)
curl 'http://localhost:3000/api/codes?company=Revolut'

# one deal, code and referral link included
curl 'http://localhost:3000/api/codes/<id>'

# post one
curl -X POST http://localhost:3000/api/codes \
  -H 'content-type: application/json' \
  -d '{"company":"Revolut","category":"Banking","perk":"We both get €10","code":"NIKLASR2026"}'
```

Validation lives in `createCode`, so the form and the API reject the same things
(missing fields, over-long values, a landing page that is not `https://`).

## Deploying (Firebase App Hosting)

The app is stateless, so the only thing a deploy needs is a ClickHouse it can reach over the
network. **The container has no local ClickHouse**, so a deploy without `CLICKHOUSE_URL` falls
back to `http://localhost:8123`, finds nothing, and every page renders the "can't reach its
database" state. `GET /api/health` says exactly which URL it tried and why it failed — check
it first whenever a deployed build looks broken.

1. Create a ClickHouse Cloud service and copy its HTTPS endpoint (port 8443).
2. Put the password and the Tavily key in Secret Manager:

   ```bash
   firebase apphosting:secrets:set clickhouse-password
   firebase apphosting:secrets:set tavily-api-key
   ```

3. In `apphosting.yaml`, set `CLICKHOUSE_URL` to your endpoint and uncomment the two secret
   blocks.
4. Push. The database and tables bootstrap themselves on the first request, so there is no
   migration step — but run `pnpm seed` against the cloud service if you want demo rows:

   ```bash
   CLICKHOUSE_URL=https://....clickhouse.cloud:8443 CLICKHOUSE_PASSWORD=... pnpm seed
   ```

Any other host works the same way: set the four `CLICKHOUSE_*` variables. Nothing is written
to the filesystem.
