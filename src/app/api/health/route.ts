import { NextResponse } from "next/server";
import { ch, DATABASE } from "@/lib/clickhouse";
import { isTavilyConfigured } from "@/lib/tavily";
import { isVonageConfigured } from "@/lib/vonage";

/** GET /api/health — is ClickHouse reachable from wherever this is running? */
export async function GET() {
  const url = process.env.CLICKHOUSE_URL ?? "http://localhost:8123 (default)";

  try {
    const client = await ch();
    const result = await client.query({ query: "SELECT 1 AS ok", format: "JSONEachRow" });
    await result.json();
    return NextResponse.json({
      ok: true,
      clickhouse: { url, database: DATABASE, reachable: true },
      tavily: { configured: isTavilyConfigured() },
      vonage: { configured: isVonageConfigured() },
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        clickhouse: {
          url,
          database: DATABASE,
          reachable: false,
          error: error instanceof Error ? error.message : String(error),
        },
        tavily: { configured: isTavilyConfigured() },
        vonage: { configured: isVonageConfigured() },
      },
      { status: 503 },
    );
  }
}
