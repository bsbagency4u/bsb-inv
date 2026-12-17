"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Receipt } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
import { SearchInput } from "@/components/ui/search-input";
import { Switch } from "@/components/ui/switch";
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
import { defaultPeriod } from "@/reports/stock-math";
import { buildPurchaseDealsReport } from "@/reports/pharmacy-reports";

export default function PurchaseDealsReportPage() {
  const { business } = useSession();
  const [period, setPeriod] = React.useState(defaultPeriod);
  const [supplierId, setSupplierId] = React.useState("");
  const [dealsOnly, setDealsOnly] = React.useState(false);
  const [search, setSearch] = React.useState("");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["report-purchase-deals", business?.id],
    queryFn: async () => {
      if (!business) throw new Error("No active business.");
      const services = getClientServices();
      const [invoices, products, suppliers] = await Promise.all([
        services.transactions.listPurchaseInvoices(business.id),
        services.products.listProducts(business.id),
        services.parties.listSuppliers(business.id),
      ]);
      return { invoices, products, suppliers };
    },
    enabled: Boolean(business),
  });

  const currency = business?.currency ?? "INR";
  const rows = React.useMemo(() => {
    if (!data) return [];
    const built = buildPurchaseDealsReport(
      data.invoices,
      data.products,
      data.suppliers,
      {
        from: period.from,
        to: period.to,
        supplierId: supplierId || undefined,
        dealsOnly,
      }
    );
    const q = search.trim().toLowerCase();
    if (!q) return built;
    return built.filter(
      (r) =>
        r.productName.toLowerCase().includes(q) ||
        r.billNo.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q) ||
        (r.dealLabel ?? "").toLowerCase().includes(q)
    );
  }, [data, period, supplierId, dealsOnly, search]);

  const summary = React.useMemo(
    () =>
      rows.reduce(
        (acc, r) => ({
          billedQty: acc.billedQty + r.billedQty,
          freeQty: acc.freeQty + r.freeQty,
          freeSavings: acc.freeSavings + r.freeSavings,
          total: acc.total + r.total,
        }),
        { billedQty: 0, freeQty: 0, freeSavings: 0, total: 0 }
      ),
    [rows]
  );

  const exportCsv = () => {
    const header = [
      "Date",
      "Bill No",
      "Supplier",
      "Product",
      "Billed Qty",
      "Deal Qty",
      "Manual Free Qty",
      "Total Received Qty",
      "Deal",
      "Unit",
      "Rate",
      "Effective Landing Rate",
      "Free Savings",
      "Taxable",
      "GST",
      "Purchase Value",
    ];
    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          r.invoiceDate,
          r.billNo,
          `"${r.supplierName.replace(/"/g, '""')}"`,
          `"${r.productName.replace(/"/g, '""')}"`,
          r.billedQty,
          r.dealQty,
          r.manualFreeQty,
          r.totalReceivedQty,
          `"${r.dealLabel ?? ""}"`,
          r.unit,
          r.unitPrice,
          r.effectiveLandingRate,
          r.freeSavings,
          r.taxableAmount,
          r.taxAmount,
          r.total,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `purchase-deals-register-${period.from}-to-${period.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) return <LoadingState label="Loading purchase & deals register…" />;
  if (isError) {
    return (
      <ErrorState
        error={normalizeError(error).userMessage}
        onRetry={() => refetch()}
        title="Could not load purchase & deals report"
      />
    );
  }

  return (
    <div>
      <PageHeader
        title="Purchase & deals register"
        description="MARG-style purchase register tracking billed qty, free scheme qty (10+2, 20+3), and scheme savings."
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <Field label="From">
              <Input
                type="date"
                value={period.from}
                onChange={(e) => setPeriod((p) => ({ ...p, from: e.target.value }))}
              />
            </Field>
            <Field label="To">
              <Input
                type="date"
                value={period.to}
                onChange={(e) => setPeriod((p) => ({ ...p, to: e.target.value }))}
              />
            </Field>
            <Button variant="outline" onClick={exportCsv} disabled={rows.length === 0}>
              <Download className="size-4" />
              Export CSV
            </Button>
          </div>
        }
      />

      <div className="space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-1">
              <CardDescription>Total purchase value</CardDescription>
              <CardTitle className="tabular-nums">{formatCurrency(summary.total, currency)}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-1">
              <CardDescription>Billed qty</CardDescription>
              <CardTitle className="tabular-nums">{summary.billedQty}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-1">
              <CardDescription>Free scheme qty</CardDescription>
              <CardTitle className="text-primary tabular-nums">{summary.freeQty}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-1">
              <CardDescription>Scheme / free savings</CardDescription>
              <CardTitle className="tabular-nums">
                {formatCurrency(summary.freeSavings, currency)}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch("")}
              placeholder="Search bill, supplier, product, or deal…"
              className="w-full max-w-xs"
            />
            <Select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-52"
            >
              <option value="">All suppliers</option>
              {(data?.suppliers ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Switch checked={dealsOnly} onCheckedChange={setDealsOnly} />
            <span>Deals / Free qty only</span>
          </div>
        </div>

        {rows.length === 0 ? (
          <Card>
            <CardContent className="py-10">
              <EmptyState
                icon={<Receipt className="size-6" />}
                title="No purchase records in this period"
                description="Record purchase bills (with or without 10+2 / 20+3 deals) to see them here."
              />
            </CardContent>
          </Card>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Bill No</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Billed</TableHead>
                  <TableHead className="text-right">Deal Qty</TableHead>
                  <TableHead className="text-right">Manual Free</TableHead>
                  <TableHead className="text-right">Total Recd</TableHead>
                  <TableHead>Deal</TableHead>
                  <TableHead className="text-right">Rate</TableHead>
                  <TableHead className="text-right">Eff. Rate</TableHead>
                  <TableHead className="text-right">Purchase Value</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, idx) => (
                  <TableRow key={`${row.invoiceId}-${row.productId}-${idx}`}>
                    <TableCell className="tabular-nums">{formatDate(row.invoiceDate)}</TableCell>
                    <TableCell className="font-medium tabular-nums">{row.billNo}</TableCell>
                    <TableCell>{row.supplierName}</TableCell>
                    <TableCell className="font-medium text-foreground">{row.productName}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.billedQty} {row.unit}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.dealQty > 0 ? `${row.dealQty} ${row.unit}` : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.manualFreeQty > 0 ? `${row.manualFreeQty} ${row.unit}` : "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {row.totalReceivedQty} {row.unit}
                    </TableCell>
                    <TableCell>
                      {row.dealLabel ? <Badge variant="info">{row.dealLabel}</Badge> : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(row.unitPrice, currency)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(row.effectiveLandingRate, currency)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatCurrency(row.total, currency)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
