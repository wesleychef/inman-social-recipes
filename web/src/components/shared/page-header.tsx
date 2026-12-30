import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  /** Buttons shown on the right. */
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({ title, subtitle, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-card px-3.5 py-2.5",
        className,
      )}
    >
      <div className="min-w-0 flex-1 basis-56">
        <h1 className="text-lg font-semibold">{title}</h1>
        {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex w-fit items-center gap-1 rounded-lg bg-card py-1.5 pr-3 pl-1.5 text-sm font-semibold text-link"
    >
      <ChevronLeft className="size-4" aria-hidden />
      {children}
    </Link>
  );
}

export function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="w-fit rounded-lg bg-card px-2.5 py-1 text-base font-semibold">{children}</h2>
  );
}
