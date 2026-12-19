"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Boxes, ChevronDown, ChevronRight } from "lucide-react";
import { NAVIGATION } from "@/config/navigation";
import {
  REPORTS_DASHBOARD_ITEM,
  getVisibleReportNav,
  isReportHrefActive,
} from "@/config/report-navigation";
import { SITE } from "@/config/site";
import { getClientServices } from "@/services";
import { useSession } from "@/components/providers/session-provider";
import { cn } from "@/lib/utils";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Boxes className="size-4.5" />
      </div>
      {!compact ? (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold text-foreground">{SITE.name}</p>
          <p className="truncate text-[11px] text-muted-foreground">{SITE.tagline}</p>
        </div>
      ) : null}
    </div>
  );
}

function ReportsNavTree({
  itemTitle,
  Icon,
}: {
  itemTitle: string;
  Icon: React.ComponentType<{ className?: string }>;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const { business, user } = useSession();

  const permsQuery = useQuery({
    queryKey: ["member-permissions", business?.id, user?.id],
    enabled: Boolean(business?.id && user?.id),
    queryFn: () => getClientServices().authorization.getPermissions(business!.id, user!.id),
    staleTime: 60_000,
  });

  const groups = React.useMemo(
    () =>
      getVisibleReportNav({
        businessType: business?.type,
        gstRegistrationType: business?.gstRegistrationType,
        permissions: permsQuery.data ?? (user?.isOwner ? ["*"] : undefined),
      }),
    [business?.type, business?.gstRegistrationType, permsQuery.data, user?.isOwner]
  );

  const isReportsRoute = pathname === "/reports" || pathname.startsWith("/reports/");
  const activeCategoryId = React.useMemo(() => {
    for (const group of groups) {
      if (group.items.some((rep) => isReportHrefActive(rep.href, pathname, tabParam))) {
        return group.category.id;
      }
    }
    return null;
  }, [groups, pathname, tabParam]);

  // Track user toggles; auto-expand parent/active category on direct URL load or refresh.
  const [reportsOverride, setReportsOverride] = React.useState<{
    path: string;
    open: boolean;
  } | null>(null);
  const [catOverrides, setCatOverrides] = React.useState<Record<string, boolean>>({});

  const reportsOpen =
    reportsOverride && reportsOverride.path === pathname
      ? reportsOverride.open
      : isReportsRoute;

  const isCategoryOpen = (catId: string) => {
    if (catId in catOverrides) return catOverrides[catId];
    return activeCategoryId === catId;
  };

  const toggleReports = () => {
    setReportsOverride({ path: pathname, open: !reportsOpen });
  };

  const toggleCategory = (catId: string) => {
    setCatOverrides((prev) => ({
      ...prev,
      [catId]: !isCategoryOpen(catId),
    }));
  };

  const dashboardActive = isReportHrefActive(REPORTS_DASHBOARD_ITEM.href, pathname, tabParam);
  const DashIcon = REPORTS_DASHBOARD_ITEM.icon;

  return (
    <li>
      {/* Level 1: Reports */}
      <button
        type="button"
        onClick={toggleReports}
        aria-expanded={reportsOpen}
        aria-controls="sidebar-reports-tree"
        className={cn(
          "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium transition-colors",
          isReportsRoute
            ? "bg-primary-muted text-primary"
            : "text-muted-foreground hover:bg-accent hover:text-foreground"
        )}
      >
        <Icon className="size-4 shrink-0" />
        <span className="flex-1 truncate">{itemTitle}</span>
        {reportsOpen ? (
          <ChevronDown className="size-3.5 shrink-0 opacity-70" />
        ) : (
          <ChevronRight className="size-3.5 shrink-0 opacity-70" />
        )}
      </button>

      {reportsOpen ? (
        <div id="sidebar-reports-tree" className="mt-1 space-y-1 pl-3">
          {/* Level 2: Reports Dashboard */}
          <Link
            href={REPORTS_DASHBOARD_ITEM.href}
            aria-current={dashboardActive ? "page" : undefined}
            title={REPORTS_DASHBOARD_ITEM.title}
            className={cn(
              "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
              dashboardActive
                ? "bg-primary-muted text-primary"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            <DashIcon className="size-3.5 shrink-0" />
            <span className="truncate">{REPORTS_DASHBOARD_ITEM.title}</span>
          </Link>

          {/* Level 2: Expandable Report Categories */}
          <ul className="space-y-0.5">
            {groups.map(({ category, items }) => {
              const CatIcon = category.icon;
              const catOpen = isCategoryOpen(category.id);
              const catHasActive = activeCategoryId === category.id;
              const panelId = `sidebar-report-cat-${category.id}`;

              return (
                <li key={category.id}>
                  <button
                    type="button"
                    onClick={() => toggleCategory(category.id)}
                    aria-expanded={catOpen}
                    aria-controls={panelId}
                    title={category.title}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors",
                      catHasActive
                        ? "text-foreground font-semibold bg-accent/60"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground"
                    )}
                  >
                    <CatIcon className="size-3.5 shrink-0" />
                    <span className="flex-1 truncate">{category.title}</span>
                    {catOpen ? (
                      <ChevronDown className="size-3 shrink-0 opacity-70" />
                    ) : (
                      <ChevronRight className="size-3 shrink-0 opacity-70" />
                    )}
                  </button>

                  {/* Level 3: Individual Reports */}
                  {catOpen ? (
                    <ul
                      id={panelId}
                      className="mt-0.5 ml-3 space-y-0.5 border-l border-border/70 pl-2.5"
                    >
                      {items.map((rep) => {
                        const RepIcon = rep.icon;
                        const active = isReportHrefActive(rep.href, pathname, tabParam);
                        return (
                          <li key={rep.id}>
                            <Link
                              href={rep.href}
                              aria-current={active ? "page" : undefined}
                              title={rep.title}
                              className={cn(
                                "flex items-center gap-2 rounded-md px-2 py-1 text-xs transition-colors",
                                active
                                  ? "bg-primary-muted font-medium text-primary"
                                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
                              )}
                            >
                              <RepIcon className="size-3 shrink-0" />
                              <span className="truncate">{rep.title}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </li>
  );
}

function CollapsibleNavItem({
  item,
  pathname,
}: {
  item: (typeof NAVIGATION)[number]["items"][number];
  pathname: string;
}) {
  const Icon = item.icon;
  const active =
    pathname === item.href ||
    (item.children ? item.children.some((c) => pathname === c.href) : false);
  const [override, setOverride] = React.useState<{ path: string; open: boolean } | null>(null);
  const open = override && override.path === pathname ? override.open : active;

  return (
    <li>
      <button
        type="button"
        onClick={() => setOverride({ path: pathname, open: !open })}
        aria-expanded={open}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium transition-colors",
          active
            ? "bg-primary-muted text-primary"
            : "text-muted-foreground hover:bg-accent hover:text-foreground"
        )}
      >
        <Icon className="size-4 shrink-0" />
        <span className="flex-1 truncate">{item.title}</span>
        {open ? (
          <ChevronDown className="size-3.5 shrink-0 opacity-70" />
        ) : (
          <ChevronRight className="size-3.5 shrink-0 opacity-70" />
        )}
      </button>
      {open && item.children ? (
        <ul className="mt-0.5 space-y-0.5 pl-6">
          {item.children.map((child) => {
            const ChildIcon = child.icon;
            const childActive = pathname === child.href;
            return (
              <li key={child.href}>
                <Link
                  href={child.href}
                  aria-current={childActive ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                    childActive
                      ? "bg-primary-muted text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                >
                  <ChildIcon className="size-3.5 shrink-0" />
                  <span className="truncate">{child.title}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </li>
  );
}

export function SidebarContent() {
  const pathname = usePathname();

  return (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Main navigation">
      {NAVIGATION.map((section) => (
        <div key={section.label}>
          <p className="mb-1.5 px-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {section.label}
          </p>
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const Icon = item.icon;
              if (item.href === "/reports") {
                return (
                  <React.Suspense
                    key={item.href}
                    fallback={
                      <li>
                        <Link
                          href="/reports"
                          className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground"
                        >
                          <Icon className="size-4 shrink-0" />
                          <span className="flex-1 truncate">{item.title}</span>
                        </Link>
                      </li>
                    }
                  >
                    <ReportsNavTree itemTitle={item.title} Icon={Icon} />
                  </React.Suspense>
                );
              }

              if (item.children && item.children.length > 0) {
                return <CollapsibleNavItem key={item.href} item={item} pathname={pathname} />;
              }

              const active = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={pathname === item.href ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-primary-muted text-primary"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground"
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="flex-1 truncate">{item.title}</span>
                    {item.badge === "coming-soon" ? (
                      <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        Soon
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
