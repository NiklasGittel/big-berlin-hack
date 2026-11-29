"use client";

import { useEffect, useState, useTransition } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";

import { confirmOutcome } from "@/app/actions";
import { Button } from "@/components/ui/button";

type Answer = "worked" | "failed";

const key = (id: string) => `shelf-outcome:${id}`;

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
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    try {
      const saved = localStorage.getItem(key(id));
      if (saved === "worked" || saved === "failed") setAnswer(saved);
    } catch {
      // Private windows and blocked storage just mean we ask again next visit.
    }
  }, [id]);

  function send(next: Answer) {
    setAnswer(next);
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
