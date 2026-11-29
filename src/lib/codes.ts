import { randomUUID } from "node:crypto";
import { ch, toClickHouseDateTime } from "@/lib/clickhouse";
import { CATALOG, isCategory, type Category } from "@/lib/catalog";

export type ReferralCode = {
  id: string;
  company: string;
  category: Category;
  perk: string;
  code: string;
  url: string | null;
  note: string | null;
  copies: number;
  views: number;
  worked: number;
  failed: number;
  createdAt: number;
};

/**
 * What the shelf is allowed to know. The code and its referral link are deliberately left
 * out: they are the thing the detail page exists to hand over, so they never travel with a
 * listing — not in the HTML, not in the RSC payload, not in the public list endpoint.
 */
export type CodeListing = Omit<ReferralCode, "code" | "url">;

export function toListing(item: ReferralCode): CodeListing {
  return {
    id: item.id,
    company: item.company,
    category: item.category,
    perk: item.perk,
    note: item.note,
    copies: item.copies,
    views: item.views,
    worked: item.worked,
    failed: item.failed,
    createdAt: item.createdAt,
  };
}

type Row = {
  id: string;
  company: string;
  category: string;
  perk: string;
  code: string;
  url: string;
  note: string;
  copies: number;
  views: number;
  worked: number;
  failed: number;
  created_at_ms: number;
};

function toCode(row: Row): ReferralCode {
  return {
    id: row.id,
    company: row.company,
    category: isCategory(row.category) ? row.category : "Other",
    perk: row.perk,
    code: row.code,
    url: row.url || null,
    note: row.note || null,
    copies: Number(row.copies) || 0,
    views: Number(row.views) || 0,
    worked: Number(row.worked) || 0,
    failed: Number(row.failed) || 0,
    createdAt: Number(row.created_at_ms),
  };
}

/**
 * One row per code with its event counts. `FINAL` collapses the ReplacingMergeTree, and views
 * and copies are aggregated from the event table rather than kept in columns.
 */
const SELECT_CODES = `
  SELECT
    toString(c.id)                        AS id,
    c.company                             AS company,
    c.category                            AS category,
    c.perk                                AS perk,
    c.code                                AS code,
    c.url                                 AS url,
    c.note                                AS note,
    toUnixTimestamp64Milli(c.created_at)  AS created_at_ms,
    e.copies                              AS copies,
    e.views                               AS views,
    e.worked                              AS worked,
    e.failed                              AS failed
  FROM codes AS c FINAL
  LEFT JOIN (
    SELECT
      code_id,
      countIf(kind = 'copy')   AS copies,
      countIf(kind = 'view')   AS views,
      countIf(kind = 'worked') AS worked,
      countIf(kind = 'failed') AS failed
    FROM code_events
    GROUP BY code_id
  ) AS e ON e.code_id = c.id
`;

export async function listCodes(): Promise<ReferralCode[]> {
  const client = await ch();
  const result = await client.query({
    query: `${SELECT_CODES} ORDER BY c.created_at DESC LIMIT 1000`,
    format: "JSONEachRow",
  });

  const rows = await result.json<Row>();
  return rows.map(toCode);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One code by id, for its detail page. Returns null for an unknown or malformed id. */
export async function getCode(id: string): Promise<ReferralCode | null> {
  if (!UUID.test(id)) return null;

  const client = await ch();
  const result = await client.query({
    query: `${SELECT_CODES} WHERE c.id = {id:UUID} LIMIT 1`,
    query_params: { id },
    format: "JSONEachRow",
  });

  const [row] = await result.json<Row>();
  return row ? toCode(row) : null;
}

/** The company's other codes, for the "more from" list on a detail page. */
export async function otherCodesFor(company: string, exceptId: string): Promise<ReferralCode[]> {
  const client = await ch();
  const result = await client.query({
    query: `${SELECT_CODES} WHERE c.company = {company:String} AND c.id != {id:UUID}
            ORDER BY c.created_at DESC LIMIT 5`,
    query_params: { company, id: exceptId },
    format: "JSONEachRow",
  });

  const rows = await result.json<Row>();
  return rows.map(toCode);
}

export type NewCode = {
  company: string;
  category: string;
  perk: string;
  code: string;
  url?: string;
  note?: string;
};

export type ValidationError = { field: keyof NewCode; message: string };

const MAX = { company: 60, perk: 140, code: 120, url: 400, note: 240 };

/** Validates and normalises a submission. Returns the stored row, or the first problem with it. */
export async function createCode(
  input: NewCode,
): Promise<{ ok: true; code: ReferralCode } | { ok: false; error: ValidationError }> {
  const company = input.company.trim().replace(/\s+/g, " ");
  const perk = input.perk.trim();
  const code = input.code.trim();
  const url = (input.url ?? "").trim();
  const note = (input.note ?? "").trim();

  if (!company) return { ok: false, error: { field: "company", message: "Add the company name." } };
  if (company.length > MAX.company)
    return { ok: false, error: { field: "company", message: `Keep the company under ${MAX.company} characters.` } };
  if (!perk) return { ok: false, error: { field: "perk", message: "Say what each side gets." } };
  if (perk.length > MAX.perk)
    return { ok: false, error: { field: "perk", message: `Keep this under ${MAX.perk} characters.` } };
  if (!code) return { ok: false, error: { field: "code", message: "Add the code or referral link." } };
  if (code.length > MAX.code)
    return { ok: false, error: { field: "code", message: `Keep the code under ${MAX.code} characters.` } };
  if (url && !/^https:\/\/[^\s]+\.[^\s]+/i.test(url))
    return { ok: false, error: { field: "url", message: "The landing page has to be a full https:// address." } };
  if (url.length > MAX.url) return { ok: false, error: { field: "url", message: "That link is too long." } };
  if (note.length > MAX.note)
    return { ok: false, error: { field: "note", message: `Keep the conditions under ${MAX.note} characters.` } };

  const known = CATALOG.find((entry) => entry.name.toLowerCase() === company.toLowerCase());
  const category: Category = isCategory(input.category) ? input.category : known?.category ?? "Other";

  const now = new Date();
  const row: ReferralCode = {
    id: randomUUID(),
    company: known?.name ?? company,
    category,
    perk,
    code,
    url: url || null,
    note: note || null,
    copies: 0,
    views: 0,
    worked: 0,
    failed: 0,
    createdAt: now.getTime(),
  };

  const client = await ch();
  await client.insert({
    table: "codes",
    format: "JSONEachRow",
    values: [
      {
        id: row.id,
        company: row.company,
        category: row.category,
        perk: row.perk,
        code: row.code,
        url: row.url ?? "",
        note: row.note ?? "",
        created_at: toClickHouseDateTime(now),
        version: now.getTime(),
      },
    ],
  });

  return { ok: true, code: row };
}

export type EventKind = "view" | "copy" | "worked" | "failed" | "unlock" | "sms";

/**
 * Records what someone did with a code: opened its page, took the code, and afterwards came
 * back to say whether it actually paid out. Appended as events, which is what ClickHouse is
 * for — `async_insert` batches the single rows these produce, and together they give a
 * view → copy → worked funnel per code and per company.
 */
export async function recordEvent(id: string, kind: EventKind): Promise<void> {
  if (!UUID.test(id)) return;

  const client = await ch();
  await client.insert({
    table: "code_events",
    format: "JSONEachRow",
    values: [{ code_id: id, kind, at: toClickHouseDateTime(new Date()) }],
    clickhouse_settings: { async_insert: 1, wait_for_async_insert: 0 },
  });
}

/** A read that is allowed to fail: the pages render a "database down" state instead of throwing. */
export type ReadResult<T> = { ok: true; data: T } | { ok: false; error: string };

function failed(error: unknown): { ok: false; error: string } {
  const message = error instanceof Error ? error.message : String(error);
  console.error("[clickhouse] read failed:", message);
  return { ok: false, error: message };
}

export async function tryListCodes(): Promise<ReadResult<ReferralCode[]>> {
  try {
    return { ok: true, data: await listCodes() };
  } catch (error) {
    return failed(error);
  }
}

export async function tryGetDeal(
  id: string,
): Promise<ReadResult<{ item: ReferralCode | null; others: ReferralCode[] }>> {
  try {
    const item = await getCode(id);
    const others = item ? await otherCodesFor(item.company, item.id) : [];
    return { ok: true, data: { item, others } };
  } catch (error) {
    return failed(error);
  }
}
