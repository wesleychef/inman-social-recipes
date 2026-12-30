import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface SegmentedLink {
  href: string;
  label: ReactNode;
  isActive: boolean;
}

interface SegmentedLinksProps {
  /** Describes the choice to screen readers. */
  label: string;
  links: SegmentedLink[];
  className?: string;
}

/** A row of links that looks like one control. Used for the main tabs and for switching views. */
export function SegmentedLinks({ label, links, className }: SegmentedLinksProps) {
  return (
    <nav
      aria-label={label}
      className={cn("flex gap-0.5 rounded-xl bg-track p-0.5 backdrop-blur-xl", className)}
    >
      {links.map(({ href, label: linkLabel, isActive }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive ? "page" : undefined}
          className={cn(
            "flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] px-2 text-center text-[13px] font-medium whitespace-nowrap",
            isActive && "bg-white font-semibold shadow-sm",
          )}
        >
          {linkLabel}
        </Link>
      ))}
    </nav>
  );
}
