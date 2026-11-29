"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";

import { CATEGORIES } from "@/lib/catalog";
import type { CodeListing } from "@/lib/codes";
import { CodeCard } from "@/components/code-card";
import { SubmitCodeDialog } from "@/components/submit-code-dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Sort = "new" | "popular" | "company";

export function Shelf({ codes }: { codes: CodeListing[] }) {
  const [query, setQuery] = useState("");
  const [company, setCompany] = useState<string | null>(null);
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<Sort>("new");

  const companies = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of codes) counts.set(item.company, (counts.get(item.company) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [codes]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = codes.filter((item) => {
      if (company && item.company !== company) return false;
      if (category !== "all" && item.category !== category) return false;
      if (q) {
        const haystack = `${item.company} ${item.perk} ${item.note ?? ""} ${item.category}`;
        if (!haystack.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sort === "popular") return b.copies - a.copies || b.createdAt - a.createdAt;
      if (sort === "company") return a.company.localeCompare(b.company) || b.createdAt - a.createdAt;
      return b.createdAt - a.createdAt;
    });
  }, [codes, query, company, category, sort]);

  const filtered = Boolean(company) || category !== "all" || query.trim().length > 0;
  const sortLabels: Record<Sort, string> = {
    new: "Newest",
    popular: "Most taken",
    company: "Company A–Z",
  };
  const companyNames = companies.map(([name]) => name);

  function clearFilters() {
    setQuery("");
    setCompany(null);
    setCategory("all");
  }

  return (
    <>
      <header className="sticky top-0 z-20 bg-white">
        <div className="flex w-full items-center gap-2 px-4 py-2.5 sm:gap-3">
          <span
            aria-hidden
            className="bg-primary text-primary-foreground grid size-10 flex-none place-items-center rounded-full text-lg font-semibold"
          >
            R
          </span>
          <span className="hidden text-base font-semibold tracking-tight sm:block">Referral Shelf</span>

          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-[#767676]" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search for a company or a perk"
              aria-label="Search codes"
              className="h-12 w-full rounded-full bg-[#efefef] pr-10 pl-11 text-sm font-medium outline-none placeholder:text-[#767676] focus:ring-4 focus:ring-[#111111]/10"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 grid size-7 -translate-y-1/2 place-items-center rounded-full text-[#767676] hover:bg-[#e2e2e2]"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </div>

          <SubmitCodeDialog companies={companyNames} />
        </div>

        <nav
          aria-label="Filter by company"
          className="mx-auto flex w-full max-w-3xl items-center gap-2 overflow-x-auto px-4 pb-3"
        >
          <FilterPill active={company === null} onClick={() => setCompany(null)}>
            All
          </FilterPill>
          {companies.map(([name, count]) => (
            <FilterPill
              key={name}
              active={company === name}
              onClick={() => setCompany(company === name ? null : name)}
            >
              {name}
              <span className="ml-1.5 opacity-55">{count}</span>
            </FilterPill>
          ))}
        </nav>
      </header>

      <main className="w-full flex-1 px-4">
        <div className="text-muted-foreground mx-auto flex w-full max-w-3xl flex-wrap items-center gap-2 pb-3 text-sm">
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger
              aria-label="Category"
              className="h-9 w-[150px] rounded-full border-0 bg-[#efefef] px-4 text-sm font-semibold text-[#111111] shadow-none"
            >
              <SelectValue>{category === "all" ? "All categories" : category}</SelectValue>
            </SelectTrigger>
            <SelectContent className="rounded-2xl">
              <SelectItem value="all">All categories</SelectItem>
              {CATEGORIES.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sort} onValueChange={(value) => setSort(value as Sort)}>
            <SelectTrigger
              aria-label="Sort"
              className="h-9 w-[150px] rounded-full border-0 bg-[#efefef] px-4 text-sm font-semibold text-[#111111] shadow-none"
            >
              <SelectValue>{sortLabels[sort]}</SelectValue>
            </SelectTrigger>
            <SelectContent className="rounded-2xl">
              <SelectItem value="new">Newest</SelectItem>
              <SelectItem value="popular">Most taken</SelectItem>
              <SelectItem value="company">Company A–Z</SelectItem>
            </SelectContent>
          </Select>

          {filtered ? (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-full px-3 py-1.5 text-sm font-semibold text-[#111111] hover:bg-[#efefef]"
            >
              Clear
            </button>
          ) : null}

          <span className="flex-1" />
          <span aria-live="polite" className="text-xs font-medium">
            {visible.length} {visible.length === 1 ? "code" : "codes"}
            {filtered && visible.length !== codes.length ? ` of ${codes.length}` : ""}
          </span>
        </div>

        {codes.length === 0 ? (
          <EmptyState
            title="Nothing on the shelf yet"
            body="Referral Shelf has two sides: people with a code to give away, and people who want one before they sign up. Post the first code and it shows up here for everyone."
            action={<SubmitCodeDialog companies={companyNames} />}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            title="No codes match that"
            body="Try another company, clear the category, or post the code you were looking for."
            action={
              <Button
                variant="secondary"
                className="rounded-full px-5 font-semibold"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <ul className="mx-auto w-full max-w-3xl divide-y divide-[#efefef] pb-14">
            {visible.map((item) => (
              <CodeCard key={item.id} item={item} />
            ))}
          </ul>
        )}
      </main>

      <footer className="px-4 py-8">
        <p className="text-muted-foreground mx-auto max-w-2xl text-center text-xs">
          Codes are posted by visitors. Check the terms on the company&apos;s own page before you sign up — a
          referral is a deal between you and them.
        </p>
      </footer>
    </>
  );
}

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`focus-visible:ring-ring h-9 flex-none rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:outline-none ${
        active
          ? "bg-[#111111] text-white"
          : "bg-[#efefef] text-[#111111] hover:bg-[#e2e2e2]"
      }`}
    >
      {children}
    </button>
  );
}

function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action: React.ReactNode;
}) {
  return (
    <div className="mx-auto mb-14 flex max-w-md flex-col items-center pt-12 text-center">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <p className="text-muted-foreground mt-2 mb-6 text-sm">{body}</p>
      {action}
    </div>
  );
}
