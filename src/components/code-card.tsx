import Image from "next/image";
import Link from "next/link";
import { ChevronRight, CircleCheck } from "lucide-react";

import type { CodeListing } from "@/lib/codes";
import { logoFor } from "@/lib/logos";

export function hue(name: string) {
  let value = 0;
  for (let i = 0; i < name.length; i += 1) value = (value * 31 + name.charCodeAt(i)) % 360;
  return value;
}

export function monogram(name: string) {
  const parts = name.split(/[\s.\-]+/).filter(Boolean);
  return `${parts[0]?.[0] ?? "?"}${parts[1]?.[0] ?? ""}`.toUpperCase();
}

export function ago(timestamp: number) {
  const days = Math.floor((Date.now() - timestamp) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export function CompanyIcon({ company, size = 56 }: { company: string; size?: number }) {
  const logo = logoFor(company);
  const dimension = { width: size, height: size };

  if (logo) {
    return (
      <Image
        src={logo}
        alt=""
        width={size}
        height={size}
        style={dimension}
        className="flex-none rounded-[22%] ring-1 ring-black/5"
      />
    );
  }

  return (
    <span
      aria-hidden
      style={{
        ...dimension,
        backgroundImage: `linear-gradient(150deg, hsl(${hue(company)} 70% 54%), hsl(${
          (hue(company) + 42) % 360
        } 72% 42%))`,
        fontSize: size * 0.32,
      }}
      className="grid flex-none place-items-center rounded-[22%] font-semibold text-white ring-1 ring-black/5"
    >
      {monogram(company)}
    </span>
  );
}

/** A row on the shelf. The code itself lives on the deal page, not here. */
export function CodeCard({ item }: { item: CodeListing }) {
  return (
    <li>
      <Link
        href={`/c/${item.id}`}
        className="group flex items-center gap-3 rounded-2xl px-3 py-3.5 transition-colors hover:bg-[#f7f7f7] sm:gap-4 sm:px-4"
      >
        <CompanyIcon company={item.company} size={56} />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15px] font-semibold">{item.company}</h3>
            <span className="text-muted-foreground flex-none rounded-full bg-[#efefef] px-2 py-0.5 text-[11px] font-medium">
              {item.category}
            </span>
          </div>
          <p className="mt-0.5 text-[15px] leading-snug wrap-anywhere">{item.perk}</p>
          <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-1.5 text-xs">
            <span>{ago(item.createdAt)}</span>
            {item.copies > 0 ? <span>· {item.copies} taken</span> : null}
            {item.worked > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-[#0a7c3f]">
                <CircleCheck className="size-3.5" />
                {item.worked} confirmed
              </span>
            ) : null}
            {item.failed > 0 && item.failed >= item.worked ? (
              <span className="font-medium text-[#b23a2e]">· {item.failed} said it failed</span>
            ) : null}
          </p>
        </div>

        <span className="flex flex-none items-center gap-1 rounded-full bg-[#efefef] py-1.5 pr-2 pl-3.5 text-xs font-semibold transition-colors group-hover:bg-[#e2e2e2]">
          <span className="hidden sm:inline">View deal</span>
          <ChevronRight className="size-4" />
        </span>
      </Link>
    </li>
  );
}
