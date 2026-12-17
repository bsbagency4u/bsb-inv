"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Trophy } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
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
import { formatCurrency } from "@/lib/utils";
import { defaultPeriod } from "@/reports/stock-math";
import { buildTopMedicinesReport } from "@/reports/pharmacy-reports";

export default function TopMedicinesReportPage() {
  const { business } = useSession();
  const [period, setPeriod] = React.useState(defaultPeriod);
  const [limit, setLimit] = React.useState<string>("10");
  const [sortBy, setSortBy] = React.useState<"sales" | "qty">("sales");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["report-top-medicines", business?.id],
    queryFn: async () => {
      if (!business) throw new Error("No active business.");
      const services = getClientServices();
      const [invoices, products] = await Promise.all([
        services.transactions.listSalesInvoices(business.id),
        services.products.listProducts(business.id),
      ]);
      return { invoices, products };
    },
    enabled: Boolean(business),
  });

  const currency = business?.currency ?? "INR";
  const rows = React.useMemo(() => {
    if (!data) return [];
    return buildTopMedicinesReport(data.invoices, data.products, {
      from: period.from,
      to: period.to,
      limit: Number(limit),
      sortBy,
    });
  }, [data, period, limit, sortBy]);

  const exportCsv = () => {
    const header = [
      "Rank",
      "Medicine",
      "SKU",
      "Manufacturer",
      "Bills",
      "Qty Sold",
      "Unit",
      "Sales",
      "Est. Cost",
      "Est. Profit",
      "Margin %",
    ];
    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          r.rank,
          `"${r.productName.replace(/"/g, '""')}"`,
          r.sku ?? "",
          `"${(r.manufacturer ?? "").replace(/"/g, '""')}"`,
          r.invoiceCount,
          r.qtySold,
          r.unit,
          r.grossSales,
          r.estimatedCost,
          r.estimatedProfit,
          r.marginPercent,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `top-${limit}-medicines-${period.from}-to-${period.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) return <LoadingState label="Loading top selling medicines…" />;
  if (isError) {
    return (
      <ErrorState
        error={normalizeError(error).userMessage}
        onRetry={() => refetch()}
        title="Could not load top medicines report"
      />
    );
  }

  return (
    <div>
      <PageHeader
        title="Top selling medicines"
        description="Ranked medicine performance by sales value or quantity sold, with estimated gross margin."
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
        <div className="flex flex-wrap items-center gap-3">
          <Select value={limit} onChange={(e) => setLimit(e.target.value)} className="w-40">
            <option value="10">Top 10</option>
            <option value="20">Top 20</option>
            <option value="50">Top 50</option>
            <option value="0">All products</option>
          </Select>
          <Select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "sales" | "qty")}
            className="w-48"
          >
            <option value="sales">Rank by Sales Value</option>
            <option value="qty">Rank by Quantity Sold</option>
          </Select>
        </div>

        {rows.length === 0 ? (
          <Card>
            <CardContent className="py-10">
              <EmptyState
                icon={<Trophy className="size-6" />}
                title="No medicine sales in this period"
                description="Complete POS or sales invoices to see top-performing medicines here."
              />
            </CardContent>
          </Card>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Rank</TableHead>
                  <TableHead>Medicine</TableHead>
                  <TableHead>Manufacturer</TableHead>
                  <TableHead className="text-right">Bills</TableHead>
                  <TableHead className="text-right">Qty Sold</TableHead>
                  <TableHead className="text-right">Gross Sales</TableHead>
                  <TableHead className="text-right">Est. Profit</TableHead>
                  <TableHead className="text-right">Margin</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.productId}>
                    <TableCell>
                      <Badge variant={row.rank <= 3 ? "success" : "secondary"}>#{row.rank}</Badge>
                    </TableCell>
                    <TableCell className="font-medium text-foreground">
                      {row.productName}
                      {row.sku ? <span className="ml-2 text-xs text-muted-foreground">{row.sku}</span> : null}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{row.manufacturer ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.invoiceCount}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.qtySold} {row.unit}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatCurrency(row.grossSales, currency)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(row.estimatedProfit, currency)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{row.marginPercent}%</TableCell>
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
