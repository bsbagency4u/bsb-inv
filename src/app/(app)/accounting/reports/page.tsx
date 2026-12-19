"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileSpreadsheet, Printer } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Tabs } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LoadingState } from "@/components/states/loading-state";
import { formatCurrency } from "@/lib/utils";
import { defaultPeriod } from "@/reports/stock-math";
import { downloadCsv, downloadExcel, printReport, reportToCsv } from "@/reports/export";

export default function FinancialReportsPage() {
  const { business } = useSession();
  const [tab, setTab] = React.useState("tb");
  const [period, setPeriod] = React.useState(defaultPeriod);
  const currency = business?.currency ?? "INR";

  const query = useQuery({
    queryKey: ["accounting-financial-reports", business?.id, period],
    enabled: Boolean(business),
    queryFn: async () => {
      const svc = getClientServices().accounting;
      const [tb, pnl, bs] = await Promise.all([
        svc.trialBalance(business!.id, period.from, period.to),
        svc.profitAndLoss(business!.id, period.from, period.to),
        svc.balanceSheet(business!.id, period.to),
      ]);
      return { tb, pnl, bs };
    },
  });

  const exportTrialBalance = (kind: "csv" | "excel" | "print") => {
    if (!query.data) return;
    const cols = [
      { key: "code", label: "Code", type: "text" as const },
      { key: "name", label: "Account", type: "text" as const },
      { key: "accountGroup", label: "Group", type: "text" as const },
      { key: "closingDebit", label: "Debit", type: "currency" as const },
      { key: "closingCredit", label: "Credit", type: "currency" as const },
    ];
    const rows = query.data.tb.rows.map((r) => ({ ...r }));
    if (kind === "csv") downloadCsv("trial-balance", reportToCsv({ columns: cols, rows }));
    else if (kind === "excel") downloadExcel("trial-balance", "Trial Balance", cols, rows);
    else printReport("Trial Balance", cols, rows, { businessName: business?.name, subtitle: `${period.from} to ${period.to}` });
  };

  return (
    <div>
      <PageHeader
        title="Financial Statements"
        description="Trial Balance, Profit & Loss, and Balance Sheet derived directly from posted journal entries."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => exportTrialBalance("csv")}><Download className="size-4" />CSV</Button>
            <Button variant="outline" size="sm" onClick={() => exportTrialBalance("excel")}><FileSpreadsheet className="size-4" />Excel</Button>
            <Button variant="outline" size="sm" onClick={() => exportTrialBalance("print")}><Printer className="size-4" />Print / PDF</Button>
          </div>
        }
      />

      <div className="space-y-4 p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Tabs
            tabs={[
              { value: "tb", label: "Trial Balance" },
              { value: "pnl", label: "Profit & Loss" },
              { value: "bs", label: "Balance Sheet" },
            ]}
            value={tab}
            onValueChange={setTab}
          />
          <div className="flex gap-2">
            <Field label="From"><Input type="date" value={period.from} onChange={(e) => setPeriod((p) => ({ ...p, from: e.target.value }))} /></Field>
            <Field label="To"><Input type="date" value={period.to} onChange={(e) => setPeriod((p) => ({ ...p, to: e.target.value }))} /></Field>
          </div>
        </div>

        {query.isLoading || !query.data ? (
          <LoadingState label="Generating financial statements…" />
        ) : tab === "tb" ? (
          <div className="space-y-3">
            <div className="flex gap-3">
              <Badge variant={query.data.tb.isBalanced ? "success" : "destructive"}>
                {query.data.tb.isBalanced ? "Balanced" : "Unbalanced"}
              </Badge>
              <Badge variant="secondary">Total Dr: {formatCurrency(query.data.tb.totalDebit, currency)}</Badge>
              <Badge variant="secondary">Total Cr: {formatCurrency(query.data.tb.totalCredit, currency)}</Badge>
            </div>
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Account</TableHead>
                    <TableHead>Group</TableHead>
                    <TableHead className="text-right">Closing Debit</TableHead>
                    <TableHead className="text-right">Closing Credit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.tb.rows.map((r) => (
                    <TableRow key={r.accountId}>
                      <TableCell className="font-mono text-xs">{r.code}</TableCell>
                      <TableCell className="font-medium">{r.name}</TableCell>
                      <TableCell><Badge variant="secondary">{r.accountGroup}</Badge></TableCell>
                      <TableCell className="text-right tabular-nums">{r.closingDebit > 0 ? formatCurrency(r.closingDebit, currency) : "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.closingCredit > 0 ? formatCurrency(r.closingCredit, currency) : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        ) : tab === "pnl" ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-lg border border-border bg-surface p-4">
              <h3 className="mb-2 text-sm font-semibold">Income ({formatCurrency(query.data.pnl.totalIncome, currency)})</h3>
              <Table>
                <TableBody>
                  {query.data.pnl.incomeRows.map((r) => (
                    <TableRow key={r.accountId}>
                      <TableCell>{r.code} — {r.name}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(r.amount, currency)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="rounded-lg border border-border bg-surface p-4">
              <h3 className="mb-2 text-sm font-semibold">Expenses ({formatCurrency(query.data.pnl.totalExpense, currency)})</h3>
              <Table>
                <TableBody>
                  {query.data.pnl.expenseRows.map((r) => (
                    <TableRow key={r.accountId}>
                      <TableCell>{r.code} — {r.name}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(r.amount, currency)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="mt-4 border-t border-border pt-2 text-right text-sm font-semibold">
                Net Profit / (Loss): {formatCurrency(query.data.pnl.netProfit, currency)}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <Badge variant={query.data.bs.isBalanced ? "success" : "destructive"}>
              Assets ({formatCurrency(query.data.bs.totalAssets, currency)}) = Liabilities + Equity ({formatCurrency(query.data.bs.totalLiabilities + query.data.bs.totalEquity, currency)})
            </Badge>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-lg border border-border bg-surface p-4">
                <h3 className="mb-2 text-sm font-semibold">Assets</h3>
                <Table>
                  <TableBody>
                    {query.data.bs.assets.map((r) => (
                      <TableRow key={r.code}>
                        <TableCell>{r.code} — {r.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(r.amount, currency)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="rounded-lg border border-border bg-surface p-4">
                <h3 className="mb-2 text-sm font-semibold">Liabilities & Equity</h3>
                <Table>
                  <TableBody>
                    {query.data.bs.liabilities.map((r) => (
                      <TableRow key={r.code}>
                        <TableCell>{r.code} — {r.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(r.amount, currency)}</TableCell>
                      </TableRow>
                    ))}
                    {query.data.bs.equity.map((r) => (
                      <TableRow key={r.code}>
                        <TableCell>{r.code} — {r.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(r.amount, currency)}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow>
                      <TableCell className="font-medium">Current Year Profit / (Loss)</TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatCurrency(query.data.bs.currentYearProfit, currency)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
