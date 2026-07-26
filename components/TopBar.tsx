"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export default function TopBar({
  title,
  backHref,
  right,
}: {
  title: string;
  backHref?: string;
  right?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur">
      {backHref ? (
        <Link
          href={backHref}
          className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-surface-soft"
        >
          <ChevronLeft size={16} />
        </Link>
      ) : (
        <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-accent font-display text-[13px] text-white">
          B
        </div>
      )}
      <h1 className="text-[14px] font-extrabold">{title}</h1>
      {right ? <div className="ml-auto">{right}</div> : null}
    </header>
  );
}
