"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { submitCode } from "@/app/actions";
import { CATALOG, CATEGORIES } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const EMPTY = { company: "", category: "Other", perk: "", code: "", url: "", note: "" };

export function SubmitCodeDialog({
  companies,
  trigger,
}: {
  companies: string[];
  trigger?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<{ field: string; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const suggestions = Array.from(new Set([...companies, ...CATALOG.map((c) => c.name)])).sort((a, b) =>
    a.localeCompare(b),
  );

  function set<K extends keyof typeof EMPTY>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error?.field === key) setError(null);
  }

  function onCompanyBlur() {
    const hit = CATALOG.find((entry) => entry.name.toLowerCase() === form.company.trim().toLowerCase());
    if (hit) setForm((prev) => ({ ...prev, company: hit.name, category: hit.category }));
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await submitCode(form);
      if (result.ok) {
        setForm(EMPTY);
        setError(null);
        setOpen(false);
        toast.success("Posted to the shelf");
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="h-12 flex-none rounded-full px-5 font-semibold">
            <Plus className="size-4" />
            <span className="hidden sm:inline">Share a code</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="rounded-3xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold tracking-tight">Share a referral code</DialogTitle>
          <DialogDescription>
            One code per post. Say what the other person gets — that is what makes someone use it.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="company">Company</Label>
              <Input
                className="h-11 rounded-2xl border-0 bg-[#efefef] shadow-none"
                id="company"
                list="company-suggestions"
                autoComplete="off"
                placeholder="Revolut"
                value={form.company}
                onChange={(e) => set("company", e.target.value)}
                onBlur={onCompanyBlur}
                aria-invalid={error?.field === "company"}
              />
              <datalist id="company-suggestions">
                {suggestions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="category">Category</Label>
              <Select value={form.category} onValueChange={(value) => set("category", value)}>
                <SelectTrigger id="category" className="h-11 w-full rounded-2xl border-0 bg-[#efefef] font-semibold shadow-none">
                  <SelectValue>{form.category}</SelectValue>
                </SelectTrigger>
                <SelectContent className="rounded-2xl">
                  {CATEGORIES.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="perk">What both sides get</Label>
            <Input
              className="h-11 rounded-2xl border-0 bg-[#efefef] shadow-none"
              id="perk"
              placeholder="You get €10, I get €10 after your first card payment"
              value={form.perk}
              onChange={(e) => set("perk", e.target.value)}
              aria-invalid={error?.field === "perk"}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="code">Code or referral link</Label>
            <Input
              id="code"
              placeholder="NIKLASR2026"
              className="h-11 rounded-2xl border-0 bg-[#efefef] font-mono shadow-none"
              value={form.code}
              onChange={(e) => set("code", e.target.value)}
              aria-invalid={error?.field === "code"}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="url">
              Landing page <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>
            <Input
              className="h-11 rounded-2xl border-0 bg-[#efefef] shadow-none"
              id="url"
              inputMode="url"
              placeholder="https://revolut.com/referral/..."
              value={form.url}
              onChange={(e) => set("url", e.target.value)}
              aria-invalid={error?.field === "url"}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="note">
              Conditions <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>
            <Textarea
              className="rounded-2xl border-0 bg-[#efefef] shadow-none"
              id="note"
              placeholder="New customers in the EU only. Expires end of January."
              value={form.note}
              onChange={(e) => set("note", e.target.value)}
              aria-invalid={error?.field === "note"}
            />
          </div>

          <p
            role="alert"
            className="text-destructive min-h-5 text-sm"
          >
            {error?.message ?? ""}
          </p>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              className="rounded-full px-5 font-semibold"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" className="rounded-full px-5 font-semibold" disabled={pending}>
              {pending ? "Posting…" : "Post to the shelf"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
