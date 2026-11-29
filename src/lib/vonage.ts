/**
 * "Send the code to my phone" over the Vonage Messages API.
 *
 * Plain HTTPS against `POST /v1/messages` with Basic auth, which the Messages API accepts for
 * the SMS channel — no SDK and no application private key to carry into Secret Manager. The
 * EU host is the default because the service and its audience are European.
 *
 * Reference: https://developer.vonage.com/en/api/messages
 */

const HOST = process.env.VONAGE_API_HOST ?? "api-eu.nexmo.com";
const KEY = process.env.VONAGE_API_KEY ?? "";
const SECRET = process.env.VONAGE_API_SECRET ?? "";
/** The sender shown on the handset: E.164 digits, or an alphanumeric id where allowed. */
const FROM = process.env.VONAGE_FROM ?? "";

/** Sending is optional: without credentials the detail page leaves the button out. */
export function isVonageConfigured(): boolean {
  return KEY.length > 0 && SECRET.length > 0 && FROM.length > 0;
}

/**
 * Vonage wants E.164 *digits only* — "Don't use a leading + or 00 ... start with the country
 * code". So `+49 171 1234567` and `0049…` both have to become `491711234567`.
 */
export function normalisePhone(input: string): string | null {
  let digits = input.replace(/[^\d]/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length < 8 || digits.length > 15) return null;
  return digits;
}

export type SendResult = { ok: true; messageUuid: string } | { ok: false; error: string };

type Accepted = { message_uuid?: string };
type Rejected = { title?: string; detail?: string; type?: string };

/** What a Vonage error code means for the person waiting for a text. */
function explain(status: number, body: Rejected): string {
  const detail = `${body.title ?? ""} ${body.detail ?? ""}`.toLowerCase();

  if (status === 401 || status === 403) return "The SMS sender isn't set up correctly. Copy the code instead.";
  if (status === 429) return "Too many texts right now — try again in a minute.";
  if (detail.includes("white-listed") || detail.includes("whitelist"))
    return "This number isn't on the Vonage test account's approved list yet.";
  if (detail.includes("recipient") || detail.includes("number"))
    return "That number didn't look right to Vonage. Check the country code.";

  return body.title ? `Vonage refused the text: ${body.title}` : "The text couldn't be sent.";
}

/** Sends one SMS. Never throws: the caller turns the result straight into a toast. */
export async function sendSms(to: string, text: string): Promise<SendResult> {
  if (!isVonageConfigured()) return { ok: false, error: "Texting isn't configured on this deployment." };

  const auth = Buffer.from(`${KEY}:${SECRET}`).toString("base64");

  let response: Response;
  try {
    response = await fetch(`https://${HOST}/v1/messages`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        message_type: "text",
        channel: "sms",
        to,
        from: FROM,
        // 160 GSM characters is one segment; the message below is built to stay inside it.
        text,
      }),
      // A hanging sponsor API must not hold a server action open.
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error("[vonage] request failed:", error instanceof Error ? error.message : error);
    return { ok: false, error: "Couldn't reach the SMS service. Copy the code instead." };
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as Rejected;
    console.error("[vonage] rejected:", response.status, JSON.stringify(body));
    return { ok: false, error: explain(response.status, body) };
  }

  const body = (await response.json().catch(() => ({}))) as Accepted;
  return { ok: true, messageUuid: body.message_uuid ?? "" };
}

/**
 * Every text costs money and the number comes from whoever is holding the page, so the action
 * is a spam pump unless it is capped. In-memory and therefore per instance, which is the point:
 * it is a brake for a hackathon demo, not an accounting system.
 */
const SENT: number[] = [];
const PER_NUMBER = new Map<string, number[]>();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_NUMBER = 3;
const MAX_TOTAL = 30;

export function allowSend(phone: string): { ok: true } | { ok: false; error: string } {
  const now = Date.now();
  const fresh = (times: number[]) => times.filter((at) => now - at < WINDOW_MS);

  const total = fresh(SENT);
  SENT.length = 0;
  SENT.push(...total);
  if (total.length >= MAX_TOTAL)
    return { ok: false, error: "The demo's texting budget for this hour is used up. Copy the code instead." };

  const mine = fresh(PER_NUMBER.get(phone) ?? []);
  if (mine.length >= MAX_PER_NUMBER)
    return { ok: false, error: "That number has had three texts this hour. Copy the code instead." };

  SENT.push(now);
  PER_NUMBER.set(phone, [...mine, now]);
  return { ok: true };
}
