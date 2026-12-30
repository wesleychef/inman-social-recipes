"use client";

import { usePathname } from "next/navigation";

import { SegmentedLinks } from "@/components/shared/segmented-links";
import { Badge } from "@/components/ui/badge";

const TABS = [
  { href: "/recipes", label: "Recipes" },
  { href: "/nutrition", label: "Nutrition" },
  { href: "/inventory", label: "Inventory" },
  { href: "/order", label: "Order" },
];

/** The main tabs. The Order tab shows how many price alerts are waiting. */
export function MainNavigation({ alertCount }: { alertCount: number }) {
  const pathname = usePathname();
  const links = TABS.map(({ href, label }) => ({
    href,
    isActive: pathname.startsWith(href),
    label:
      href === "/order" && alertCount > 0 ? (
        <>
          {label}
          <Badge className="bg-alert px-1.5 text-white" aria-label={`${alertCount} price alerts`}>
            {alertCount}
          </Badge>
        </>
      ) : (
        label
      ),
  }));
  return <SegmentedLinks label="Sections" links={links} className="sticky top-2 z-10" />;
}
