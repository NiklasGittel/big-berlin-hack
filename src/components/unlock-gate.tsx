"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { ArrowUpRight, Check, Copy, Lock, Smartphone, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { revealCode, textCode, trackCopy } from "@/app/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const PRO_KEY = "shelf-pro";
const unlockKey = (id: string) => `shelf-unlocked:${id}`;

type Plan = { id: "single" | "pro"; price: string; per: string; title: string; blurb: string };

const PLANS: Plan[] = [
  {
    id: "single",
    price: "€1.49",
    per: "once",
    title: "This code",
    blurb: "Unlock this one deal and keep it.",
  },
  {
    id: "pro",
    price: "€4.99",
    per: "a month",
    title: "usemycode Pro",
    blurb: "Every code on the site, including the ones posted next week.",
  },
];

function read(id: string): "pro" | "unlocked" | "locked" {
  try {
    if (localStorage.getItem(PRO_KEY) === "1") return "pro";
    if (localStorage.getItem(unlockKey(id)) === "1") return "unlocked";
  } catch {
    // Blocked storage just means the viewer unlocks again next visit.
  }
  return "locked";
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/**
 * The demo paywall. The code is not in the page until this component asks the server for it,
 * so the gate is a real round trip rather than a blur you can remove in devtools — but the
 * payment is pretend: no details are collected and nothing is charged.
 */
export function UnlockGate({
  id,
  company,
  canText,
}: {
  id: string;
  company: string;
  /** False when the deployment has no Vonage credentials, so the button stays out. */
  canText: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [revealed, setRevealed] = useState<{ code: string; url: string | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [sending, setSending] = useState(false);
  const [pending, startTransition] = useTransition();

  // The server always renders the locked state; what this browser already bought arrives on
  // hydration, so the markup matches on both sides.
  const stored = useSyncExternalStore(
    subscribe,
    () => read(id),
    () => "locked" as const,
  );

  // A viewer who paid on an earlier visit still has to fetch the code: it is never in the HTML.
  const entitled = stored !== "locked";

  useEffect(() => {
    if (!entitled || revealed) return;

    let cancelled = false;
    revealCode(id).then((result) => {
      if (cancelled) return;
      if (result.ok) setRevealed({ code: result.code, url: result.url });
      else toast.error(result.error);
    });

    return () => {
      cancelled = true;
    };
  }, [entitled, revealed, id]);

  async function fetchCode() {
    const result = await revealCode(id);
    if (result.ok) setRevealed({ code: result.code, url: result.url });
    else toast.error(result.error);
  }

  function buy(plan: Plan) {
    try {
      localStorage.setItem(plan.id === "pro" ? PRO_KEY : unlockKey(id), "1");
    } catch {
      // Not remembering the purchase is survivable; the code still appears this visit.
    }
    setOpen(false);
    startTransition(async () => {
      await fetchCode();
      toast.success(plan.id === "pro" ? "usemycode Pro unlocked (demo)" : "Code unlocked (demo)");
    });
  }

  async function copy() {
    if (!revealed) return;
    try {
      await navigator.clipboard.writeText(revealed.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      void trackCopy(id);
      toast.success(`${company} code copied`);
    } catch {
      toast.error("Couldn't copy — select the code and copy it by hand.");
    }
  }

  async function sendToPhone() {
    setSending(true);
    const result = await textCode(id, phone);
    setSending(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setSmsOpen(false);
    toast.success("On its way — check your phone.");
  }

  if (revealed) {
    return (
      <>
        <div className="flex flex-col gap-3 rounded-2xl bg-[#efefef] p-4 sm:flex-row sm:items-center">
          <code className="min-w-0 flex-1 overflow-x-auto font-mono text-[17px] font-medium whitespace-nowrap">
            {revealed.code}
          </code>
          <Button className="h-11 flex-none rounded-full px-6 font-semibold" onClick={copy}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? "Copied" : "Copy code"}
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {revealed.url ? (
            <a
              href={revealed.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#efefef] px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-[#e2e2e2]"
            >
              Open {company}
              <ArrowUpRight className="size-4" />
            </a>
          ) : null}
          {canText ? (
            <button
              type="button"
              onClick={() => setSmsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#efefef] px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-[#e2e2e2]"
            >
              <Smartphone className="size-4" />
              Send to my phone
            </button>
          ) : null}
        </div>

        <Dialog open={smsOpen} onOpenChange={setSmsOpen}>
          <DialogContent className="rounded-3xl sm:max-w-sm">
            <DialogHeader>
              <DialogTitle className="text-xl font-semibold tracking-tight">
                Text me the {company} code
              </DialogTitle>
              <DialogDescription>
                The code arrives as one SMS, so you have it when you are standing in the app
                itself.
              </DialogDescription>
            </DialogHeader>

            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                void sendToPhone();
              }}
            >
              <div className="grid gap-1.5">
                <Label htmlFor="phone">Mobile number</Label>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+49 171 1234567"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  required
                />
                <p className="text-muted-foreground text-xs">
                  Include the country code. The number is used for this one text and nothing else.
                </p>
              </div>
              <Button
                type="submit"
                disabled={sending || phone.trim().length < 6}
                className="h-11 rounded-full font-semibold"
              >
                {sending ? "Sending…" : "Send the text"}
              </Button>
              <p className="text-muted-foreground text-center text-xs">
                Sent with the{" "}
                <a
                  href="https://developer.vonage.com/en/api/messages"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline underline-offset-2"
                >
                  Vonage Messages API
                </a>
                .
              </p>
            </form>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-3 rounded-2xl bg-[#efefef] p-4 sm:flex-row sm:items-center">
        <span
          aria-hidden
          className="min-w-0 flex-1 truncate font-mono text-[17px] font-medium opacity-35 select-none blur-[5px]"
        >
          XXXX-XXXX-XXXX
        </span>
        <Button
          className="h-11 flex-none rounded-full px-6 font-semibold"
          disabled={pending}
          onClick={() => setOpen(true)}
        >
          <Lock className="size-4" />
          {pending ? "Unlocking…" : "Unlock code"}
        </Button>
      </div>
      <p className="text-muted-foreground mt-2 text-xs">
        Posting a code is always free —{" "}
        <Link href="/" className="font-medium underline underline-offset-2">
          share one instead
        </Link>
        .
      </p>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-3xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold tracking-tight">
              Unlock the {company} code
            </DialogTitle>
            <DialogDescription>
              Everyone who posts keeps their code visible for free. Everyone who takes one chips
              in.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            {PLANS.map((plan) => (
              <button
                key={plan.id}
                type="button"
                onClick={() => buy(plan)}
                disabled={pending}
                className="flex items-center gap-3 rounded-2xl bg-[#f7f7f7] p-4 text-left transition-colors hover:bg-[#efefef] disabled:opacity-60"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-semibold">
                    {plan.id === "pro" ? <Sparkles className="size-4" /> : null}
                    {plan.title}
                  </p>
                  <p className="text-muted-foreground text-xs">{plan.blurb}</p>
                </div>
                <span className="flex-none text-right">
                  <span className="block font-semibold">{plan.price}</span>
                  <span className="text-muted-foreground text-xs">{plan.per}</span>
                </span>
              </button>
            ))}
          </div>

          <p className="rounded-2xl bg-[#fff3f5] px-4 py-3 text-xs leading-relaxed text-[#8a1130]">
            <strong className="font-semibold">Demo checkout.</strong> This is a hackathon
            prototype: no card details are asked for, nothing is charged, and picking a plan
            just reveals the code on this device.
          </p>

          <p className="text-muted-foreground text-center text-xs">
            Rather not pay?{" "}
            <Link href="/" className="font-medium underline underline-offset-2">
              Post a code of your own
            </Link>{" "}
            — that is free, and always will be.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
