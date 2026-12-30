"use client";

import { ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/** Looks like `BackLink`, but returns to the page exactly as it was left. */
export function PreviousPageButton({ children }: { children: ReactNode }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.back()}
      className="inline-flex w-fit items-center gap-1 rounded-lg bg-card py-1.5 pr-3 pl-1.5 text-sm font-semibold text-link"
    >
      <ChevronLeft className="size-4" aria-hidden />
      {children}
    </button>
  );
}
