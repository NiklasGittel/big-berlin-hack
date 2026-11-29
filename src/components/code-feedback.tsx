"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";

import { confirmOutcome } from "@/app/actions";
import { Button } from "@/components/ui/button";

type Answer = "worked" | "failed";

const key = (id: string) => `shelf-outcome:${id}`;

function readAnswer(id: string): Answer | null {
  try {
    const saved = localStorage.getItem(key(id));
    return saved === "worked" || saved === "failed" ? saved : null;
  } catch {
    // Private windows and blocked storage just mean we ask again next visit.
    return null;
  }
}

/** Another tab answering the same deal should settle this one too. */
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/**
 * Asks whether the code actually paid out. The answer is a row in ClickHouse; the browser
 * only remembers that this visitor already answered, so the page stops asking.
 */
export function CodeFeedback({
  id,
  company,
  worked,
  failed,
}: {
  id: string;
  company: string;
  worked: number;
  failed: number;
}) {
  const [justAnswered, setJustAnswered] = useState<Answer | null>(null);
  const [pending, startTransition] = useTransition();

  // The server renders the question; what this browser already answered arrives on hydration.
  const stored = useSyncExternalStore(
    subscribe,
    () => readAnswer(id),
    () => null,
  );
  const answer = justAnswered ?? stored;

  function send(next: Answer) {
    setJustAnswered(next);
    try {
      localStorage.setItem(key(id), next);
    } catch {
      // Not being able to remember is not a reason to drop the answer.
    }
    startTransition(async () => {
      await confirmOutcome(id, next === "worked");
      toast.success(
        next === "worked" ? "Thanks — marked as working" : "Thanks — flagged as not working",
      );
    });
  }

  const total = worked + failed;

  return (
    <section className="mt-6 rounded-2xl bg-[#f7f7f7] p-4">
      {answer ? (
        <p className="text-[15px] font-medium">
          {answer === "worked"
            ? `Thanks — you confirmed this ${company} code worked.`
            : `Thanks — you flagged this ${company} code as not working.`}
        </p>
      ) : (
        <>
          <p className="text-[15px] font-medium">Did this code work for you?</p>
          <p className="text-muted-foreground mt-0.5 text-xs">
            Come back and tell us once you have signed up. It is the only thing that tells the
            next person whether this deal is still live.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              className="rounded-full bg-white font-semibold shadow-none hover:bg-[#e9e9e9]"
              disabled={pending}
              onClick={() => send("worked")}
            >
              <ThumbsUp className="size-4" />
              It worked
            </Button>
            <Button
              variant="secondary"
              className="rounded-full bg-white font-semibold shadow-none hover:bg-[#e9e9e9]"
              disabled={pending}
              onClick={() => send("failed")}
            >
              <ThumbsDown className="size-4" />
              Didn&apos;t work
            </Button>
          </div>
        </>
      )}

      {total > 0 ? (
        <p className="text-muted-foreground mt-3 text-xs">
          {worked} of {total} {total === 1 ? "person" : "people"} said it worked.
        </p>
      ) : null}
    </section>
  );
}
