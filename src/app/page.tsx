import { Suspense } from "react";
import { connection } from "next/server";

import { DatabaseDown } from "@/components/database-down";
import { Shelf } from "@/components/shelf";
import { Skeleton } from "@/components/ui/skeleton";
import { toListing, tryListCodes } from "@/lib/codes";

export default function Home() {
  return (
    <Suspense fallback={<ShelfSkeleton />}>
      <ShelfData />
    </Suspense>
  );
}

async function ShelfData() {
  // The shelf changes whenever someone posts, so read it per request rather than at build time.
  await connection();

  const result = await tryListCodes();
  if (!result.ok) return <DatabaseDown detail={result.error} />;

  return <Shelf codes={result.data.map(toListing)} />;
}

function ShelfSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5">
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <Skeleton className="h-12 flex-1 rounded-full" />
        <Skeleton className="h-12 w-32 rounded-full" />
      </div>
      <div className="mt-6 flex gap-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-9 w-24 rounded-full" />
        ))}
      </div>
      <div className="mx-auto mt-6 flex w-full max-w-3xl flex-col gap-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-20 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
