"use client";

import { Button } from "@/components/ui/button";

/** Last line of defence: a styled page instead of the host's blank server error. */
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center px-4 pt-20 text-center">
      <h1 className="text-xl font-semibold">Something broke on our side</h1>
      <p className="text-muted-foreground mt-2 text-sm">
        The shelf failed to render. Trying again often fixes it.
      </p>
      <Button className="mt-5 rounded-full px-6 font-semibold" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
