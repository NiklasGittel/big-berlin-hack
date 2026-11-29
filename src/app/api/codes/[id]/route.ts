import { NextResponse } from "next/server";
import { getCode } from "@/lib/codes";

/** GET /api/codes/<id> — the full deal, code and referral link included. */
export async function GET(_request: Request, { params }: RouteContext<"/api/codes/[id]">) {
  const { id } = await params;
  const code = await getCode(id);
  if (!code) return NextResponse.json({ error: "No such code." }, { status: 404 });
  return NextResponse.json({ code });
}
