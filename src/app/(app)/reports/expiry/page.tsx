"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ClockAlert, Download } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SearchInput } from "@/components/ui/search-input";
import { Badge } from "@/components/ui/badge";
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
import { normalizeError } from "@/lib/errors";
import { formatCurrency, formatDate } from "@/lib/utils";
import { buildExpiryReport, type ExpiryBucket } from "@/reports/pharmacy-reports";

const BUCKET_META: Record<
  ExpiryBucket,
  { label: string; variant: "destructive" | "warning" | "info" | "success" }
> = {
  expired: { label: "Expired", variant: "destructive" },
  critical_30: { label: "Expiring <= 30d", variant: "warning" },
  warning_90: { label: "Expiring <= 90d", variant: "info" },
  safe: { label: "Safe (> 90d)", variant: "success" },
};

export default function ExpiryReportPage() {
  const { business } = useSession();
  const [horizon, setHorizon] = React.useState<string>("all");
  const [search, setSearch] = React.useState("");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["report-expiry", business?.id],
    queryFn: async () => {
      if (!business) throw new Error("No active business.");
      const services = getClientServices();
      const [lots, products] = await Promise.all([
        services.inventory.listSellableLots(business.id),
        services.products.listProducts(business.id),
      ]);
      return { lots, products };
    },
    enabled: Boolean(business),
  });

  const currency = business?.currency ?? "INR";
  const allRows = React.useMemo(() => {
    if (!data) return [];
    return buildExpiryReport(data.lots, data.products);
  }, [data]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((row) => {
      if (horizon === "expired" && row.bucket !== "expired") return false;
      if (horizon === "30" && row.daysLeft > 30) return false;
      if (horizon === "90" && row.daysLeft > 90) return false;
      if (!q) return true;
      return (
        row.productName.toLowerCase().includes(q) ||
        row.batchNo.toLowerCase().includes(q) ||
        (row.sku ?? "").toLowerCase().includes(q)
      );
    });
  }, [allRows, horizon, search]);

  const summary = React.useMemo(() => {
    let expiredValue = 0;
    let criticalValue = 0;
    let warningValue = 0;
    let totalValue = 0;
    for (const row of allRows) {
      totalValue += row.stockValue;
      if (row.bucket === "expired") expiredValue += row.stockValue;
      else if (row.bucket === "critical_30") criticalValue += row.stockValue;
      else if (row.bucket === "warning_90") warningValue += row.stockValue;
    }
    return { expiredValue, criticalValue, warningValue, totalValue };
  }, [allRows]);

  const exportCsv = () => {
    const header = ["Product", "SKU", "Batch", "Expiry Date", "Days Left", "Status", "Qty", "Unit", "MRP", "Cost Value"];
    const lines = [
      header.join(","),
      ...filtered.map((r) =>
        [
          `"${r.productName.replace(/"/g, '""')}"`,
          r.sku ?? "",
          `"${r.batchNo}"`,
          r.expiryDate,
          r.daysLeft,
          BUCKET_META[r.bucket].label,
          r.quantity,
          r.unit,
          r.mrp ?? "",
          r.stockValue,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `expiry-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) return <LoadingState label="Loading expiry report…" />;
  if (isError) {
    return (
      <ErrorState
        error={normalizeError(error).userMessage}
        onRetry={() => refetch()}
        title="Could not load expiry report"
      />
    );
  }

  return (
    <div>
      <PageHeader
        title="Expiry & near-expiry report"
        description="MARG-style batch expiry register: expired stock, 30-day & 90-day alerts, and stock value at cost."
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download className="size-4" />
            Export CSV
          </Button>
        }
      />

      <div className="space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-1">
              <CardDescription>Expired stock value</CardDescription>
              <CardTitle className="text-destructive tabular-nums">
                {formatCurrency(summary.expiredValue, currency)}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-1">
              <CardDescription>Expiring in 30 days</CardDescription>
              <CardTitle className="tabular-nums">
                {formatCurrency(summary.criticalValue, currency)}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-1">
              <CardDescription>Expiring in 31–90 days</CardDescription>
              <CardTitle className="tabular-nums">
                {formatCurrency(summary.warningValue, currency)}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-1">
              <CardDescription>Total batch stock value</CardDescription>
              <CardTitle className="tabular-nums">
                {formatCurrency(summary.totalValue, currency)}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch("")}
            placeholder="Search medicine, SKU, or batch…"
            className="w-full max-w-xs"
          />
          <Select value={horizon} onChange={(e) => setHorizon(e.target.value)} className="w-56">
            <option value="all">All batches with expiry</option>
            <option value="expired">Expired only</option>
            <option value="30">Expired + next 30 days</option>
            <option value="90">Expired + next 90 days</option>
          </Select>
        </div>

        {filtered.length === 0 ? (
          <Card>
            <CardContent className="py-10">
              <EmptyState
                icon={<ClockAlert className="size-6" />}
                title="No matching batch expiry records"
                description="Record purchases or opening stock with batch numbers and expiry dates to track them here."
              />
            </CardContent>
          </Card>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Batch</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead className="text-right">Days Left</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">MRP</TableHead>
                  <TableHead className="text-right">Cost Value</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => {
                  const meta = BUCKET_META[row.bucket];
                  return (
                    <TableRow key={`${row.productId}-${row.batchId ?? row.batchNo}`}>
                      <TableCell className="font-medium text-foreground">
                        {row.productName}
                        {row.sku ? <span className="ml-2 text-xs text-muted-foreground">{row.sku}</span> : null}
                      </TableCell>
                      <TableCell className="tabular-nums">{row.batchNo}</TableCell>
                      <TableCell className="tabular-nums">{formatDate(row.expiryDate)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.daysLeft <= 0 ? `${row.daysLeft}d` : `${row.daysLeft}d`}
                      </TableCell>
                      <TableCell>
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.quantity} {row.unit}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.mrp != null ? formatCurrency(row.mrp, currency) : "—"}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatCurrency(row.stockValue, currency)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
