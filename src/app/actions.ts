"use server";

import { revalidatePath } from "next/cache";
import { createCode, getCode, recordEvent, type NewCode, type ValidationError } from "@/lib/codes";
import { allowSend, isVonageConfigured, normalisePhone, sendSms } from "@/lib/vonage";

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

export type RevealResult =
  | { ok: true; code: string; url: string | null }
  | { ok: false; error: string };

/**
 * Hands over a code once the viewer has passed the (demo) paywall. The code never ships with
 * the page, so unlocking is a round trip rather than a CSS class — and it leaves an `unlock`
 * event between `view` and `copy` in the funnel.
 */
export async function revealCode(id: string): Promise<RevealResult> {
  const item = await getCode(id);
  if (!item) return { ok: false, error: "That code is no longer on the shelf." };

  await recordEvent(id, "unlock");
  revalidatePath(`/c/${id}`);
  return { ok: true, code: item.code, url: item.url };
}

export type TextResult = { ok: true } | { ok: false; error: string };

/**
 * Texts a code to the phone in the viewer's hand, through the Vonage Messages API.
 *
 * The client sends only an id and a number: the code itself is read back out of ClickHouse
 * here, so the POST this action exposes cannot be used to put arbitrary text into an SMS.
 * Each send is capped per number and per instance, because an uncapped action that spends
 * money on a supplied phone number is an SMS pump.
 */
export async function textCode(id: string, phone: string): Promise<TextResult> {
  if (!isVonageConfigured()) return { ok: false, error: "Texting isn't configured on this deployment." };

  const to = normalisePhone(phone);
  if (!to) return { ok: false, error: "Add your number with its country code, like +49 171 1234567." };

  const item = await getCode(id);
  if (!item) return { ok: false, error: "That code is no longer on the shelf." };

  const allowed = allowSend(to);
  if (!allowed.ok) return allowed;

  // Kept short on purpose: one 160-character SMS segment, code first so it is readable in the
  // notification without opening the message.
  const text = [`${item.company} code: ${item.code}`, item.url, "— Referral Shelf"]
    .filter(Boolean)
    .join("\n");

  const sent = await sendSms(to, text);
  if (!sent.ok) return { ok: false, error: sent.error };

  await recordEvent(id, "sms");
  return { ok: true };
}
