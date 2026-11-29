"use server";

import { revalidatePath } from "next/cache";
import { createCode, recordEvent, type NewCode, type ValidationError } from "@/lib/codes";

export type SubmitResult = { ok: true } | { ok: false; error: ValidationError };

export async function submitCode(input: NewCode): Promise<SubmitResult> {
  const result = await createCode(input);
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath("/");
  return { ok: true };
}

/** Someone took the code. Worth refreshing the shelf for: it feeds the "taken" counts. */
export async function trackCopy(id: string): Promise<void> {
  await recordEvent(id, "copy");
  revalidatePath("/");
  revalidatePath(`/c/${id}`);
}

/** Someone opened a deal page. Recorded for the funnel, without revalidating anything. */
export async function trackView(id: string): Promise<void> {
  await recordEvent(id, "view");
}

/** Someone came back to say whether the code actually paid out. */
export async function confirmOutcome(id: string, worked: boolean): Promise<void> {
  await recordEvent(id, worked ? "worked" : "failed");
  revalidatePath("/");
  revalidatePath(`/c/${id}`);
}
