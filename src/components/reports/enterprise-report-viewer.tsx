"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Columns3,
  Download,
  FileSpreadsheet,
  Printer,
  RotateCcw,
  Save,
  Star,
  Trash2,
} from "lucide-react";
import { getClientServices } from "@/services";
import { useSession } from "@/components/providers/session-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/states/empty-state";
import { LoadingState } from "@/components/states/loading-state";
import { ErrorState } from "@/components/states/error-state";
import { useToast } from "@/components/ui/toast";
import { normalizeError } from "@/lib/errors";
import { formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { DEFAULT_PAGE_SIZE, defaultPeriod } from "@/reports/stock-math";
import { downloadCsv, downloadExcel, printReport, reportToCsv } from "@/reports/export";
import { getEnterpriseReportDefinition } from "@/reports/enterprise-registry";
import {
  deleteEnterpriseView,
  listEnterpriseViews,
  listFavoriteReports,
  saveEnterpriseView,
  toggleFavoriteReport,
} from "@/reports/enterprise-saved";
import type {
  EnterpriseFilterOptions,
  EnterpriseReportColumn,
  EnterpriseReportDefinition,
  EnterpriseReportQuery,
  EnterpriseReportRow,
} from "@/reports/enterprise-types";

function defaultQuery(def: EnterpriseReportDefinition): EnterpriseReportQuery {
  const period = defaultPeriod();
  return {
    reportKey: def.key,
    from: period.from,
    to: period.to,
    viewMode: def.viewModeOptions?.[0]?.value ?? null,
    sortBy: def.defaultSortBy,
    sortDir: def.defaultSortDir ?? "desc",
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
  };
}

function statusBadgeVariant(val: string): "success" | "warning" | "destructive" | "info" | "secondary" {
  const k = val.toLowerCase();
  if (k === "paid" || k === "completed" || k === "b2b" || k === "b2b_regular" || k === "fast" || k === "ok" || k === "eligible" || k === "verified") {
    return "success";
  }
  if (k === "partial" || k === "near-expiry" || k === "slow" || k === "b2b_composition" || k === "deal" || k === "free_qty" || k === "partial-cost") {
    return "warning";
  }
  if (k === "cancelled" || k === "expired" || k === "non-moving" || k === "ineligible" || k === "unavailable") {
    return "destructive";
  }
  if (k === "b2c" || k.startsWith("b2c_")) return "info";
  return "secondary";
}

function formatReportCell(
  col: EnterpriseReportColumn,
  row: EnterpriseReportRow,
  currency: string
): React.ReactNode {
  const val = row[col.key];
  if (val == null || val === "") return "—";
  let content: React.ReactNode = String(val);
  if (col.type === "currency") content = formatCurrency(Number(val), currency);
  else if (col.type === "qty" || col.type === "number") {
    content = typeof val === "number" ? formatNumber(val) : val;
  } else if (col.type === "date") {
    content = formatDate(String(val));
  } else if (col.type === "status") {
    content = <Badge variant={statusBadgeVariant(String(val))}>{String(val)}</Badge>;
  }

  if (col.drillDownHrefKey && row[col.drillDownHrefKey]) {
    return (
      <Link
        href={String(row[col.drillDownHrefKey])}
        className="font-medium text-primary underline-offset-2 hover:underline"
      >
        {content}
      </Link>
    );
  }
  return content;
}

export function EnterpriseReportViewer({ reportKey }: { reportKey: string }) {
  const { business } = useSession();
  const { success: toastSuccess, error: toastError } = useToast();
  const def = getEnterpriseReportDefinition(reportKey);

  if (!def || !business) {
    return (
      <ErrorState
        title="Report not found"
        error={`No report definition found for "${reportKey}".`}
      />
    );
  }

  return (
    <EnterpriseReportViewerInner
      key={`${business.id}:${def.key}`}
      businessId={business.id}
      businessName={business.name}
      currency={business.currency}
      def={def}
      toastSuccess={toastSuccess}
      toastError={toastError}
    />
  );
}

function EnterpriseReportViewerInner({
  businessId,
  businessName,
  currency,
  def,
  toastSuccess,
  toastError,
}: {
  businessId: string;
  businessName: string;
  currency: string;
  def: EnterpriseReportDefinition;
  toastSuccess: (msg: string) => void;
  toastError: (msg: string) => void;
}) {
  const [draft, setDraft] = React.useState<EnterpriseReportQuery>(() => defaultQuery(def));
  const [applied, setApplied] = React.useState<EnterpriseReportQuery>(() => defaultQuery(def));
  const [visibleKeys, setVisibleKeys] = React.useState<string[]>(() =>
    def.columns.filter((c) => !c.defaultHidden).map((c) => c.key)
  );
  const [showColumnMenu, setShowColumnMenu] = React.useState(false);
  const [viewName, setViewName] = React.useState("");
  const [viewsVersion, setViewsVersion] = React.useState(0);
  const [favVersion, setFavVersion] = React.useState(0);

  const isFavorite = React.useMemo(() => {
    void favVersion;
    return listFavoriteReports(businessId).includes(def.key);
  }, [businessId, def.key, favVersion]);

  const savedViews = React.useMemo(() => {
    void viewsVersion;
    return listEnterpriseViews(businessId, def.key);
  }, [businessId, def.key, viewsVersion]);

  const optionsQuery = useQuery({
    queryKey: ["enterprise-report-options", businessId],
    queryFn: () => getClientServices().reports.enterpriseFilterOptions(businessId),
  });

  const reportQuery = useQuery({
    queryKey: ["enterprise-report", businessId, applied],
    queryFn: () => getClientServices().reports.runEnterpriseReport(businessId, applied),
  });

  const activeColumns = React.useMemo(() => {
    const keySet = new Set(visibleKeys);
    const ordered = visibleKeys
      .map((k) => def.columns.find((c) => c.key === k))
      .filter((c): c is EnterpriseReportColumn => Boolean(c));
    return ordered.length > 0 ? ordered : def.columns.filter((c) => keySet.has(c.key));
  }, [def.columns, visibleKeys]);

  const hasFilter = (k: EnterpriseReportDefinition["filters"][number]) => def.filters.includes(k);
  const opts: EnterpriseFilterOptions | undefined = optionsQuery.data;

  const applyFilters = () => setApplied({ ...draft, page: 1 });
  const resetFilters = () => {
    const next = defaultQuery(def);
    setDraft(next);
    setApplied(next);
  };

  const toggleColumn = (key: string) => {
    setVisibleKeys((curr) =>
      curr.includes(key) ? curr.filter((k) => k !== key) : [...curr, key]
    );
  };

  const moveColumn = (key: string, dir: -1 | 1) => {
    setVisibleKeys((curr) => {
      const idx = curr.indexOf(key);
      if (idx < 0) return curr;
      const target = idx + dir;
      if (target < 0 || target >= curr.length) return curr;
      const next = [...curr];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleSort = (colKey: string) => {
    const nextDir: "asc" | "desc" =
      applied.sortBy === colKey && applied.sortDir === "desc" ? "asc" : "desc";
    const next = { ...applied, sortBy: colKey, sortDir: nextDir, page: 1 };
    setDraft(next);
    setApplied(next);
  };

  const handleExportCsv = () => {
    if (!reportQuery.data) return;
    downloadCsv(
      `${def.key}-${applied.from}-to-${applied.to}`,
      reportToCsv({ columns: activeColumns, rows: reportQuery.data.rows })
    );
    toastSuccess("CSV downloaded.");
  };

  const handleExportExcel = () => {
    if (!reportQuery.data) return;
    downloadExcel(
      `${def.key}-${applied.from}-to-${applied.to}`,
      def.title,
      activeColumns,
      reportQuery.data.rows,
      reportQuery.data.totals
    );
    toastSuccess("Excel spreadsheet downloaded.");
  };

  const handlePrint = () => {
    if (!reportQuery.data) return;
    printReport(def.title, activeColumns, reportQuery.data.rows, {
      businessName,
      subtitle: `Period: ${applied.from} to ${applied.to}`,
      summary: reportQuery.data.summary,
      totals: reportQuery.data.totals,
      currency,
    });
  };

  const handleSaveView = () => {
    if (!viewName.trim()) {
      toastError("Enter a name for the saved view.");
      return;
    }
    saveEnterpriseView(businessId, viewName.trim(), applied, visibleKeys);
    setViewName("");
    setViewsVersion((v) => v + 1);
    toastSuccess("Report view saved.");
  };

  const data = reportQuery.data;

  return (
    <div className="space-y-4">
      {/* Report Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              href="/reports"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              Reports Centre
            </Link>
            <Badge variant="secondary">{def.category}</Badge>
          </div>
          <h1 className="text-xl font-semibold text-foreground">{def.title}</h1>
          <p className="text-sm text-muted-foreground">{def.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              toggleFavoriteReport(businessId, def.key);
              setFavVersion((v) => v + 1);
            }}
          >
            <Star className={isFavorite ? "size-4 fill-amber-400 text-amber-500" : "size-4"} />
            {isFavorite ? "Favorited" : "Favorite"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowColumnMenu((s) => !s)}>
            <Columns3 className="size-4" />
            Columns
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={!data || data.rows.length === 0}>
            <Download className="size-4" />
            CSV
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={!data || data.rows.length === 0}>
            <FileSpreadsheet className="size-4" />
            Excel
          </Button>
          <Button variant="outline" size="sm" onClick={handlePrint} disabled={!data || data.rows.length === 0}>
            <Printer className="size-4" />
            Print / PDF
          </Button>
        </div>
      </div>

      {/* Column Selector */}
      {showColumnMenu ? (
        <div className="rounded-lg border border-border bg-surface p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Column Visibility & Order
          </p>
          <div className="flex flex-wrap gap-2">
            {def.columns.map((col) => {
              const checked = visibleKeys.includes(col.key);
              return (
                <div
                  key={col.key}
                  className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs"
                >
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleColumn(col.key)}
                    />
                    <span>{col.label}</span>
                  </label>
                  {checked ? (
                    <>
                      <button
                        type="button"
                        onClick={() => moveColumn(col.key, -1)}
                        className="text-muted-foreground hover:text-foreground"
                        title="Move left"
                      >
                        <ArrowUp className="size-3 -rotate-90" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveColumn(col.key, 1)}
                        className="text-muted-foreground hover:text-foreground"
                        title="Move right"
                      >
                        <ArrowDown className="size-3 -rotate-90" />
                      </button>
                    </>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Universal Report Filters */}
      <div className="space-y-3 rounded-lg border border-border bg-surface p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
          {hasFilter("dateRange") ? (
            <>
              <Field label="From Date" htmlFor="er-from">
                <Input
                  id="er-from"
                  type="date"
                  value={draft.from}
                  onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
                />
              </Field>
              <Field label="To Date" htmlFor="er-to">
                <Input
                  id="er-to"
                  type="date"
                  value={draft.to}
                  onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
                />
              </Field>
            </>
          ) : null}

          {def.viewModeOptions && def.viewModeOptions.length > 0 ? (
            <Field label="View Mode" htmlFor="er-view">
              <Select
                id="er-view"
                value={draft.viewMode ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, viewMode: e.target.value || null }))}
              >
                {def.viewModeOptions.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </Select>
            </Field>
          ) : null}

          {def.groupByOptions && def.groupByOptions.length > 0 ? (
            <Field label="Group By" htmlFor="er-group">
              <Select
                id="er-group"
                value={draft.groupBy ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, groupBy: e.target.value || null }))}
              >
                {def.groupByOptions.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </Select>
            </Field>
          ) : null}

          {hasFilter("b2bB2c") ? (
            <Field label="B2B / B2C / Walk-in" htmlFor="er-b2b">
              <Select
                id="er-b2b"
                value={draft.b2bB2c ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, b2bB2c: e.target.value || null }))}
              >
                <option value="">All Parties</option>
                <option value="b2b">B2B Only</option>
                <option value="b2c">B2C Only</option>
                <option value="walkin_named">Named Walk-in</option>
                <option value="walkin_anon">Anonymous Walk-in</option>
              </Select>
            </Field>
          ) : null}

          {hasFilter("registrationType") ? (
            <Field label="GST Registration" htmlFor="er-reg">
              <Select
                id="er-reg"
                value={draft.registrationType ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, registrationType: e.target.value || null }))}
              >
                <option value="">All Types</option>
                <option value="regular">Regular</option>
                <option value="composition">Composition</option>
                <option value="unregistered">Unregistered</option>
              </Select>
            </Field>
          ) : null}

          {hasFilter("cashCredit") ? (
            <Field label="Cash / Credit" htmlFor="er-cc">
              <Select
                id="er-cc"
                value={draft.cashCredit ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, cashCredit: e.target.value || null }))}
              >
                <option value="">Cash & Credit</option>
                <option value="cash">Fully Paid / Cash</option>
                <option value="credit">Credit / Balance Due</option>
              </Select>
            </Field>
          ) : null}

          {hasFilter("paymentMode") ? (
            <Field label="Payment Mode" htmlFor="er-pm">
              <Select
                id="er-pm"
                value={draft.paymentMode ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, paymentMode: e.target.value || null }))}
              >
                <option value="">All Modes</option>
                {(opts?.paymentModes ?? []).map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </Select>
            </Field>
          ) : null}

          {hasFilter("customerId") ? (
            <Field label="Customer" htmlFor="er-cust">
              <Select
                id="er-cust"
                value={draft.customerId ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, customerId: e.target.value || null }))}
              >
                <option value="">All Customers</option>
                {(opts?.customers ?? []).map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </Select>
            </Field>
          ) : null}

          {hasFilter("supplierId") ? (
            <Field label="Supplier" htmlFor="er-sup">
              <Select
                id="er-sup"
                value={draft.supplierId ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, supplierId: e.target.value || null }))}
              >
                <option value="">All Suppliers</option>
                {(opts?.suppliers ?? []).map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </Select>
            </Field>
          ) : null}

          {hasFilter("partySearch") ? (
            <Field label="Party Name / Mobile / GSTIN" htmlFor="er-party">
              <Input
                id="er-party"
                value={draft.partySearch ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, partySearch: e.target.value || null }))}
                placeholder="Type party or walk-in name…"
              />
            </Field>
          ) : null}

          {hasFilter("productId") ? (
            <Field label="Product" htmlFor="er-prod">
              <Select
                id="er-prod"
                value={draft.productId ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, productId: e.target.value || null }))}
              >
                <option value="">All Products</option>
                {(opts?.products ?? []).map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </Select>
            </Field>
          ) : null}

          {hasFilter("categoryId") ? (
            <Field label="Category" htmlFor="er-cat">
              <Select
                id="er-cat"
                value={draft.categoryId ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, categoryId: e.target.value || null }))}
              >
                <option value="">All Categories</option>
                {(opts?.categories ?? []).map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </Select>
            </Field>
          ) : null}

          {hasFilter("brandId") ? (
            <Field label="Company / Brand" htmlFor="er-brand">
              <Select
                id="er-brand"
                value={draft.brandId ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, brandId: e.target.value || null }))}
              >
                <option value="">All Brands</option>
                {(opts?.brands ?? []).map((b) => (
                  <option key={b.value} value={b.value}>{b.label}</option>
                ))}
              </Select>
            </Field>
          ) : null}

          {hasFilter("warehouseId") ? (
            <Field label="Warehouse" htmlFor="er-wh">
              <Select
                id="er-wh"
                value={draft.warehouseId ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, warehouseId: e.target.value || null }))}
              >
                <option value="">All Warehouses</option>
                {(opts?.warehouses ?? []).map((w) => (
                  <option key={w.value} value={w.value}>{w.label}</option>
                ))}
              </Select>
            </Field>
          ) : null}

          {hasFilter("dealMode") ? (
            <Field label="Purchase Scheme" htmlFor="er-deal">
              <Select
                id="er-deal"
                value={draft.dealMode ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, dealMode: e.target.value || null }))}
              >
                <option value="">All Schemes</option>
                <option value="normal">Normal</option>
                <option value="deal">MARG Deal (10+2)</option>
                <option value="free_qty">Manual Free Qty</option>
              </Select>
            </Field>
          ) : null}

          {hasFilter("doctorName") ? (
            <Field label="Doctor" htmlFor="er-doc">
              <Input
                id="er-doc"
                value={draft.doctorName ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, doctorName: e.target.value || null }))}
                placeholder="Doctor name…"
              />
            </Field>
          ) : null}

          {hasFilter("cashierId") && (opts?.cashiers?.length ?? 0) > 0 ? (
            <Field label="Operator / Cashier" htmlFor="er-cashier">
              <Select
                id="er-cashier"
                value={draft.cashierId ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, cashierId: e.target.value || null }))}
              >
                <option value="">All Operators</option>
                {(opts?.cashiers ?? []).map((u) => (
                  <option key={u.value} value={u.value}>{u.label}</option>
                ))}
              </Select>
            </Field>
          ) : null}

          {hasFilter("search") ? (
            <Field label="Quick Search" htmlFor="er-search">
              <Input
                id="er-search"
                value={draft.search ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, search: e.target.value || null }))}
                placeholder="Filter rows…"
              />
            </Field>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div className="flex flex-wrap items-center gap-3">
            {hasFilter("includeCancelled") ? (
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={Boolean(draft.includeCancelled)}
                  onChange={(e) => setDraft((d) => ({ ...d, includeCancelled: e.target.checked }))}
                />
                Include cancelled
              </label>
            ) : null}
            {hasFilter("includeDrafts") ? (
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={Boolean(draft.includeDrafts)}
                  onChange={(e) => setDraft((d) => ({ ...d, includeDrafts: e.target.checked }))}
                />
                Include drafts
              </label>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={viewName}
              onChange={(e) => setViewName(e.target.value)}
              placeholder="Save view name…"
              className="h-8 w-44 text-xs"
            />
            <Button variant="outline" size="sm" onClick={handleSaveView}>
              <Save className="size-3.5" />
              Save View
            </Button>
            <Button variant="outline" size="sm" onClick={resetFilters}>
              <RotateCcw className="size-3.5" />
              Reset
            </Button>
            <Button size="sm" onClick={applyFilters}>
              Apply Filters
            </Button>
          </div>
        </div>

        {savedViews.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2">
            <span className="text-xs font-medium text-muted-foreground">Saved Views:</span>
            {savedViews.map((v) => (
              <div
                key={v.id}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...defaultQuery(def), ...v.query, reportKey: def.key, page: 1 };
                    setDraft(next);
                    setApplied(next);
                    if (v.visibleColumns && v.visibleColumns.length > 0) {
                      setVisibleKeys(v.visibleColumns);
                    }
                  }}
                  className="font-medium text-foreground hover:text-primary"
                >
                  {v.name}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteEnterpriseView(businessId, v.id);
                    setViewsVersion((x) => x + 1);
                  }}
                  className="text-muted-foreground hover:text-destructive"
                  title="Delete view"
                >
                  <Trash2 className="size-3" />
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* Summary KPI Cards */}
      {data && data.summary.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {data.summary.map((item) => (
            <div key={item.key} className="rounded-lg border border-border bg-surface p-3">
              <div className="text-xs font-medium text-muted-foreground">{item.label}</div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-foreground">
                {item.format === "currency"
                  ? formatCurrency(item.value, currency)
                  : formatNumber(item.value)}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Report Table */}
      {reportQuery.isLoading ? (
        <LoadingState label={`Generating ${def.title}…`} />
      ) : reportQuery.isError ? (
        <ErrorState
          title="Could not generate report"
          error={normalizeError(reportQuery.error).userMessage}
          onRetry={() => reportQuery.refetch()}
        />
      ) : !data || data.rows.length === 0 ? (
        <EmptyState
          title="No matching records"
          description="Try widening the date range or clearing filters."
        />
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <Table>
              <TableHeader>
                <TableRow>
                  {activeColumns.map((col) => (
                    <TableHead
                      key={col.key}
                      className={col.align === "right" ? "text-right" : "text-left"}
                    >
                      {col.sortable ? (
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          className="inline-flex items-center gap-1 font-semibold hover:text-primary"
                        >
                          {col.label}
                          {applied.sortBy === col.key ? (
                            applied.sortDir === "asc" ? (
                              <ArrowUp className="size-3" />
                            ) : (
                              <ArrowDown className="size-3" />
                            )
                          ) : null}
                        </button>
                      ) : (
                        col.label
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((row, idx) => {
                  const prevGroup = idx > 0 ? data.rows[idx - 1]._groupKey : null;
                  const showGroupHeader = Boolean(applied.groupBy && row._groupKey && row._groupKey !== prevGroup);
                  return (
                    <React.Fragment key={idx}>
                      {showGroupHeader ? (
                        <TableRow className="bg-muted/50">
                          <TableCell
                            colSpan={activeColumns.length}
                            className="py-1.5 text-xs font-semibold uppercase tracking-wide text-foreground"
                          >
                            {row._groupKey}
                          </TableCell>
                        </TableRow>
                      ) : null}
                      <TableRow>
                        {activeColumns.map((col) => (
                          <TableCell
                            key={col.key}
                            className={col.align === "right" ? "text-right tabular-nums" : "text-left"}
                          >
                            {formatReportCell(col, row, currency)}
                          </TableCell>
                        ))}
                      </TableRow>
                    </React.Fragment>
                  );
                })}
              </TableBody>
              {Object.keys(data.totals).length > 0 ? (
                <tfoot>
                  <TableRow className="border-t-2 border-border bg-muted/40 font-semibold">
                    {activeColumns.map((col, idx) => {
                      const total = data.totals[col.key];
                      return (
                        <TableCell
                          key={col.key}
                          className={col.align === "right" ? "text-right tabular-nums" : "text-left"}
                        >
                          {typeof total === "number"
                            ? col.type === "currency"
                              ? formatCurrency(total, currency)
                              : formatNumber(total)
                            : idx === 0
                              ? `Totals (${data.totalCount} rows)`
                              : ""}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                </tfoot>
              ) : null}
            </Table>
          </div>

          <Pagination
            page={data.page}
            pageSize={data.pageSize}
            totalItems={data.totalCount}
            onPageChange={(nextPage) => setApplied((curr) => ({ ...curr, page: nextPage }))}
          />
        </div>
      )}
    </div>
  );
}
