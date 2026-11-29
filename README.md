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

## Deploying

The app is stateless now, so any host works — Vercel included. Create a ClickHouse Cloud
service, set the four `CLICKHOUSE_*` variables, and the schema bootstraps itself on the first
request. Nothing is written to the filesystem.
