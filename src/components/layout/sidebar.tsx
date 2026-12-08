"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, ChevronsRight, LayoutDashboard, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_TABS, OPERATOR_TABS, findTabForPath } from "@/lib/nav-structure";
import { usePermissions } from "@/components/permissions/permissions-context";
import { useMobileNav } from "@/components/layout/mobile-nav-context";

export function Sidebar() {
  const pathname = usePathname() ?? "";
  const { can, loading, isOperator } = usePermissions();
  // Operator: vereenvoudigd menu.
  const tabsSource = isOperator ? OPERATOR_TABS : NAV_TABS;
  const { open, close, collapsed, toggleCollapsed } = useMobileNav();
  // Ingeklapt geldt alleen op desktop; het mobiele menu blijft volledig.
  const hideLabel = collapsed ? "md:hidden" : "";

  const activeTab = findTabForPath(pathname, tabsSource);
  const visibleTabs = tabsSource.filter((tab) =>
    tab.items.some((item) => can(item.moduleKey).canView)
  );
  const currentTab = activeTab ?? visibleTabs[0];

  return (
    <>
      {/* Achtergrond achter het uitklapbare menu — alleen zichtbaar op
          mobiel/tablet wanneer het menu open staat; tikken erop sluit
          het menu. Op desktop (md+) blijft de zijbalk gewoon altijd
          zichtbaar en bestaat deze laag niet. */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
          onClick={close}
          aria-hidden="true"
        />
      )}
      <aside
        className={cn(
          "flex h-[calc(100vh-2.5rem)] w-64 shrink-0 flex-col bg-navy text-white/90",
          "fixed inset-y-0 left-0 z-50 mt-10 transition-transform duration-200 md:sticky md:top-[var(--app-header-h,0px)] md:z-auto md:mt-0 md:h-[calc(100vh-var(--app-header-h,0px))] md:self-start print:hidden md:translate-x-0",
          collapsed ? "md:w-14" : "md:w-56",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex items-center justify-between px-3 pt-3 md:hidden">
          <span className="px-3 text-xs font-medium uppercase tracking-wide text-white/40">
            Menu
          </span>
          <button
            onClick={close}
            className="rounded-md p-1.5 text-white/70 hover:bg-navy-light hover:text-white"
            aria-label="Menu sluiten"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {!isOperator && (
        <Link
          href="/dashboard"
          title={collapsed ? "Dashboard" : undefined}
          className={cn(
            "mx-3 mt-3 flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
            collapsed && "md:mx-2 md:justify-center md:px-0",
            pathname.startsWith("/dashboard")
              ? "bg-navy-light text-white border-l-2 border-copper"
              : "text-white/70 hover:bg-navy-light hover:text-white border-l-2 border-transparent"
          )}
        >
          <LayoutDashboard className="h-4 w-4 shrink-0" />
          <span className={hideLabel}>Dashboard</span>
        </Link>
        )}

        {!loading && currentTab && (
          <>
            <p className={cn("mt-4 px-6 text-xs font-medium uppercase tracking-wide text-white/40", hideLabel)}>
              {currentTab.label}
            </p>
            <nav className={cn("mt-1 flex-1 space-y-0.5 overflow-y-auto px-3", collapsed && "md:mt-3 md:px-2")}>
              {currentTab.items.map((item) => {
                if (!can(item.moduleKey).canView) return null;
                // Langste passende link wint: /operator/menus maakt
                // /operator ("Zoeken & bekijken") niet ook actief.
                const active =
                  pathname.startsWith(item.href) &&
                  !currentTab.items.some(
                    (o) =>
                      o.href.length > item.href.length &&
                      o.href.startsWith(item.href) &&
                      pathname.startsWith(o.href),
                  );
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                      collapsed && "md:justify-center md:px-0",
                      active
                        ? "bg-navy-light text-white border-l-2 border-copper"
                        : "text-white/70 hover:bg-navy-light hover:text-white border-l-2 border-transparent"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className={hideLabel}>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </>
        )}

        {/* Inklappen/uitklappen — alleen op desktop. */}
        <button
          type="button"
          onClick={toggleCollapsed}
          title={collapsed ? "Menu uitklappen" : "Menu inklappen"}
          className={cn(
            "mx-3 mb-3 mt-2 hidden items-center gap-2 rounded-md px-3 py-2 text-xs text-white/50 hover:bg-navy-light hover:text-white md:flex",
            collapsed && "md:mx-2 md:justify-center md:px-0",
          )}
        >
          {collapsed ? (
            <ChevronsRight className="h-4 w-4" />
          ) : (
            <>
              <ChevronsLeft className="h-4 w-4" />
              Inklappen
            </>
          )}
        </button>
      </aside>
    </>
  );
}
