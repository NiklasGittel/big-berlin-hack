"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

import { trackCopy } from "@/app/actions";
import { Button } from "@/components/ui/button";

export function CopyCode({ id, code, company }: { id: string; code: string; company: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      void trackCopy(id);
      toast.success(`${company} code copied`);
    } catch {
      toast.error("Couldn't copy — select the code and copy it by hand.");
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-[#efefef] p-4 sm:flex-row sm:items-center">
      <code className="min-w-0 flex-1 overflow-x-auto font-mono text-[17px] font-medium whitespace-nowrap">
        {code}
      </code>
      <Button className="h-11 flex-none rounded-full px-6 font-semibold" onClick={copy}>
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        {copied ? "Copied" : "Copy code"}
      </Button>
    </div>
  );
}
