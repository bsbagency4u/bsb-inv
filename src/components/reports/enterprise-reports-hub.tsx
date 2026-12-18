"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Plus, Search, Star, Wrench } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ENTERPRISE_REPORT_CATEGORIES,
  ENTERPRISE_REPORT_DEFINITIONS,
  PRESERVED_STANDALONE_REPORTS,
  searchEnterpriseReports,
} from "@/reports/enterprise-registry";
import { listCustomReports, listFavoriteReports, toggleFavoriteReport } from "@/reports/enterprise-saved";
import type { EnterpriseReportCategory } from "@/reports/enterprise-types";

export function EnterpriseReportsHub() {
  const { business } = useSession();
  const [search, setSearch] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState<EnterpriseReportCategory | "all">("all");
  const [favVersion, setFavVersion] = React.useState(0);

  const businessId = business?.id ?? "default";

  const favorites = React.useMemo(() => {
    void favVersion;
    return listFavoriteReports(businessId);
  }, [businessId, favVersion]);

  const customReports = React.useMemo(() => listCustomReports(businessId), [businessId]);

  const filtered = React.useMemo(() => {
    const bySearch = searchEnterpriseReports(search);
    if (selectedCategory === "all") return bySearch;
    return bySearch.filter((r) => r.category === selectedCategory);
  }, [search, selectedCategory]);

  const favoriteDefs = ENTERPRISE_REPORT_DEFINITIONS.filter((d) => favorites.includes(d.key));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search all 40+ ERP, GST, Marg-style Pharmacy, Sales, Purchase & Ledger reports…"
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

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategory("all")}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
            selectedCategory === "all"
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-surface text-muted-foreground hover:text-foreground"
          }`}
        >
          All Categories ({ENTERPRISE_REPORT_DEFINITIONS.length})
        </button>
        {ENTERPRISE_REPORT_CATEGORIES.map((cat) => {
          const count = ENTERPRISE_REPORT_DEFINITIONS.filter((r) => r.category === cat.key).length;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => setSelectedCategory(cat.key)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                selectedCategory === cat.key
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-surface text-muted-foreground hover:text-foreground"
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Favorites Section */}
      {favoriteDefs.length > 0 && !search ? (
        <div className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Star className="size-4 fill-amber-400 text-amber-500" />
            Favorite Reports
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {favoriteDefs.map((rep) => (
              <Link
                key={rep.key}
                href={rep.route}
                className="group flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/40 p-3 transition hover:border-amber-400 dark:border-amber-900/50 dark:bg-amber-950/20"
              >
                <div>
                  <div className="font-medium text-foreground group-hover:text-primary">{rep.title}</div>
                  <div className="text-xs text-muted-foreground">{rep.category}</div>
                </div>
                <ArrowRight className="size-4 text-muted-foreground group-hover:text-primary" />
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {/* Preserved Pharmacy & Collection Standalone Reports */}
      {!search && selectedCategory === "all" ? (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">Pharmacy & Daily Collection Shortcuts</h2>
          <div className="flex flex-wrap gap-2">
            {PRESERVED_STANDALONE_REPORTS.map((item) => (
              <Link
                key={item.key}
                href={item.route}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary hover:text-primary"
              >
                {item.title}
                <ArrowRight className="size-3" />
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {/* Custom Saved Reports */}
      {customReports.length > 0 && !search && selectedCategory === "all" ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">My Custom Reports</h2>
            <Link href="/reports/custom" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              <Plus className="size-3.5" /> New Custom Report
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {customReports.map((cr) => (
              <Link
                key={cr.id}
                href={`/reports/custom?id=${encodeURIComponent(cr.id)}`}
                className="flex items-center justify-between rounded-lg border border-border bg-surface p-3 hover:border-primary"
              >
                <div>
                  <div className="font-medium text-foreground">{cr.name}</div>
                  <div className="text-xs text-muted-foreground">Source: {cr.source}</div>
                </div>
                <Badge variant="info">Custom</Badge>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {/* Main Enterprise Reports Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((rep) => {
          const isFav = favorites.includes(rep.key);
          return (
            <div
              key={rep.key}
              className="flex flex-col justify-between rounded-lg border border-border bg-surface p-4 transition hover:border-primary/60"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <Badge variant="secondary">{rep.category}</Badge>
                  <button
                    type="button"
                    onClick={() => {
                      toggleFavoriteReport(businessId, rep.key);
                      setFavVersion((v) => v + 1);
                    }}
                    title="Toggle favorite"
                    className="text-muted-foreground hover:text-amber-500"
                  >
                    <Star className={isFav ? "size-4 fill-amber-400 text-amber-500" : "size-4"} />
                  </button>
                </div>
                <Link href={rep.route} className="block font-semibold text-foreground hover:text-primary">
                  {rep.title}
                </Link>
                <p className="text-xs text-muted-foreground">{rep.description}</p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-xs">
                <span className="text-muted-foreground">{rep.columns.length} cols</span>
                <Link
                  href={rep.route}
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  Open Report
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
