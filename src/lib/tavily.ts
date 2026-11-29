import { ch, toClickHouseDateTime } from "@/lib/clickhouse";

export type Source = { title: string; url: string };
export type Research = {
  company: string;
  summary: string;
  sources: Source[];
  fetchedAt: number;
};

const API = "https://api.tavily.com/search";
const KEY = process.env.TAVILY_API_KEY ?? "";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Research is optional: without a key the detail page simply leaves the section out. */
export function isTavilyConfigured(): boolean {
  return KEY.length > 0;
}

type CacheRow = { company: string; summary: string; sources: string; fetched_at_ms: number };

async function readCache(company: string): Promise<Research | null> {
  const client = await ch();
  const result = await client.query({
    query: `
      SELECT company, summary, sources, toUnixTimestamp64Milli(fetched_at) AS fetched_at_ms
      FROM company_research FINAL
      WHERE company = {company:String}
      LIMIT 1
    `,
    query_params: { company },
    format: "JSONEachRow",
  });

  const [row] = await result.json<CacheRow>();
  if (!row) return null;

  let sources: Source[] = [];
  try {
    sources = JSON.parse(row.sources) as Source[];
  } catch {
    sources = [];
  }

  return {
    company: row.company,
    summary: row.summary,
    sources,
    fetchedAt: Number(row.fetched_at_ms),
  };
}

async function writeCache(research: Research): Promise<void> {
  const client = await ch();
  await client.insert({
    table: "company_research",
    format: "JSONEachRow",
    values: [
      {
        company: research.company,
        summary: research.summary,
        sources: JSON.stringify(research.sources),
        fetched_at: toClickHouseDateTime(new Date(research.fetchedAt)),
        version: research.fetchedAt,
      },
    ],
  });
}

type TavilyResponse = {
  answer?: string;
  results?: { title?: string; url?: string }[];
};

/**
 * Asks Tavily what a company's referral programme actually gives each side, and caches the
 * answer in ClickHouse for a week so a popular company is researched once, not once per view.
 */
export async function researchCompany(company: string): Promise<Research | null> {
  const cached = await readCache(company);
  if (cached && Date.now() - cached.fetchedAt < MAX_AGE_MS) return cached;
  if (!isTavilyConfigured()) return cached;

  try {
    const response = await fetch(API, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${KEY}`,
      },
      body: JSON.stringify({
        query:
          `${company} referral programme: what the existing user and the new user each get, ` +
          `and the conditions for the bonus to pay out`,
        search_depth: "advanced",
        include_answer: "advanced",
        max_results: 5,
      }),
      // Tavily is a nice-to-have on the page; never let it hang the request.
      signal: AbortSignal.timeout(12_000),
    });

    if (!response.ok) return cached;

    const data = (await response.json()) as TavilyResponse;
    const summary = (data.answer ?? "").trim();
    if (!summary) return cached;

    const sources: Source[] = (data.results ?? [])
      .filter((result): result is { title: string; url: string } =>
        Boolean(result.url?.startsWith("https://")),
      )
      .slice(0, 4)
      .map((result) => ({ title: result.title || new URL(result.url).hostname, url: result.url }));

    const research: Research = { company, summary, sources, fetchedAt: Date.now() };
    await writeCache(research);
    return research;
  } catch {
    return cached;
  }
}
