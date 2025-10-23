"use client";

import { Info } from "lucide-react";
import clsx from "clsx";

type TopBannerProps = { className?: string };

/**
 * Small sticky top disclaimer banner.
 * Text (as requested):
 * “Educational demo — not investment advice. Returns are estimates and not guaranteed.”
 */
export default function TopBanner({ className }: TopBannerProps) {
  return (
    <div
      role="note"
      aria-label="disclaimer"
      className={clsx(
        "sticky top-0 z-50 w-full border-b",
        "bg-white/85 dark:bg-neutral-950/80 backdrop-blur",
        "border-slate-200 dark:border-neutral-800",
        "shadow-[inset_0_-1px_0_0_rgba(0,0,0,0.02)]",
        className
      )}
    >
      <div className="mx-auto max-w-screen-xl px-3 sm:px-4">
        <div className="flex items-center gap-2 py-2 text-xs sm:text-sm text-slate-600 dark:text-neutral-300">
          <Info className="h-4 w-4 shrink-0" aria-hidden />
          <span>
            <span className="font-medium">Educational demo</span> — not investment advice. Returns are estimates and not guaranteed.
          </span>
        </div>
      </div>
    </div>
  );
}
