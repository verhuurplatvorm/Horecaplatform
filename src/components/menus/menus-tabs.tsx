"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Tabbladen bovenaan Menu's & buffetten. */
export function MenusTabs() {
  const pathname = usePathname() ?? "";
  const onParties = pathname.startsWith("/menus/partijen");
  const tab = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      className={cn(
        "whitespace-nowrap border-b-2 px-3 py-2 text-sm",
        active ? "border-teal font-medium text-teal" : "border-transparent text-muted hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-border">
      {tab("/menus", "Menu's & buffetten", !onParties)}
      {tab("/menus/partijen", "Samengestelde partijen", onParties)}
    </nav>
  );
}
