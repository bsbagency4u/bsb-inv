"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Stethoscope } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { SearchInput } from "@/components/ui/search-input";
import { Switch } from "@/components/ui/switch";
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
import { buildDoctorMedicineReport } from "@/reports/pharmacy-reports";

export default function DoctorMedicineReportPage() {
  const { business } = useSession();
  const [period, setPeriod] = React.useState(defaultPeriod);
  const [doctorQuery, setDoctorQuery] = React.useState("");
  const [includeDirect, setIncludeDirect] = React.useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["report-doctor-medicine", business?.id],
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
    return buildDoctorMedicineReport(data.invoices, data.products, {
      from: period.from,
      to: period.to,
      doctor: doctorQuery,
      includeDirect,
    });
  }, [data, period, doctorQuery, includeDirect]);

  const exportCsv = () => {
    const header = ["Doctor", "Medicine", "Manufacturer", "Bills", "Qty", "Unit", "Total Sales"];
    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          `"${r.doctorName.replace(/"/g, '""')}"`,
          `"${r.productName.replace(/"/g, '""')}"`,
          `"${(r.manufacturer ?? "").replace(/"/g, '""')}"`,
          r.billCount,
          r.totalQty,
          r.unit,
          r.totalAmount,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `doctor-medicine-report-${period.from}-to-${period.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) return <LoadingState label="Loading doctor-wise medicine report…" />;
  if (isError) {
    return (
      <ErrorState
        error={normalizeError(error).userMessage}
        onRetry={() => refetch()}
        title="Could not load doctor-wise medicine report"
      />
    );
  }

  return (
    <div>
      <PageHeader
        title="Doctor-wise medicine report"
        description="MARG-style prescription analysis showing medicines sold per prescribing doctor."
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
            value={doctorQuery}
            onChange={(e) => setDoctorQuery(e.target.value)}
            onClear={() => setDoctorQuery("")}
            placeholder="Filter by doctor name…"
            className="w-full max-w-xs"
          />
          <div className="flex items-center gap-2 text-sm">
            <Switch checked={includeDirect} onCheckedChange={setIncludeDirect} />
            <span>Include walk-in sales without doctor</span>
          </div>
        </div>

        {rows.length === 0 ? (
          <Card>
            <CardContent className="py-10">
              <EmptyState
                icon={<Stethoscope className="size-6" />}
                title="No doctor-linked medicine sales in this period"
                description="Enter the Prescribing Doctor name on POS sales to track doctor-wise medicine volumes."
              />
            </CardContent>
          </Card>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Doctor</TableHead>
                  <TableHead>Medicine</TableHead>
                  <TableHead>Manufacturer</TableHead>
                  <TableHead className="text-right">Bills</TableHead>
                  <TableHead className="text-right">Qty Sold</TableHead>
                  <TableHead className="text-right">Total Sales</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={`${row.doctorName}-${row.productId}`}>
                    <TableCell className="font-medium text-foreground">{row.doctorName}</TableCell>
                    <TableCell>{row.productName}</TableCell>
                    <TableCell className="text-muted-foreground">{row.manufacturer ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.billCount}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.totalQty} {row.unit}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatCurrency(row.totalAmount, currency)}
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
