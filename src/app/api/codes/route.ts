import { NextResponse } from "next/server";
import { createCode, listCodes, toListing } from "@/lib/codes";

/**
 * GET /api/codes?company=Revolut&category=Banking&q=cashback
 *
 * Returns listings without the code or the referral link — fetch one deal at
 * /api/codes/<id> to get those, the same gate the UI uses.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const company = params.get("company")?.toLowerCase();
  const category = params.get("category")?.toLowerCase();
  const q = params.get("q")?.toLowerCase();

  const codes = (await listCodes()).filter((item) => {
    if (company && item.company.toLowerCase() !== company) return false;
    if (category && item.category.toLowerCase() !== category) return false;
    if (q) {
      const haystack = `${item.company} ${item.perk} ${item.note ?? ""}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return NextResponse.json({ codes: codes.map(toListing) });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const result = await createCode({
    company: String(input.company ?? ""),
    category: String(input.category ?? ""),
    perk: String(input.perk ?? ""),
    code: String(input.code ?? ""),
    url: input.url == null ? "" : String(input.url),
    note: input.note == null ? "" : String(input.note),
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error.message, field: result.error.field }, { status: 422 });
  }
  return NextResponse.json({ code: result.code }, { status: 201 });
}
