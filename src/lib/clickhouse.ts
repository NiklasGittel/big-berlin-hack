import { createClient, type ClickHouseClient } from "@clickhouse/client";

const URL = process.env.CLICKHOUSE_URL ?? "http://localhost:8123";
const USERNAME = process.env.CLICKHOUSE_USER ?? "default";
const PASSWORD = process.env.CLICKHOUSE_PASSWORD ?? "";
export const DATABASE = process.env.CLICKHOUSE_DATABASE ?? "referral_shelf";

let client: ClickHouseClient | null = null;
let schema: Promise<void> | null = null;

function connect(database?: string): ClickHouseClient {
  return createClient({
    url: URL,
    username: USERNAME,
    password: PASSWORD,
    database,
    clickhouse_settings: {
      // Int64 columns come back as JS numbers rather than strings.
      output_format_json_quote_64bit_integers: 0,
    },
  });
}

/**
 * Creates the database and tables once per process.
 *
 * `codes` is a ReplacingMergeTree so a re-posted id collapses to its newest version instead
 * of duplicating, and `company_research` caches what Tavily found about each company the same
 * way. Copies are not a column: counting them with UPDATEs would fight the engine, so every
 * view and copy is a row in the append-only `code_events` table and the shelf aggregates it.
 */
async function ensureSchema(): Promise<void> {
  const bootstrap = connect();
  try {
    await bootstrap.command({ query: `CREATE DATABASE IF NOT EXISTS ${DATABASE}` });
  } finally {
    await bootstrap.close();
  }

  const ch = connect(DATABASE);
  try {
    await ch.command({
      query: `
        CREATE TABLE IF NOT EXISTS codes (
          id         UUID,
          company    String,
          category   LowCardinality(String),
          perk       String,
          code       String,
          url        String,
          note       String,
          created_at DateTime64(3, 'UTC'),
          version    UInt64
        )
        ENGINE = ReplacingMergeTree(version)
        ORDER BY id
      `,
    });
    await ch.command({
      query: `
        CREATE TABLE IF NOT EXISTS company_research (
          company    String,
          summary    String,
          sources    String,
          fetched_at DateTime64(3, 'UTC'),
          version    UInt64
        )
        ENGINE = ReplacingMergeTree(version)
        ORDER BY company
      `,
    });
    await ch.command({
      query: `
        CREATE TABLE IF NOT EXISTS code_events (
          code_id UUID,
          kind    LowCardinality(String),
          at      DateTime64(3, 'UTC')
        )
        ENGINE = MergeTree
        PARTITION BY toYYYYMM(at)
        ORDER BY (code_id, at)
      `,
    });
  } finally {
    await ch.close();
  }
}

/** The shared client, with the schema guaranteed to exist. */
export async function ch(): Promise<ClickHouseClient> {
  schema ??= ensureSchema();
  try {
    await schema;
  } catch (error) {
    // A failed bootstrap must not be cached forever: the database may just be starting.
    schema = null;
    throw error;
  }
  client ??= connect(DATABASE);
  return client;
}

/** ClickHouse wants `2026-11-29 10:15:30.123`, not an ISO string with a `T` and a `Z`. */
export function toClickHouseDateTime(date: Date): string {
  return date.toISOString().replace("T", " ").replace("Z", "");
}
