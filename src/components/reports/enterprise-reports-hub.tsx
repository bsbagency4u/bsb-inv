"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronDown, ChevronRight, Plus, Search, Star, Wrench } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getVisibleReportNav, REPORT_NAV_ITEMS } from "@/config/report-navigation";
import { listCustomReports, listFavoriteReports, toggleFavoriteReport } from "@/reports/enterprise-saved";

export function EnterpriseReportsHub() {
  const { business, user } = useSession();
  const [search, setSearch] = React.useState("");
  const [expandedCards, setExpandedCards] = React.useState<Record<string, boolean>>({});
  const [favVersion, setFavVersion] = React.useState(0);

  const businessId = business?.id ?? "default";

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

  const favorites = React.useMemo(() => {
    void favVersion;
    return listFavoriteReports(businessId);
  }, [businessId, favVersion]);

  const customReports = React.useMemo(() => listCustomReports(businessId), [businessId]);

  const visibleItems = React.useMemo(() => groups.flatMap((g) => g.items), [groups]);

  const searchResults = React.useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return [];
    return visibleItems.filter(
      (item) =>
        item.title.toLowerCase().includes(needle) ||
        item.id.toLowerCase().includes(needle) ||
        item.keywords.some((k) => k.toLowerCase().includes(needle))
    );
  }, [search, visibleItems]);

  const favoriteItems = REPORT_NAV_ITEMS.filter(
    (item) => favorites.includes(item.id) && visibleItems.some((v) => v.id === item.id)
  );

  return (
    <div className="space-y-6">
      {/* Search + Custom Builder Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reports across Sales, Purchase, Stock, Pharmacy, GST, Finance & MIS…"
            aria-label="Search reports"
            className="pl-9"
          />
        </div>
        <Link href="/reports/custom">
          <Button>
            <Wrench className="size-4" />
            My Reports (Custom Builder)
          </Button>
        </Link>
      </div>

      {/* Live Search Results */}
      {search.trim() ? (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            {searchResults.length} matching {searchResults.length === 1 ? "report" : "reports"}
          </p>
          {searchResults.length === 0 ? (
            <div className="rounded-lg border border-border bg-surface p-6 text-center text-sm text-muted-foreground">
              No reports matched &ldquo;{search.trim()}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {searchResults.map((rep) => {
                const RepIcon = rep.icon;
                return (
                  <Link
                    key={rep.id}
                    href={rep.href}
                    className="flex items-center justify-between rounded-lg border border-border bg-surface p-3 transition hover:border-primary"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <RepIcon className="size-4 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-foreground">{rep.title}</div>
                        <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{rep.category}</div>
                      </div>
                    </div>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Favorites */}
          {favoriteItems.length > 0 ? (
            <div className="space-y-2">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Star className="size-4 fill-amber-400 text-amber-500" />
                Favorite Reports
              </h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {favoriteItems.map((rep) => (
                  <Link
                    key={rep.id}
                    href={rep.href}
                    className="group flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/40 p-3 transition hover:border-amber-400 dark:border-amber-900/50 dark:bg-amber-950/20"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-foreground group-hover:text-primary">
                        {rep.title}
                      </div>
                      <div className="text-[11px] uppercase text-muted-foreground">{rep.category}</div>
                    </div>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          {/* Custom Saved Reports */}
          {customReports.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">My Custom Reports</h2>
                <Link
                  href="/reports/custom"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  <Plus className="size-3.5" /> New Custom Report
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {customReports.map((cr) => (
                  <Link
                    key={cr.id}
                    href={`/reports/custom?id=${encodeURIComponent(cr.id)}`}
                    className="flex items-center justify-between rounded-lg border border-border bg-surface p-3 hover:border-primary"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-foreground">{cr.name}</div>
                      <div className="text-xs text-muted-foreground">Source: {cr.source}</div>
                    </div>
                    <Badge variant="info">Custom</Badge>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          {/* Clean Category Summary Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {groups.map(({ category, items }) => {
              const CatIcon = category.icon;
              const isExpanded = Boolean(expandedCards[category.id]);
              const shown = isExpanded ? items : items.slice(0, 4);
              const remaining = items.length - shown.length;

              return (
                <div
                  key={category.id}
                  className="flex flex-col justify-between rounded-lg border border-border bg-surface p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex size-8 items-center justify-center rounded-md bg-primary-muted text-primary">
                          <CatIcon className="size-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-foreground">{category.title}</h3>
                          <p className="text-xs text-muted-foreground">{category.description}</p>
                        </div>
                      </div>
                      <Badge variant="secondary">{items.length}</Badge>
                    </div>

                    <ul className="mt-3 space-y-1 border-t border-border pt-3">
                      {shown.map((rep) => {
                        const RepIcon = rep.icon;
                        const isFav = favorites.includes(rep.id);
                        return (
                          <li key={rep.id} className="flex items-center justify-between gap-1">
                            <Link
                              href={rep.href}
                              className="flex min-w-0 flex-1 items-center gap-2 rounded px-2 py-1 text-xs font-medium text-foreground hover:bg-accent hover:text-primary"
                            >
                              <RepIcon className="size-3.5 shrink-0 text-muted-foreground" />
                              <span className="truncate">{rep.title}</span>
                            </Link>
                            <button
                              type="button"
                              onClick={() => {
                                toggleFavoriteReport(businessId, rep.id);
                                setFavVersion((v) => v + 1);
                              }}
                              title={isFav ? "Remove favorite" : "Add favorite"}
                              className="p-1 text-muted-foreground hover:text-amber-500"
                            >
                              <Star className={isFav ? "size-3.5 fill-amber-400 text-amber-500" : "size-3.5"} />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {items.length > 4 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCards((prev) => ({ ...prev, [category.id]: !isExpanded }))
                      }
                      className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      {isExpanded ? (
                        <>
                          <ChevronDown className="size-3.5" />
                          Show less
                        </>
                      ) : (
                        <>
                          <ChevronRight className="size-3.5" />
                          View {remaining} more in {category.title}
                        </>
                      )}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
