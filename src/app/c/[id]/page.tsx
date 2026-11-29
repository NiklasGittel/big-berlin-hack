import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, ArrowUpRight, ChevronRight, Sparkles } from "lucide-react";

import { ago, CompanyIcon } from "@/components/code-card";
import { CodeFeedback } from "@/components/code-feedback";
import { DatabaseDown } from "@/components/database-down";
import { CopyCode } from "@/components/copy-code";
import { ViewTracker } from "@/components/view-tracker";
import { Skeleton } from "@/components/ui/skeleton";
import { tryGetDeal, type ReferralCode } from "@/lib/codes";
import { researchCompany } from "@/lib/tavily";

export default function DealPage({ params }: PageProps<"/c/[id]">) {
  // Awaiting params is itself dynamic, so it happens inside the boundary, not above it.
  return (
    <Suspense fallback={<DealSkeleton />}>
      <Deal params={params} />
    </Suspense>
  );
}

async function Deal({ params }: { params: PageProps<"/c/[id]">["params"] }) {
  await connection();
  const { id } = await params;

  const result = await tryGetDeal(id);
  if (!result.ok) return <DatabaseDown detail={result.error} />;

  const { item, others } = result.data;
  if (!item) notFound();

  return (
    <>
      <ViewTracker id={item.id} />

      <header className="sticky top-0 z-20 bg-white/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-2 px-4 py-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#efefef] py-2 pr-4 pl-3 text-sm font-semibold transition-colors hover:bg-[#e2e2e2]"
          >
            <ArrowLeft className="size-4" />
            Shelf
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-16">
        <div className="flex items-start gap-4 pt-2">
          <CompanyIcon company={item.company} size={72} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-xl font-semibold">{item.company}</h1>
              <span className="text-muted-foreground flex-none rounded-full bg-[#efefef] px-2 py-0.5 text-[11px] font-medium">
                {item.category}
              </span>
            </div>
            <p className="mt-1 text-[17px] leading-snug wrap-anywhere">{item.perk}</p>
          </div>
        </div>

        <div className="mt-6">
          <h2 className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
            The code
          </h2>
          <CopyCode id={item.id} code={item.code} company={item.company} />
          {item.url ? (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#efefef] px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-[#e2e2e2]"
            >
              Open {item.company}
              <ArrowUpRight className="size-4" />
            </a>
          ) : null}
        </div>

        <CodeFeedback
          id={item.id}
          company={item.company}
          worked={item.worked}
          failed={item.failed}
        />

        {item.note ? (
          <section className="mt-8">
            <h2 className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
              Conditions from the poster
            </h2>
            <p className="text-[15px] leading-relaxed wrap-anywhere">{item.note}</p>
          </section>
        ) : null}

        <Suspense fallback={<ResearchSkeleton />}>
          <Research company={item.company} />
        </Suspense>

        <section className="mt-8">
          <h2 className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
            This deal
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            <Stat label="Opened" value={item.views} />
            <Stat label="Taken" value={item.copies} />
            <Stat
              label={item.failed > 0 ? `Worked (${item.failed} said no)` : "Said it worked"}
              value={item.worked}
            />
            <Stat label="Posted" value={ago(item.createdAt)} />
          </dl>
        </section>

        {others.length ? (
          <section className="mt-8">
            <h2 className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
              More from {item.company}
            </h2>
            <ul className="divide-y divide-[#efefef]">
              {others.map((other) => (
                <OtherRow key={other.id} item={other} />
              ))}
            </ul>
          </section>
        ) : null}

        <p className="text-muted-foreground mt-10 text-xs leading-relaxed">
          Posted by a visitor, not by {item.company}. Referral terms change often — check them on
          the company&apos;s own page before you sign up.
        </p>
      </main>
    </>
  );
}

async function Research({ company }: { company: string }) {
  const research = await researchCompany(company);
  if (!research) return null;

  return (
    <section className="mt-8">
      <h2 className="text-muted-foreground mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase">
        <Sparkles className="size-3.5" />
        How the {company} programme works
      </h2>
      <p className="text-[15px] leading-relaxed whitespace-pre-line">{research.summary}</p>

      {research.sources.length ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {research.sources.map((source) => (
            <li key={source.url}>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted-foreground inline-flex max-w-[22rem] items-center gap-1 truncate rounded-full bg-[#efefef] px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[#e2e2e2]"
              >
                <span className="truncate">{source.title}</span>
                <ArrowUpRight className="size-3 flex-none" />
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      <p className="text-muted-foreground mt-2 text-xs">
        Researched with Tavily, {ago(research.fetchedAt)}. Treat it as a summary of public pages,
        not as {company}&apos;s own terms.
      </p>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-2xl bg-[#f7f7f7] px-3 py-4">
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
      <dt className="text-muted-foreground mt-0.5 text-xs font-medium">{label}</dt>
    </div>
  );
}

function OtherRow({ item }: { item: ReferralCode }) {
  return (
    <li>
      <Link
        href={`/c/${item.id}`}
        className="flex items-center gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-[#f7f7f7]"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px]">{item.perk}</p>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {ago(item.createdAt)}
            {item.copies > 0 ? ` · ${item.copies} taken` : ""}
          </p>
        </div>
        <ChevronRight className="text-muted-foreground size-4 flex-none" />
      </Link>
    </li>
  );
}

function ResearchSkeleton() {
  return (
    <section className="mt-8">
      <Skeleton className="mb-3 h-3 w-48 rounded-full" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full rounded-full" />
        <Skeleton className="h-4 w-11/12 rounded-full" />
        <Skeleton className="h-4 w-8/12 rounded-full" />
      </div>
    </section>
  );
}

function DealSkeleton() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6">
      <Skeleton className="h-9 w-24 rounded-full" />
      <div className="mt-6 flex gap-4">
        <Skeleton className="size-18 rounded-[22%]" />
        <div className="flex-1">
          <Skeleton className="h-5 w-40 rounded-full" />
          <Skeleton className="mt-3 h-4 w-full rounded-full" />
          <Skeleton className="mt-2 h-4 w-2/3 rounded-full" />
        </div>
      </div>
      <Skeleton className="mt-8 h-20 w-full rounded-2xl" />
    </div>
  );
}
