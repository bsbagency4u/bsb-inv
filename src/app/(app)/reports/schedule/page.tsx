"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Pill } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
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
import { defaultPeriod } from "@/reports/stock-math";
import { buildDrugScheduleReport } from "@/reports/pharmacy-reports";

export default function DrugScheduleReportPage() {
  const { business } = useSession();
  const [period, setPeriod] = React.useState(defaultPeriod);
  const [schedule, setSchedule] = React.useState("ALL");
  const [search, setSearch] = React.useState("");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["report-drug-schedule", business?.id],
    queryFn: async () => {
      if (!business) throw new Error("No active business.");
      const services = getClientServices();
      const [invoices, products, batches, customers] = await Promise.all([
        services.transactions.listSalesInvoices(business.id),
        services.products.listProducts(business.id),
        services.products.listBatches(business.id),
        services.parties.listCustomers(business.id),
      ]);
      return { invoices, products, batches, customers };
    },
    enabled: Boolean(business),
  });

  const currency = business?.currency ?? "INR";
  const rows = React.useMemo(() => {
    if (!data) return [];
    const built = buildDrugScheduleReport(
      data.invoices,
      data.products,
      data.batches,
      data.customers,
      { from: period.from, to: period.to, schedule }
    );
    const q = search.trim().toLowerCase();
    if (!q) return built;
    return built.filter(
      (r) =>
        r.productName.toLowerCase().includes(q) ||
        r.invoiceNo.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        (r.batchNo ?? "").toLowerCase().includes(q)
    );
  }, [data, period, schedule, search]);

  const exportCsv = () => {
    const header = [
      "Date",
      "Invoice No",
      "Customer / Patient",
      "Medicine",
      "Manufacturer",
      "Schedule",
      "Batch",
      "Expiry",
      "Qty",
      "Unit",
      "Amount",
    ];
    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          r.invoiceDate,
          r.invoiceNo,
          `"${r.customerName.replace(/"/g, '""')}"`,
          `"${r.productName.replace(/"/g, '""')}"`,
          `"${(r.manufacturer ?? "").replace(/"/g, '""')}"`,
          r.schedule,
          `"${r.batchNo ?? ""}"`,
          r.expiryDate ?? "",
          r.quantity,
          r.unit,
          r.amount,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `drug-schedule-register-${period.from}-to-${period.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) return <LoadingState label="Loading drug schedule register…" />;
  if (isError) {
    return (
      <ErrorState
        error={normalizeError(error).userMessage}
        onRetry={() => refetch()}
        title="Could not load drug schedule report"
      />
    );
  }

  return (
    <div>
      <PageHeader
        title="Drug schedule register (H / H1 / X)"
        description="MARG-style pharmacy compliance register for Schedule H, H1, X, G, and OTC medicine sales."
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch("")}
            placeholder="Search medicine, invoice, patient, or batch…"
            className="w-full max-w-xs"
          />
          <Select value={schedule} onChange={(e) => setSchedule(e.target.value)} className="w-48">
            <option value="ALL">All schedules</option>
            <option value="H">Schedule H</option>
            <option value="H1">Schedule H1</option>
            <option value="X">Schedule X</option>
            <option value="G">Schedule G</option>
            <option value="OTC">OTC</option>
          </Select>
        </div>

        {rows.length === 0 ? (
          <Card>
            <CardContent className="py-10">
              <EmptyState
                icon={<Pill className="size-6" />}
                title="No scheduled medicine sales in this period"
                description="Medicines tagged with Drug Schedule (H, H1, X, G, OTC) will appear here when sold."
              />
            </CardContent>
          </Card>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Patient / Customer</TableHead>
                  <TableHead>Medicine</TableHead>
                  <TableHead>Schedule</TableHead>
                  <TableHead>Batch</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, idx) => (
                  <TableRow key={`${row.invoiceId}-${row.productId}-${idx}`}>
                    <TableCell className="tabular-nums">{formatDate(row.invoiceDate)}</TableCell>
                    <TableCell className="font-medium tabular-nums">{row.invoiceNo}</TableCell>
                    <TableCell>{row.customerName}</TableCell>
                    <TableCell>
                      <p className="font-medium text-foreground">{row.productName}</p>
                      {row.manufacturer ? (
                        <p className="text-xs text-muted-foreground">{row.manufacturer}</p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          row.schedule === "H1" || row.schedule === "X"
                            ? "destructive"
                            : row.schedule === "H"
                              ? "warning"
                              : "secondary"
                        }
                      >
                        {row.schedule}
                      </Badge>
                    </TableCell>
                    <TableCell className="tabular-nums">{row.batchNo ?? "—"}</TableCell>
                    <TableCell className="tabular-nums">
                      {row.expiryDate ? formatDate(row.expiryDate) : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.quantity} {row.unit}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatCurrency(row.amount, currency)}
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
