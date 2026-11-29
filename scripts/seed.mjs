// Fills the shelf with a handful of demo codes so the grid has something to show.
// They are examples, not working referral codes: `pnpm seed` then post your own.
import { randomUUID } from "node:crypto";
import { createClient } from "@clickhouse/client";

const DATABASE = process.env.CLICKHOUSE_DATABASE ?? "referral_shelf";
const options = {
  url: process.env.CLICKHOUSE_URL ?? "http://localhost:8123",
  username: process.env.CLICKHOUSE_USER ?? "default",
  password: process.env.CLICKHOUSE_PASSWORD ?? "",
};

const demo = [
  ["Revolut", "Banking", "We both get €10 after your first card payment", "DEMOREV10", "https://revolut.com/referral/demo", "New EU customers only."],
  ["Trade Republic", "Investing", "€20 in your account after your first trade", "DEMOTR20", "https://traderepublic.com/invite/demo", ""],
  ["Wise", "Banking", "Your first transfer up to £500 is free", "DEMOWISE", "", ""],
  ["HelloFresh", "Food", "€40 off your first two boxes, I get €20 credit", "DEMOHF40", "", "One box per household."],
  ["Uber", "Mobility", "€5 off your first three rides", "DEMOUBER5", "", ""],
  ["Notion", "Software", "$10 of credit on a paid plan for each of us", "DEMONOTION", "", ""],
];

const toClickHouseDateTime = (date) => date.toISOString().replace("T", " ").replace("Z", "");

const bootstrap = createClient(options);
await bootstrap.command({ query: `CREATE DATABASE IF NOT EXISTS ${DATABASE}` });
await bootstrap.close();

const ch = createClient({ ...options, database: DATABASE });

await ch.command({
  query: `
    CREATE TABLE IF NOT EXISTS codes (
      id UUID, company String, category LowCardinality(String), perk String, code String,
      url String, note String, created_at DateTime64(3, 'UTC'), version UInt64
    ) ENGINE = ReplacingMergeTree(version) ORDER BY id
  `,
});
await ch.command({
  query: `
    CREATE TABLE IF NOT EXISTS code_events (
      code_id UUID, kind LowCardinality(String), at DateTime64(3, 'UTC')
    ) ENGINE = MergeTree PARTITION BY toYYYYMM(at) ORDER BY (code_id, at)
  `,
});

const existing = await (
  await ch.query({
    query: "SELECT code FROM codes FINAL WHERE code IN {codes:Array(String)}",
    query_params: { codes: demo.map(([, , , code]) => code) },
    format: "JSONEachRow",
  })
).json();
const already = new Set(existing.map((row) => row.code));

const rows = demo
  .filter(([, , , code]) => !already.has(code))
  .map(([company, category, perk, code, url, note], index) => {
    const at = new Date(Date.now() - index * 3_600_000);
    return {
      id: randomUUID(),
      company,
      category,
      perk,
      code,
      url,
      note,
      created_at: toClickHouseDateTime(at),
      version: at.getTime(),
    };
  });

if (rows.length) await ch.insert({ table: "codes", format: "JSONEachRow", values: rows });
await ch.close();

console.log(rows.length ? `Seeded ${rows.length} demo codes.` : "Demo codes are already on the shelf.");
