"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, FileSpreadsheet, Play, Printer, Save, Trash2 } from "lucide-react";
import { getClientServices } from "@/services";
import { useSession } from "@/components/providers/session-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LoadingState } from "@/components/states/loading-state";
import { EmptyState } from "@/components/states/empty-state";
import { useToast } from "@/components/ui/toast";
import { formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { defaultPeriod } from "@/reports/stock-math";
import { downloadCsv, downloadExcel, printReport, reportToCsv } from "@/reports/export";
import { deleteCustomReport, listCustomReports, saveCustomReport } from "@/reports/enterprise-saved";
import type { CustomReportConfig, CustomReportSource } from "@/reports/enterprise-types";

const SOURCE_FIELDS: Record<CustomReportSource, { dimensions: string[]; metrics: string[] }> = {
  sales: {
    dimensions: ["date", "documentNo", "partyName", "b2bClass", "paymentMode"],
    metrics: ["taxableAmount", "discount", "taxAmount", "totalAmount", "paidAmount", "balance"],
  },
  sales_items: {
    dimensions: ["date", "documentNo", "partyName", "productName", "categoryName", "brandName"],
    metrics: ["qty", "discount", "taxableAmount", "taxAmount", "totalAmount"],
  },
  purchases: {
    dimensions: ["date", "documentNo", "partyName"],
    metrics: ["taxableAmount", "discount", "taxAmount", "totalAmount", "paidAmount", "balance"],
  },
  purchase_items: {
    dimensions: ["date", "documentNo", "partyName", "productName"],
    metrics: ["billedQty", "freeQty", "qty", "taxableAmount", "taxAmount", "totalAmount"],
  },
  sales_returns: {
    dimensions: ["date", "documentNo", "partyName"],
    metrics: ["totalAmount"],
  },
  purchase_returns: {
    dimensions: ["date", "documentNo", "partyName"],
    metrics: ["totalAmount"],
  },
  payments: {
    dimensions: ["date", "documentNo", "partyName", "paymentMode", "direction"],
    metrics: ["totalAmount"],
  },
  stock_balances: {
    dimensions: ["productName", "categoryName", "brandName"],
    metrics: ["qty", "totalAmount"],
  },
};

function initialConfig(): CustomReportConfig {
  const period = defaultPeriod();
  return {
    id: "preview",
    name: "My Custom Sales Report",
    source: "sales",
    dimensions: ["date", "documentNo", "partyName", "b2bClass"],
    metrics: ["taxableAmount", "taxAmount", "totalAmount", "balance"],
    visibleColumns: ["date", "documentNo", "partyName", "b2bClass", "taxableAmount", "taxAmount", "totalAmount", "balance"],
    groupBy: null,
    sortBy: "date",
    sortDir: "desc",
    from: period.from,
    to: period.to,
    b2bB2c: null,
    search: null,
    createdAt: new Date().toISOString(),
  };
}

export function CustomReportBuilder() {
  const { business } = useSession();
  const { success: toastSuccess, error: toastError } = useToast();
  const [config, setConfig] = React.useState<CustomReportConfig>(initialConfig);
  const [applied, setApplied] = React.useState<CustomReportConfig>(initialConfig);
  const [savedVersion, setSavedVersion] = React.useState(0);

  const businessId = business?.id ?? "default";
  const currency = business?.currency ?? "INR";

  const savedList = React.useMemo(() => {
    void savedVersion;
    return listCustomReports(businessId);
  }, [businessId, savedVersion]);

  const query = useQuery({
    queryKey: ["custom-report", businessId, applied],
    enabled: Boolean(business),
    queryFn: () => getClientServices().reports.runCustomReport(businessId, applied),
  });

  const avail = SOURCE_FIELDS[config.source];

  const handleSourceChange = (source: CustomReportSource) => {
    const nextAvail = SOURCE_FIELDS[source];
    setConfig((c) => ({
      ...c,
      source,
      dimensions: nextAvail.dimensions.slice(0, 3),
      metrics: nextAvail.metrics.slice(0, 3),
      visibleColumns: [...nextAvail.dimensions.slice(0, 3), ...nextAvail.metrics.slice(0, 3)],
      sortBy: nextAvail.dimensions[0] ?? null,
    }));
  };

  const toggleField = (field: string) => {
    setConfig((c) => {
      const exists = c.visibleColumns.includes(field);
      const visibleColumns = exists
        ? c.visibleColumns.filter((f) => f !== field)
        : [...c.visibleColumns, field];
      return { ...c, visibleColumns };
    });
  };

  const handleSave = () => {
    if (!config.name.trim()) {
      toastError("Enter a report name.");
      return;
    }
    const saved = saveCustomReport(businessId, {
      ...config,
      id: config.id === "preview" ? undefined : config.id,
    });
    setConfig(saved);
    setApplied(saved);
    setSavedVersion((v) => v + 1);
    toastSuccess("Custom report saved.");
  };

  const result = query.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4">
        <div>
          <Link
            href="/reports"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Reports Centre
          </Link>
          <h1 className="mt-1 text-xl font-semibold text-foreground">My Reports — Custom Report Builder</h1>
          <p className="text-sm text-muted-foreground">
            Build, preview, save and export custom tenant-scoped reports from authorized ERP data sources.
          </p>
        </div>
        {result && result.rows.length > 0 ? (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadCsv(config.name, reportToCsv(result))}
            >
              <Download className="size-4" />
              CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadExcel(config.name, config.name, result.columns, result.rows, result.totals)}
            >
              <FileSpreadsheet className="size-4" />
              Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                printReport(config.name, result.columns, result.rows, {
                  businessName: business?.name,
                  subtitle: `Source: ${config.source} (${config.from} to ${config.to})`,
                  totals: result.totals,
                })
              }
            >
              <Printer className="size-4" />
              Print / PDF
            </Button>
          </div>
        ) : null}
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-surface p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Report Name" htmlFor="cr-name">
            <Input
              id="cr-name"
              value={config.name}
              onChange={(e) => setConfig((c) => ({ ...c, name: e.target.value }))}
            />
          </Field>
          <Field label="Data Source" htmlFor="cr-source">
            <Select
              id="cr-source"
              value={config.source}
              onChange={(e) => handleSourceChange(e.target.value as CustomReportSource)}
            >
              <option value="sales">Sales Invoices</option>
              <option value="sales_items">Sales Line Items</option>
              <option value="purchases">Purchase Bills</option>
              <option value="purchase_items">Purchase Line Items</option>
              <option value="payments">Payments & Receipts</option>
              <option value="stock_balances">Current Stock Balances</option>
            </Select>
          </Field>
          <Field label="From Date" htmlFor="cr-from">
            <Input
              id="cr-from"
              type="date"
              value={config.from}
              onChange={(e) => setConfig((c) => ({ ...c, from: e.target.value }))}
            />
          </Field>
          <Field label="To Date" htmlFor="cr-to">
            <Input
              id="cr-to"
              type="date"
              value={config.to}
              onChange={(e) => setConfig((c) => ({ ...c, to: e.target.value }))}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase text-muted-foreground">Dimensions</p>
            <div className="flex flex-wrap gap-2">
              {avail.dimensions.map((d) => (
                <label key={d} className="flex cursor-pointer items-center gap-1.5 rounded border border-border px-2.5 py-1 text-xs">
                  <input
                    type="checkbox"
                    checked={config.visibleColumns.includes(d)}
                    onChange={() => toggleField(d)}
                  />
                  {d}
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase text-muted-foreground">Metrics</p>
            <div className="flex flex-wrap gap-2">
              {avail.metrics.map((m) => (
                <label key={m} className="flex cursor-pointer items-center gap-1.5 rounded border border-border px-2.5 py-1 text-xs">
                  <input
                    type="checkbox"
                    checked={config.visibleColumns.includes(m)}
                    onChange={() => toggleField(m)}
                  />
                  {m}
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div className="flex flex-wrap gap-2">
            {savedList.map((item) => (
              <div key={item.id} className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setConfig(item);
                    setApplied(item);
                  }}
                  className="font-medium hover:text-primary"
                >
                  {item.name}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteCustomReport(businessId, item.id);
                    setSavedVersion((v) => v + 1);
                  }}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-3" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleSave}>
              <Save className="size-4" />
              Save Report
            </Button>
            <Button size="sm" onClick={() => setApplied({ ...config })}>
              <Play className="size-4" />
              Run Preview
            </Button>
          </div>
        </div>
      </div>

      {query.isLoading ? (
        <LoadingState label="Running custom report…" />
      ) : !result || result.rows.length === 0 ? (
        <EmptyState title="No records" description="Adjust your date range or selected columns." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                {result.columns.map((col) => (
                  <TableHead key={col.key} className={col.align === "right" ? "text-right" : "text-left"}>
                    {col.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.slice(0, 200).map((row, i) => (
                <TableRow key={i}>
                  {result.columns.map((col) => {
                    const v = row[col.key];
                    return (
                      <TableCell key={col.key} className={col.align === "right" ? "text-right tabular-nums" : "text-left"}>
                        {v == null || v === ""
                          ? "—"
                          : col.type === "currency"
                            ? formatCurrency(Number(v), currency)
                            : col.type === "qty" || col.type === "number"
                              ? formatNumber(Number(v))
                              : col.type === "date"
                                ? formatDate(String(v))
                                : String(v)}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
