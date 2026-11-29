import { DatabaseZap } from "lucide-react";

/**
 * Shown when ClickHouse cannot be reached. Without this the whole render throws and the host
 * serves its own blank "a server error occurred" page, which says nothing useful.
 */
export function DatabaseDown({ detail }: { detail?: string }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center px-4 pt-20 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-[#efefef]">
        <DatabaseZap className="size-5" />
      </span>
      <h1 className="mt-4 text-xl font-semibold">The shelf can&apos;t reach its database</h1>
      <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
        Referral Shelf stores every code in ClickHouse. Nothing is lost — the app just
        can&apos;t read it right now.
      </p>
      <p className="text-muted-foreground mt-4 rounded-2xl bg-[#f7f7f7] px-4 py-3 text-left text-xs leading-relaxed">
        Running it yourself? Start ClickHouse with <code className="font-mono">docker compose up -d</code>,
        or set <code className="font-mono">CLICKHOUSE_URL</code>, <code className="font-mono">CLICKHOUSE_USER</code>{" "}
        and <code className="font-mono">CLICKHOUSE_PASSWORD</code> for a hosted service.
        {detail ? <span className="mt-2 block font-mono break-all opacity-70">{detail}</span> : null}
      </p>
    </main>
  );
}
